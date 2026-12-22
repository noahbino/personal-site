import { TextDecoder, TextEncoder } from 'util';

const load = () => {
  process.env.REACT_APP_CHAT_API_URL = 'https://chat.test';
  process.env.REACT_APP_CHAT_API_KEY = 'test-key';
  jest.resetModules();
  return require('./chatClient');
};

const respond = ({ status = 200, type = 'text/event-stream', headers = {}, json, chunks = [] }) => {
  const all = { 'content-type': type, ...headers };
  const queue = chunks.map((c) => (typeof c === 'string' ? new TextEncoder().encode(c) : c));
  return {
    ok: status < 400,
    status,
    headers: { get: (name) => all[name.toLowerCase()] ?? null },
    json: async () => json,
    body: {
      getReader: () => ({
        read: async () => (queue.length ? { value: queue.shift(), done: false } : { done: true }),
        cancel: async () => {},
      }),
    },
  };
};

const ask = (extra) => load().streamChat({ messages: [{ role: 'user', content: 'hi' }], ...extra });

beforeEach(() => {
  global.TextDecoder = TextDecoder;
  global.fetch = jest.fn();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

test('joins deltas split across chunks, including inside a character', async () => {
  const bytes = new TextEncoder().encode('data: {"delta":"café"}\n\n');
  const mid = bytes.indexOf(0xc3) + 1;
  fetch.mockResolvedValue(
    respond({
      chunks: ['data: {"del', 'ta":"Noah "}\n', '\n', bytes.slice(0, mid), bytes.slice(mid), 'data: {"done":true,"ms":42}\n\n'],
    })
  );
  const deltas = [];
  const result = await ask({ onDelta: (d) => deltas.push(d) });
  expect(deltas).toEqual(['Noah ', 'café']);
  expect(result).toEqual({ text: 'Noah café', refused: false, ms: 42 });
});

test('sends the key and a streaming body without a system field', async () => {
  fetch.mockResolvedValue(respond({ chunks: ['data: {"done":true}\n\n'] }));
  await ask();
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe('https://chat.test/v1/chat');
  expect(options.headers.Authorization).toBe('Bearer test-key');
  expect(JSON.parse(options.body)).toEqual({ messages: [{ role: 'user', content: 'hi' }], stream: true });
});

test('ignores comments and returns refused', async () => {
  fetch.mockResolvedValue(
    respond({ chunks: [': queued\n\n: ping\n\n', 'data: {"delta":"Sorry"}\n\ndata: {"done":true,"ms":12,"refused":true}\n\n'] })
  );
  expect(await ask()).toEqual({ text: 'Sorry', refused: true, ms: 12 });
});

test.each([
  ['429', { status: 429, headers: { 'retry-after': '17' }, json: { error: 'slow down', retry_after_s: 5 } }, 'rate_limited', 17],
  ['503', { status: 503, json: { error: 'busy', retry_after_s: 5 } }, 'busy', 5],
  ['403', { status: 403, json: { error: 'origin not allowed' } }, 'offline', undefined],
  ['400', { status: 400, json: { error: 'bad' } }, 'bad_request', undefined],
  ['502', { status: 502, json: { error: 'bad gateway' } }, 'server', undefined],
  ['HTML 530', { status: 530, type: 'text/html' }, 'offline', undefined],
  ['HTML 200', { status: 200, type: 'text/html' }, 'offline', undefined],
])('maps %s to the right kind', async (_name, response, kind, retryAfter) => {
  fetch.mockResolvedValue(respond({ type: 'application/json', ...response }));
  await expect(ask()).rejects.toMatchObject({ name: 'ChatError', kind, status: response.status, retryAfter });
});

test('maps a network failure to offline', async () => {
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(ask()).rejects.toMatchObject({ kind: 'offline' });
});

test.each([
  ['an error event', ['data: {"delta":"No"}\n\n', 'data: {"error":"model timed out"}\n\n']],
  ['a stream that ends early', ['data: {"delta":"No"}\n\n']],
])('maps %s to server', async (_name, chunks) => {
  fetch.mockResolvedValue(respond({ chunks }));
  await expect(ask()).rejects.toMatchObject({ kind: 'server' });
});

test('is offline without calling the network when env is missing', async () => {
  process.env.REACT_APP_CHAT_API_KEY = '';
  jest.resetModules();
  const { streamChat } = require('./chatClient');
  await expect(streamChat({ messages: [] })).rejects.toMatchObject({ kind: 'offline' });
  expect(fetch).not.toHaveBeenCalled();
});

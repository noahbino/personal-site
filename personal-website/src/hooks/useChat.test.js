import { act, renderHook } from '@testing-library/react';
import useChat from './useChat';
import { ChatError, streamChat } from '../api/chatClient';
import { track } from '../firebaseConfig';

jest.mock('../firebaseConfig', () => ({ track: jest.fn() }));
jest.mock('../api/chatClient', () => ({
  ...jest.requireActual('../api/chatClient'),
  isConfigured: () => true,
  streamChat: jest.fn(),
}));

const answer = (text) => async ({ onDelta }) => {
  onDelta(text);
  return { text, refused: false, ms: 1 };
};

// Streams `text`, then hangs until aborted, like a real fetch.
const hang = (text) => ({ onDelta, signal }) =>
  new Promise((_resolve, reject) => {
    if (text) onDelta(text);
    signal.addEventListener('abort', () => reject(new Error('AbortError')));
  });

const send = (result, text) => act(async () => { result.current.send(text); });
const contents = (result) => result.current.messages.map((m) => m.content);

beforeEach(() => {
  sessionStorage.clear();
  streamChat.mockReset();
  track.mockClear();
});
afterEach(() => jest.useRealTimers());

test('sends only the last 12 messages, ending with the question', async () => {
  streamChat.mockImplementation(answer('ok'));
  const { result } = renderHook(() => useChat());
  for (let i = 1; i <= 8; i++) await send(result, `q${i}`);
  const { messages } = streamChat.mock.calls[7][0];
  expect(messages).toHaveLength(12);
  expect(messages[11]).toEqual({ role: 'user', content: 'q8' });
  expect(result.current.messages).toHaveLength(16);
});

test('Stop aborts, keeps the partial answer and allows another question', async () => {
  streamChat.mockImplementationOnce(hang('Noah is'));
  const { result } = renderHook(() => useChat());
  await send(result, 'who?');
  expect(result.current.status).toBe('streaming');
  await act(async () => result.current.stop());
  expect(streamChat.mock.calls[0][0].signal.aborted).toBe(true);
  expect(result.current.status).toBe('idle');
  expect(contents(result)).toEqual(['who?', 'Noah is']);

  streamChat.mockImplementationOnce(answer('ok'));
  await send(result, 'next');
  expect(contents(result)).toEqual(['who?', 'Noah is', 'next', 'ok']);
});

test('a failed request can be retried with the same question', async () => {
  streamChat.mockImplementationOnce(async ({ onDelta }) => {
    onDelta('half');
    throw new ChatError('server');
  });
  const { result } = renderHook(() => useChat());
  await send(result, 'who?');
  expect(result.current.status).toBe('error');

  streamChat.mockImplementationOnce(answer('Noah'));
  await act(async () => result.current.retry());
  expect(streamChat.mock.calls[1][0].messages).toEqual([{ role: 'user', content: 'who?' }]);
  expect(contents(result)).toEqual(['who?', 'Noah']);
  expect(result.current.status).toBe('idle');
});

test('a rate limit counts down, blocks sending, then allows a retry', async () => {
  jest.useFakeTimers();
  streamChat.mockRejectedValueOnce(new ChatError('rate_limited', { status: 429, retryAfter: 3 }));
  const { result } = renderHook(() => useChat());
  await send(result, 'who?');
  expect(result.current.status).toBe('limited');
  expect(result.current.secondsLeft).toBe(3);
  await send(result, 'again');
  expect(streamChat).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(1000));
  expect(result.current.secondsLeft).toBe(2);
  act(() => jest.advanceTimersByTime(2500));
  expect(result.current.status).toBe('error');
  streamChat.mockImplementationOnce(answer('Noah'));
  await act(async () => result.current.retry());
  expect(contents(result)).toEqual(['who?', 'Noah']);
});

test('keeps the conversation across a refresh and clears it on reset', async () => {
  streamChat.mockImplementation(answer('ok'));
  const first = renderHook(() => useChat());
  await send(first.result, 'who?');
  first.unmount();

  const { result } = renderHook(() => useChat());
  expect(contents(result)).toEqual(['who?', 'ok']);
  await act(async () => result.current.reset());
  expect(contents(result)).toEqual([]);
  expect(renderHook(() => useChat()).result.current.messages).toEqual([]);
});

test('New chat mid-answer drops the late answer', async () => {
  streamChat.mockImplementationOnce(hang('Noah'));
  const { result } = renderHook(() => useChat());
  await send(result, 'who?');
  await act(async () => result.current.reset());
  await act(async () => streamChat.mock.calls[0][0].onDelta(' late'));
  expect(contents(result)).toEqual([]);
  expect(result.current.status).toBe('idle');
});

test('analytics never include message text', async () => {
  streamChat.mockImplementationOnce(answer('secret answer'));
  const { result } = renderHook(() => useChat());
  await send(result, 'secret question');
  expect(track.mock.calls.map(([name]) => name)).toEqual(['chat_question_sent', 'chat_answer_received']);
  expect(JSON.stringify(track.mock.calls)).not.toContain('secret');
});

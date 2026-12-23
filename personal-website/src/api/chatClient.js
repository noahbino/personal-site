const API_URL = (process.env.REACT_APP_CHAT_API_URL || '').replace(/\/+$/, '');
const API_KEY = process.env.REACT_APP_CHAT_API_KEY || '';

export const isConfigured = () => Boolean(API_URL && API_KEY);

/** kind: rate_limited | busy | offline | server | bad_request */
export class ChatError extends Error {
  constructor(kind, { message, status, retryAfter } = {}) {
    super(message || kind);
    this.name = 'ChatError';
    this.kind = kind;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/** True while Noah is using the Mac's model himself. Never throws: this only drives a notice. */
export async function fetchOwnerActive() {
  if (!isConfigured()) return false;
  try {
    const response = await fetch(`${API_URL}/health`, { cache: 'no-store' });
    return response.ok && (await response.json()).owner_active === true;
  } catch {
    return false;
  }
}

const kindForStatus = (status) => {
  if (status === 429) return 'rate_limited';
  if (status === 503) return 'busy';
  // Bad key, blocked origin or wrong URL: a config problem the visitor can't fix.
  if (status === 401 || status === 403 || status === 404) return 'offline';
  // Cloudflare couldn't reach the Mac.
  if (status >= 520 && status <= 530) return 'offline';
  if (status >= 500) return 'server';
  return 'bad_request';
};

const errorFromResponse = async (response, isJson) => {
  const { status } = response;
  if (!isJson) return new ChatError('offline', { status });

  const body = (await response.json().catch(() => null)) || {};
  const seconds = Number(response.headers.get('Retry-After') || body.retry_after_s);
  if (status === 401 || status === 403 || status === 404) {
    console.error(`Chat API rejected the request (${status}):`, body.error);
  }
  return new ChatError(kindForStatus(status), {
    status,
    message: typeof body.error === 'string' ? body.error : undefined,
    retryAfter: Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined,
  });
};

const parseEvent = (block) => {
  const data = block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .join('\n');
  if (!data) return null; // comments such as ": queued" and ": ping"
  try {
    return JSON.parse(data);
  } catch {
    throw new ChatError('server', { message: 'Unreadable response' });
  }
};

/**
 * Streams one answer. Resolves to {text, refused, ms}; throws ChatError, or the
 * fetch AbortError when `signal` is aborted.
 */
export async function streamChat({ messages, signal, onDelta }) {
  if (!isConfigured()) throw new ChatError('offline', { message: 'Chat API is not configured' });

  let response;
  try {
    response = await fetch(`${API_URL}/v1/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messages, stream: true }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ChatError('offline', { message: 'Network error' });
  }

  const contentType = response.headers.get('Content-Type') || '';
  if (!response.ok) {
    throw await errorFromResponse(response, contentType.includes('application/json'));
  }
  if (!contentType.includes('text/event-stream') || !response.body) {
    throw new ChatError('offline', { status: response.status });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';

  // Returns the final result once the "done" event arrives.
  const handle = (block) => {
    const event = parseEvent(block);
    if (!event) return null;
    if (event.error) throw new ChatError('server', { message: String(event.error) });
    if (event.delta) {
      text += event.delta;
      onDelta?.(event.delta);
    }
    return event.done ? { text, refused: Boolean(event.refused), ms: event.ms } : null;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const blocks = buffer.replace(/\r\n/g, '\n').split('\n\n');
      buffer = done ? '' : blocks.pop();
      for (const block of blocks) {
        const result = handle(block);
        if (result) return result;
      }
      if (done) throw new ChatError('server', { message: 'The answer was cut off' });
    }
  } catch (error) {
    if (error instanceof ChatError || signal?.aborted) throw error;
    throw new ChatError('server', { message: 'Connection lost' });
  } finally {
    reader.cancel().catch(() => {});
  }
}

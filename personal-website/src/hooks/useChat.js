import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatError, isConfigured, streamChat } from '../api/chatClient';
import { track } from '../firebaseConfig';

export const MAX_INPUT = 1000;
const MAX_HISTORY = 12;
const DEFAULT_RETRY_SECONDS = 30;
const STORAGE_KEY = 'about-noah-chat';

let lastId = 0;
const newMessage = (role, content) => ({ id: `${Date.now()}-${lastId++}`, role, content });

const load = () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (m) => m && m.id && m.content && typeof m.content === 'string' && ['user', 'assistant'].includes(m.role)
    );
  } catch {
    return [];
  }
};

const save = (messages) => {
  try {
    if (messages.length) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked or full; the chat still works without it.
  }
};

const lastIsUser = (messages) => messages[messages.length - 1]?.role === 'user';

/** status: idle | waiting | streaming | error | offline | limited */
export default function useChat() {
  const [messages, setMessages] = useState(load);
  const [status, setStatus] = useState(() => {
    if (!isConfigured()) return 'offline';
    return lastIsUser(messages) ? 'error' : 'idle'; // refreshed before the answer started
  });
  const [error, setError] = useState(() =>
    status === 'error' ? { kind: 'interrupted' } : null
  );
  const [secondsLeft, setSecondsLeft] = useState(0);

  const messagesRef = useRef(messages);
  const controllerRef = useRef(null);
  const limitedUntilRef = useRef(0);

  const update = useCallback((next) => {
    messagesRef.current = next;
    setMessages(next);
    save(next);
  }, []);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  // Answers the user message at the end of the thread.
  const run = useCallback(async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const isCurrent = () => controllerRef.current === controller;

    setError(null);
    setStatus('waiting');

    const question = messagesRef.current;
    const answer = newMessage('assistant', '');
    try {
      const { refused, ms } = await streamChat({
        messages: question.slice(-MAX_HISTORY).map(({ role, content }) => ({ role, content })),
        signal: controller.signal,
        onDelta: (delta) => {
          if (!isCurrent()) return;
          answer.content += delta;
          update([...question, { ...answer }]);
          setStatus('streaming');
        },
      });
      if (!isCurrent()) return;
      controllerRef.current = null;
      if (!answer.content) throw new ChatError('server', { message: 'Empty answer' });
      setStatus('idle');
      track('chat_answer_received', { ms, refused });
    } catch (e) {
      // Stopped, reset or unmounted: whoever aborted has already set the state.
      if (controller.signal.aborted) return;
      controllerRef.current = null;
      const failure = e instanceof ChatError ? e : new ChatError('server');
      if (!(e instanceof ChatError)) console.error(e);
      track('chat_error', { kind: failure.kind, status: failure.status ?? 0 });
      setError({ kind: failure.kind, message: failure.message });
      if (failure.kind === 'rate_limited') {
        const seconds = failure.retryAfter || DEFAULT_RETRY_SECONDS;
        limitedUntilRef.current = Date.now() + seconds * 1000;
        setSecondsLeft(seconds);
        setStatus('limited');
      } else {
        setStatus(failure.kind === 'offline' ? 'offline' : 'error');
      }
    }
  }, [update]);

  useEffect(() => {
    if (status !== 'limited') return undefined;
    const timer = setInterval(() => {
      const left = Math.ceil((limitedUntilRef.current - Date.now()) / 1000);
      setSecondsLeft(Math.max(left, 0));
      if (left > 0) return;
      const unanswered = lastIsUser(messagesRef.current);
      setStatus(unanswered ? 'error' : 'idle');
      if (!unanswered) setError(null);
    }, 250);
    return () => clearInterval(timer);
  }, [status]);

  const canSend = status === 'idle' || status === 'error';

  const send = useCallback(
    (input, { suggested = false } = {}) => {
      const text = input.trim().slice(0, MAX_INPUT);
      if (!text || !canSend || controllerRef.current) return false;
      const next = [...messagesRef.current, newMessage('user', text)];
      update(next);
      track('chat_question_sent', {
        suggested,
        turn: next.filter((m) => m.role === 'user').length,
      });
      run();
      return true;
    },
    [canSend, run, update]
  );

  const stop = useCallback(() => {
    if (!controllerRef.current) return;
    cancel();
    setStatus('idle');
  }, [cancel]);

  // Asks the last question again, dropping any partial answer to it.
  const retry = useCallback(() => {
    if (controllerRef.current || status === 'limited') return;
    const current = messagesRef.current;
    const failed = status === 'error' || status === 'offline';
    const lastUser = current.map((m) => m.role).lastIndexOf('user');
    if (failed && error && lastUser >= 0) {
      update(current.slice(0, lastUser + 1));
      run();
    } else {
      setStatus(isConfigured() ? 'idle' : 'offline');
    }
  }, [error, run, status, update]);

  const reset = useCallback(() => {
    cancel();
    update([]);
    // A new chat doesn't lift the server's rate limit or bring it back online.
    if (status === 'limited' || status === 'offline') return;
    setError(null);
    setStatus('idle');
  }, [cancel, status, update]);

  return { messages, status, error, secondsLeft, send, stop, retry, reset };
}

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import MessageBubble from './MessageBubble';
import SuggestedPrompts from './SuggestedPrompts';

const NEAR_BOTTOM_PX = 80;
const SLOW_MS = 8000;

function TypingIndicator() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="bubble bubble-assistant typing">
      <span className="dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className={slow ? undefined : 'sr-only'}>{slow ? 'Still thinking…' : 'Thinking…'}</span>
    </div>
  );
}

const plainText = (markdown) =>
  markdown.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`#]/g, '');

export default function ChatThread({ messages, status, onPick, onReset }) {
  const scrollerRef = useRef(null);
  const nearBottomRef = useRef(true);
  const previousStatusRef = useRef(status);
  const [announcement, setAnnouncement] = useState('');
  const last = messages[messages.length - 1];

  // The tapped chip disappears, so move focus somewhere sensible.
  const pick = (prompt) => {
    onPick(prompt);
    scrollerRef.current.focus();
  };

  const handleScroll = () => {
    const el = scrollerRef.current;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  useLayoutEffect(() => {
    // Sending a question always jumps to it; an answer only follows a reader who is already there.
    if (status === 'waiting') nearBottomRef.current = true;
    if (nearBottomRef.current) scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight;
  }, [messages, status]);

  // Stay at the bottom when the keyboard or composer changes the thread's height.
  useEffect(() => {
    if (!window.ResizeObserver) return undefined;
    const el = scrollerRef.current;
    const observer = new ResizeObserver(() => {
      if (nearBottomRef.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const wasStreaming = previousStatusRef.current === 'streaming';
    previousStatusRef.current = status;
    if (status === 'waiting') setAnnouncement('');
    else if (wasStreaming && status !== 'streaming' && last?.role === 'assistant') {
      setAnnouncement(plainText(last.content));
    }
  }, [status, last]);

  return (
    <main className="thread-wrap">
      {messages.length > 0 && (
        <div className="thread-bar">
          <button type="button" className="new-chat" onClick={onReset}>
            New chat
          </button>
        </div>
      )}
      <div className="thread-scroller" ref={scrollerRef} onScroll={handleScroll} tabIndex={messages.length ? 0 : -1} role="log" aria-live="polite" aria-label="Conversation">
        <div className="thread">
          {messages.length === 0 && (
            <SuggestedPrompts onPick={pick} disabled={status === 'offline' || status === 'limited'} />
          )}
          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              role={message.role}
              content={message.content}
              streaming={status === 'streaming' && message === last}
            />
          ))}
          {status === 'waiting' && <TypingIndicator />}
        </div>
      </div>
      <div className="sr-only" role="status">
        {announcement}
      </div>
    </main>
  );
}

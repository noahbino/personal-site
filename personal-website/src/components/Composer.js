import React, { useLayoutEffect, useRef, useState } from 'react';
import { MAX_INPUT } from '../hooks/useChat';

const COUNTER_FROM = 800;
const MAX_LINES = 5;

export default function Composer({ busy, limited, onSend, onStop, inputRef }) {
  const [text, setText] = useState('');
  const ownRef = useRef(null);
  const ref = inputRef || ownRef;

  useLayoutEffect(() => {
    const el = ref.current;
    const style = getComputedStyle(el);
    const chrome = el.offsetHeight - el.clientHeight;
    const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const max = parseFloat(style.lineHeight) * MAX_LINES + padding;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, max) + chrome}px`;
  }, [text, ref]);

  const submit = () => {
    if (!busy && !limited && onSend(text)) setText('');
  };

  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  };

  return (
    <section className="composer" aria-label="Ask a question">
      <label className="sr-only" htmlFor="question">
        Ask a question about Noah
      </label>
      <textarea
        id="question"
        ref={ref}
        rows={1}
        value={text}
        maxLength={MAX_INPUT}
        placeholder="Ask about Noah…"
        enterKeyHint="send"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      {/* One plain button: a submit button that swaps in for Stop mid-click would send the draft. */}
      <button
        type="button"
        className={busy ? 'send stop' : 'send'}
        disabled={!busy && (limited || !text.trim())}
        onClick={busy ? onStop : submit}
      >
        {busy ? 'Stop' : 'Send'}
      </button>
      {text.length > COUNTER_FROM && (
        <p className="counter">
          {text.length} / {MAX_INPUT}
        </p>
      )}
    </section>
  );
}

import React from 'react';

const formatWait = (seconds) => {
  if (seconds < 120) return `${seconds}s`;
  if (seconds < 7200) return `${Math.ceil(seconds / 60)} min`;
  return `${Math.ceil(seconds / 3600)} hours`;
};

const textFor = ({ kind, message }) => {
  switch (kind) {
    case 'rate_limited':
      return 'You can ask again now.';
    case 'busy':
      return 'Lots of people are asking right now. Try again in a moment.';
    case 'bad_request':
      return message;
    case 'interrupted':
      return "This question didn't get an answer.";
    default:
      return 'The assistant had a hiccup. Try again.';
  }
};

export default function ErrorNotice({ error, limited, secondsLeft, onRetry }) {
  if (limited) {
    return (
      <div className="notice">
        {/* The ticking number is visual only, so screen readers aren't interrupted every second. */}
        <p aria-hidden="true">You're asking quickly. Try again in {formatWait(secondsLeft)}.</p>
        <p className="sr-only" role="alert">
          You're asking quickly. Try again shortly.
        </p>
      </div>
    );
  }
  return (
    <div className="notice">
      <p role="alert">{textFor(error)}</p>
      {error.kind !== 'bad_request' && (
        <button type="button" className="secondary" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

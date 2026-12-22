import React from 'react';

const PROMPTS = [
  'What does Noah do?',
  'What apps has he built?',
  "What's his tech stack?",
  'How can I contact him?',
];

export default function SuggestedPrompts({ onPick, disabled }) {
  return (
    <div className="empty">
      <h2>Ask me anything about Noah's work</h2>
      <div className="chips">
        {PROMPTS.map((prompt) => (
          <button key={prompt} type="button" className="chip" disabled={disabled} onClick={() => onPick(prompt)}>
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}

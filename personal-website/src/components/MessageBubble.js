import React, { memo } from 'react';
import Markdown from 'react-markdown';
import linkify from './linkify';

const components = {
  a: ({ node, children, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
};

function MessageBubble({ role, content, streaming }) {
  if (role === 'user') {
    return (
      <div className="bubble bubble-user">
        <span className="sr-only">You: </span>
        {content}
      </div>
    );
  }
  // Silent while streaming; ChatThread announces the finished answer once.
  return (
    <div className={`bubble bubble-assistant${streaming ? ' is-streaming' : ''}`} aria-live={streaming ? 'off' : undefined}>
      <Markdown components={components} disallowedElements={['img']}>
        {linkify(content)}
      </Markdown>
    </div>
  );
}

export default memo(MessageBubble);

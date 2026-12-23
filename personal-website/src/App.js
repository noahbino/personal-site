import React, { useEffect, useRef } from 'react';
import './App.css';
import Header from './components/Header';
import ChatThread from './components/ChatThread';
import Composer from './components/Composer';
import ErrorNotice from './components/ErrorNotice';
import OfflineCard from './components/OfflineCard';
import useChat from './hooks/useChat';
import useOwnerActive from './hooks/useOwnerActive';
import { track } from './firebaseConfig';

// iOS Safari doesn't shrink the page for the keyboard, so size the app to what is actually visible.
function useVisibleViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const root = document.documentElement;
    const sync = () => {
      if (Math.abs(viewport.scale - 1) > 0.01) return; // pinch-zoomed
      root.style.setProperty('--app-height', `${viewport.height}px`);
      root.style.setProperty('--app-top', `${viewport.offsetTop}px`);
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
    };
  }, []);
}

function App() {
  const { messages, status, error, secondsLeft, send, stop, retry, reset } = useChat();
  const ownerActive = useOwnerActive();
  const inputRef = useRef(null);
  useVisibleViewport();

  useEffect(() => {
    track('page_view', { page: 'home' });
  }, []);

  const handleReset = () => {
    reset();
    inputRef.current?.focus();
  };

  return (
    <div className="app">
      <Header />
      <ChatThread
        messages={messages}
        status={status}
        onPick={(prompt) => send(prompt, { suggested: true })}
        onReset={handleReset}
      />
      <div className="bottom">
        {status === 'offline' ? (
          <OfflineCard onRetry={retry} />
        ) : (
          <>
            {(status === 'limited' || (status === 'error' && error)) && (
              <ErrorNotice error={error} limited={status === 'limited'} secondsLeft={secondsLeft} onRetry={retry} />
            )}
            <Composer
              busy={status === 'waiting' || status === 'streaming'}
              limited={status === 'limited'}
              onSend={send}
              onStop={stop}
              inputRef={inputRef}
            />
          </>
        )}
        <footer>
          <p className="owner-active" role="status">
            {ownerActive && status !== 'offline' && 'Noah is using the Mac mini right now, so answers may take a while.'}
          </p>
          Answers come from an AI running on Noah's own Mac mini and can be wrong. Nothing you type is stored.
        </footer>
      </div>
    </div>
  );
}

export default App;

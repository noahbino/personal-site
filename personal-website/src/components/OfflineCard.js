import React from 'react';
import { LinkButton, LinkType } from './Links';

export default function OfflineCard({ onRetry }) {
  return (
    <section className="offline" aria-label="Assistant offline">
      <p role="alert">
        The assistant is offline right now. It runs on Noah's Mac mini. You can still reach him on LinkedIn or GitHub.
      </p>
      <div className="offline-actions">
        <LinkButton linkType={LinkType.linkedin} showLabel />
        <LinkButton linkType={LinkType.github} showLabel />
        <button type="button" className="secondary" onClick={onRetry}>
          Try again
        </button>
      </div>
    </section>
  );
}

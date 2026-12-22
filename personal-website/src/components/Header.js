import React from 'react';
import { LinkButton, LinkType } from './Links';

export default function Header() {
  return (
    <header className="header">
      <div>
        <h1>Noah Iarrobino</h1>
        <p>Senior iOS developer · full-stack builder</p>
      </div>
      <nav className="header-links" aria-label="Noah's profiles">
        <LinkButton linkType={LinkType.linkedin} />
        <LinkButton linkType={LinkType.github} />
        <LinkButton linkType={LinkType.appStore} />
      </nav>
    </header>
  );
}

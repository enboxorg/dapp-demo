import { useEnboxConnection } from '@enbox/react';
import { useEffect, useState } from 'react';

import app from '../app.json' with { type: 'json' };
import { EnboxMark } from '../components/EnboxMark.js';
import { SyncBadge } from '../components/SyncBadge.js';
import { TaskBoard } from '../features/tasks/components/TaskBoard.js';

type Theme = 'dark' | 'light';
const THEME_STORAGE_KEY = 'enbox-demo-dapp-theme';

function readInitialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Storage may be unavailable in restricted contexts.
  }
  if (
    typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-color-scheme: light)').matches
  ) {
    return 'light';
  }
  return 'dark';
}

export function App() {
  const connection = useEnboxConnection();
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const busy = connection.isConnecting || connection.isDisconnecting;

  useEffect(() => {
    document.title = app.name;
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors.
    }
  }, [theme]);

  const nextTheme: Theme = theme === 'dark' ? 'light' : 'dark';

  return (
    <div className="app-shell">
      <header className="app-header">
        <a className="brand-link" href="./" aria-label={`${app.name} home`}>
          <EnboxMark size={22} />
          <span className="brand-name">{app.name}</span>
          <span className="brand-pill">Demo</span>
        </a>

        <div className="header-actions">
          {connection.isConnected && <SyncBadge sync={connection.sync} />}
          <button
            type="button"
            className="button button-ghost button-compact"
            aria-label={`Switch to ${nextTheme} theme`}
            onClick={() => setTheme(nextTheme)}
          >
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          {connection.isConnected && (
            <button
              type="button"
              className="button button-secondary button-compact"
              disabled={busy}
              onClick={() => {
                void connection.disconnect().catch(() => {});
              }}
            >
              {connection.isDisconnecting ? 'Disconnecting…' : 'Disconnect'}
            </button>
          )}
        </div>
      </header>

      <div className="dev-notice" role="note">
        <span className="dev-notice-dot" aria-hidden="true" />
        <p>
          Defaults to free dev infrastructure (<code>dev.dwn.enbox.id</code>) — data is ephemeral
          and may be periodically wiped.
        </p>
      </div>

      <main className="app-main">
        {connection.walletRepair && (
          <div className="banner banner-warn" role="status">
            <div>
              <strong>Wallet re-approval required</strong>
              <p>Reconnect your wallet to continue syncing encrypted task changes.</p>
            </div>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => {
                void connection.connect({ wallet: { theme: { appearance: theme } } }).catch(() => {});
              }}
            >
              {connection.isConnecting ? 'Reconnecting…' : 'Reconnect'}
            </button>
          </div>
        )}

        {connection.connectionError && (
          <div className="banner banner-error" role="alert">
            <p>{connection.connectionError.message}</p>
          </div>
        )}

        {connection.isConnected && connection.did ? (
          <TaskBoard
            enbox={connection.enbox}
            did={connection.did}
            identityName={connection.identityName}
            disabled={busy || connection.walletRepair !== undefined}
          />
        ) : (
          <div className="landing">
            <section className="hero hero-grid" aria-labelledby="hero-title">
              <p className="eyebrow">Live demo · @enbox/browser + @enbox/react</p>
              <h1 id="hero-title">Encrypted tasks that belong to you.</h1>
              <p className="hero-lead">
                Connect a browser wallet, organize private lists and tasks, and sync encrypted
                records directly to your own Decentralized Web Node.
              </p>
              <div className="hero-actions">
                <button
                  type="button"
                  className="button button-primary button-lg"
                  disabled={busy}
                  onClick={() => {
                    void connection.connect({ wallet: { theme: { appearance: theme } } }).catch(() => {});
                  }}
                >
                  {connection.isConnecting
                    ? 'Connecting…'
                    : connection.isDisconnecting
                      ? 'Disconnecting…'
                      : 'Connect wallet'}
                </button>
                <a
                  className="button button-secondary button-lg"
                  href="https://enbox.id/docs/quickstart"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Read the quickstart
                </a>
              </div>
              <p className="hero-caption">
                Try the free Enbox Dev wallet with zero setup, or select <strong>More</strong> in
                the modal to connect any wallet URL.
              </p>
            </section>

            <section className="pillars" aria-label="How this demo works">
              <article className="panel pillar-card">
                <p className="eyebrow">01 · Privacy</p>
                <h2>Encrypted records</h2>
                <p className="pillar-copy">
                  Lists and tasks are declared with <code>encryptionRequired: true</code> and sealed
                  to your DID before leaving this browser.
                </p>
              </article>
              <article className="panel pillar-card">
                <p className="eyebrow">02 · Offline-ready</p>
                <h2>Local-first sync</h2>
                <p className="pillar-copy">
                  Every edit commits to your local DWN immediately and replicates to your remote DWN
                  in the background.
                </p>
              </article>
              <article className="panel pillar-card">
                <p className="eyebrow">03 · Portable</p>
                <h2>Bring any wallet</h2>
                <p className="pillar-copy">
                  No central app database or accounts. Disconnect anytime and take your data with
                  you across devices.
                </p>
              </article>
            </section>
          </div>
        )}
      </main>

      <footer className="app-footer">
        <span>Enbox Tasks · Live demo</span>
        <nav className="footer-links" aria-label="External links">
          <a
            href="https://github.com/enboxorg/dapp-demo"
            target="_blank"
            rel="noopener noreferrer"
          >
            Source
          </a>
          <a
            href="https://enbox.id/docs/quickstart"
            target="_blank"
            rel="noopener noreferrer"
          >
            Quickstart
          </a>
          <a href="https://enbox.id" target="_blank" rel="noopener noreferrer">
            enbox.id
          </a>
        </nav>
      </footer>
    </div>
  );
}

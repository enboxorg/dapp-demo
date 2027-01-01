import type { EnboxConnection } from '@enbox/react';

type SyncTone = 'ok' | 'syncing' | 'offline' | 'warn' | 'neutral';

function describeSync(sync: EnboxConnection['sync']): {
  label: string;
  tone: SyncTone;
  detail?: string;
} {
  if (sync === undefined) {
    return { label: 'Connected', tone: 'neutral' };
  }
  if (sync.connectivity === 'offline') {
    return { label: 'Offline · local', tone: 'offline' };
  }
  if (sync.state === 'error') {
    return { label: 'Sync paused', tone: 'warn', detail: sync.error.message };
  }
  if (sync.state === 'syncing') {
    return { label: 'Syncing…', tone: 'syncing' };
  }
  return { label: 'Synced', tone: 'ok' };
}

export function SyncBadge({ sync }: { sync: EnboxConnection['sync'] }) {
  const status = describeSync(sync);
  return (
    <span
      className="sync-badge"
      data-tone={status.tone}
      role="status"
      aria-live="polite"
      title={status.detail}
    >
      <span className="sync-dot" aria-hidden="true" />
      <span>{status.label}</span>
    </span>
  );
}

import type { Enbox } from '@enbox/browser';
import { useProfile } from '@enbox/react';
import { useState } from 'react';

function getInitials(name: string | undefined): string {
  if (!name) return '';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

export function ProfileCard({
  enbox,
  did,
  identityName,
}: {
  enbox: Enbox | undefined;
  did: string;
  identityName?: string | undefined;
}) {
  const profile = useProfile(enbox, did);
  const [failedAvatar, setFailedAvatar] = useState<string>();

  const publishedName = profile.displayName?.trim();
  const displayName = publishedName || identityName?.trim() || 'Connected identity';
  const avatar = profile.avatarUrl !== failedAvatar ? profile.avatarUrl : undefined;
  const initials = getInitials(publishedName || identityName?.trim());
  const status = profile.fields.profile.status;
  const publicName = publishedName
    || (status === 'idle' || status === 'loading'
      ? 'Loading…'
      : status === 'error'
        ? 'Unavailable'
        : 'Not published');
  const shortDid = did.length > 30 ? `${did.slice(0, 18)}…${did.slice(-8)}` : did;

  return (
    <section className="panel profile-card" aria-labelledby="profile-heading">
      <div className="profile-header">
        <div className="profile-avatar" aria-hidden="true">
          {avatar ? (
            <img src={avatar} alt="" onError={() => setFailedAvatar(avatar)} />
          ) : (
            <span>{initials || 'ID'}</span>
          )}
        </div>
        <div className="profile-meta">
          <p className="eyebrow">Identity</p>
          <h2 id="profile-heading" className="profile-name">
            {displayName}
          </h2>
          <p className="mono-id" title={did}>
            {shortDid}
          </p>
        </div>
      </div>

      {status === 'error' && (
        <p className="muted-note" role="status">
          Public profile could not be loaded; your encrypted tasks still work normally.
        </p>
      )}

      <details className="profile-details">
        <summary>DID &amp; profile details</summary>
        {profile.bio && <p className="profile-bio">{profile.bio}</p>}
        <dl className="profile-dl">
          <dt>DID</dt>
          <dd>
            <code>{did}</code>
          </dd>
          <dt>Public name</dt>
          <dd>{publicName}</dd>
          {profile.location && (
            <>
              <dt>Location</dt>
              <dd>{profile.location}</dd>
            </>
          )}
          {profile.website && (
            <>
              <dt>Website</dt>
              <dd>{profile.website}</dd>
            </>
          )}
        </dl>
      </details>
    </section>
  );
}

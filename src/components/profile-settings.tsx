import { Loader2Icon, UserIcon, WalletCardsIcon } from "lucide-react";

import { shortDid, useConnectedProfile } from "@/enbox/use-connected-profile";

export const ProfileSettings = () => {
  const {
    did,
    profile,
    avatarUrl,
    displayName,
    identityDetail,
    identityKind,
    isProfileLoading,
  } = useConnectedProfile();

  if (!did) {
    return (
      <section className="rounded-md border bg-card p-5">
        <h2 className="text-lg font-semibold tracking-normal">Connected Identity</h2>
        <div className="mt-4 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          Connect an identity to view profile details.
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-md border bg-card p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-background">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <UserIcon className="h-7 w-7 text-muted-foreground" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs uppercase text-muted-foreground">
              <WalletCardsIcon className="h-3 w-3" />
              {identityKind}
            </div>
            <h2 className="truncate text-lg font-semibold tracking-normal" title={displayName}>
              {displayName}
            </h2>
            {identityDetail && (
              <p className="truncate text-sm text-muted-foreground">{identityDetail}</p>
            )}
          </div>
        </div>
        {isProfileLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon className="h-4 w-4 animate-spin" />
            Syncing
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <ReadOnlyField label="DID" value={shortDid(did)} title={did} />
        <ReadOnlyField label="Profile" value={profile ? "Available" : "Unavailable"} />
        <ReadOnlyField label="Access" value="Read and sync" />
      </div>
    </section>
  );
};

function ReadOnlyField({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="min-w-0 rounded-md border bg-muted/25 p-3">
      <div className="text-xs uppercase text-muted-foreground">{label}</div>
      <div className="mt-1 truncate text-sm font-medium" title={title ?? value}>
        {value}
      </div>
    </div>
  );
}

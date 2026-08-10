import { EnboxConnection } from "@/enbox/EnboxConnection";
import { useEnbox } from "@/enbox";
import { FocusBoardApp } from "@/components/focus-board";

/**
 * Home page: landing page with invitation to connect
 */
export const HomePage = () => {
  const { isConnected, isConnecting, isDisconnecting, protocolSetupError, protocolsInitialized } = useEnbox();

  return (
    <div className="w-full">
      {isConnected ? (
        protocolsInitialized ? (
          <FocusBoardApp />
        ) : protocolSetupError ? (
          <div className="flex min-h-[60vh] items-center justify-center">
            <div className="enbox-panel max-w-md space-y-3 px-5 py-4">
              <div className="text-sm font-medium text-foreground">Protocol setup failed</div>
              <div className="text-sm text-muted-foreground">{protocolSetupError}</div>
              <EnboxConnection />
            </div>
          </div>
        ) : (
          <div className="flex min-h-[60vh] items-center justify-center">
            <div className="enbox-panel px-5 py-4 text-sm text-muted-foreground">
              Setting up protocols...
            </div>
          </div>
        )
      ) : isConnecting || isDisconnecting ? (
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="enbox-panel px-5 py-4 text-sm text-muted-foreground">
            {isDisconnecting ? "Disconnecting..." : "Connecting..."}
          </div>
        </div>
      ) : (
        <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-6xl items-center gap-10 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="max-w-xl space-y-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 font-mono text-xs uppercase tracking-wider text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              DWeb Focus
            </div>
            <div className="space-y-4">
              <h1 className="max-w-[12ch] text-5xl font-bold leading-tight tracking-normal sm:text-6xl">
                Enbox Focus Boards
              </h1>
              <p className="max-w-lg text-lg leading-snug text-muted-foreground">
                Shared task boards backed by your Enbox profile, social graph, and DWN records.
              </p>
            </div>
            <EnboxConnection />
          </div>

          <div className="enbox-code-frame">
            <div className="enbox-code-header flex items-center justify-between px-4 py-3">
              <div className="flex gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--dot-red)]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--dot-yellow)]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--dot-green)]" />
              </div>
              <span className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                focus-board.dwn
              </span>
            </div>
            <div className="space-y-5 p-6">
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 p-4">
                <div>
                  <div className="font-mono text-xs uppercase tracking-wider text-primary">owner</div>
                  <div className="mt-1 font-mono text-sm text-foreground">did:dht:k5f8...board</div>
                </div>
                <div className="rounded-md bg-primary px-3 py-1 font-mono text-xs font-semibold text-primary-foreground">
                  live
                </div>
              </div>

              <div className="grid gap-3">
                {[
                  ["Launch checklist", "Profile + social graph ready", "done"],
                  ["Invite collaborators", "Share role grants", "active"],
                  ["Review imported board", "Read via delegated access", "queued"],
                ].map(([title, detail, state]) => (
                  <div key={title} className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
                    <span className="h-2 w-2 rounded-full bg-primary" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-foreground">{title}</div>
                      <div className="truncate text-xs text-muted-foreground">{detail}</div>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">{state}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import { KeyRoundIcon, LinkIcon, Loader2Icon, XIcon } from "lucide-react";
import { useState } from "react";

import { useEnbox } from "@/enbox";
import { toastError } from "@/lib/utils";

interface ConnectSelectorProps {
  close: () => void;
}

type ConnectState = "init" | "loading";

const ConnectSelector: React.FC<ConnectSelectorProps> = ({ close }) => {
  const { connectLocal, connectWallet } = useEnbox();
  const [state, setState] = useState<ConnectState>("init");

  const handleQuickStart = async () => {
    setState("loading");
    try {
      await connectLocal();
      close();
    } catch (error) {
      toastError("Failed to create identity", error);
      setState("init");
    }
  };

  const handleConnectWallet = async () => {
    setState("loading");
    try {
      await connectWallet();
      close();
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (!message.includes("denied") && !message.includes("cancelled") && !message.includes("canceled")) {
        toastError("Failed to connect wallet", error);
      }
      setState("init");
    }
  };

  return (
    <div className="max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-lg border border-border bg-card shadow-2xl">
      {state === "loading" ? (
        <div className="flex min-h-56 flex-col items-center justify-center px-6 py-12">
          <Loader2Icon className="mb-3 h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Connecting...</p>
        </div>
      ) : (
        <div className="p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 id="connect-dialog-title" className="text-lg font-semibold">Connect</h2>
            <button
              type="button"
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              onClick={close}
              aria-label="Close"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            className="mb-4 flex w-full items-start gap-3 rounded-lg bg-primary p-4 text-left text-primary-foreground transition-opacity hover:opacity-90"
            onClick={handleQuickStart}
          >
            <KeyRoundIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <span>
              <span className="block text-sm font-medium">Quick Start</span>
              <span className="mt-1 block text-xs opacity-80">
                Create a local identity for this browser.
              </span>
            </span>
          </button>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">or</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <button
            type="button"
            className="flex w-full items-start gap-3 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:bg-muted"
            onClick={handleConnectWallet}
          >
            <LinkIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <span>
              <span className="block text-sm font-medium">Connect Web Wallet</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                Open Enbox Wallet and approve Focus Boards permissions.
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

export default ConnectSelector;

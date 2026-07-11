import { ChevronDownIcon, CopyIcon, LogInIcon, Loader2Icon, LogOutIcon, UserIcon, WalletCardsIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { copyToClipboardEffect } from "@/lib/browser-effects";
import { cn, toastError, toastSuccess } from "@/lib/utils";
import { runEnboxPromise } from "./effect/runtime";
import { useEnbox } from "./use-enbox";
import { shortDid, useConnectedProfile } from "./use-connected-profile";

interface EnboxConnectionProps {
  connectButtonClassName?: string;
  compact?: boolean;
}

export const EnboxConnection = ({
  connectButtonClassName,
  compact = false,
}: EnboxConnectionProps) => {
  const { isConnecting, connectWallet, disconnect } = useEnbox();
  const {
    did,
    avatarUrl,
    displayName,
    identityDetail,
    identityKind,
    isProfileLoading,
  } = useConnectedProfile();
  const handleConnect = async () => {
    try {
      await connectWallet();
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (!message.includes("denied") && !message.includes("cancelled") && !message.includes("canceled")) {
        toastError("Failed to connect wallet", error);
      }
    }
  };

  const clearStorage = async () => {
    await disconnect?.({ clearStorage: true });
  };

  if (did) {
    const copyDid = async () => {
      try {
        const copied = await runEnboxPromise(copyToClipboardEffect(did));
        if (!copied) {
          throw new Error("Clipboard unavailable");
        }
        toastSuccess("DID copied");
      } catch (error) {
        toastError("Could not copy DID", error);
      }
    };

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              "h-10 min-w-0 justify-start gap-2 px-2",
              compact ? "w-full lg:w-auto" : "w-full",
            )}
          >
            <IdentityAvatar avatarUrl={avatarUrl} className="h-8 w-8" />
            <span className={cn("min-w-0 text-left", compact && "hidden sm:block")}>
              <span className="block truncate text-sm font-medium">{displayName}</span>
            </span>
            {isProfileLoading ? (
              <Loader2Icon className="ml-auto h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
            ) : (
              <ChevronDownIcon className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80 p-2">
          <div className="flex min-w-0 items-center gap-3 p-2">
            <IdentityAvatar avatarUrl={avatarUrl} className="h-12 w-12" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs uppercase text-muted-foreground">
                <WalletCardsIcon className="h-3 w-3" />
                {identityKind}
              </div>
              <div className="truncate text-sm font-medium" title={displayName}>
                {displayName}
              </div>
              {identityDetail && (
                <div className="truncate text-xs text-muted-foreground">{identityDetail}</div>
              )}
            </div>
          </div>
          <div className="mx-2 flex items-center gap-2 rounded-sm bg-muted p-2">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase text-muted-foreground">DID</div>
              <div className="truncate font-mono text-[11px] text-muted-foreground" title={did}>
                {shortDid(did)}
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              aria-label="Copy DID"
              onClick={(event) => {
                event.preventDefault();
                void copyDid();
              }}
            >
              <CopyIcon className="h-4 w-4" />
            </Button>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => {
              void clearStorage();
            }}
          >
            <LogOutIcon className="mr-2 h-4 w-4" />
            Disconnect
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <Button
      variant="outline"
      className={connectButtonClassName}
      disabled={isConnecting}
      onClick={() => void handleConnect()}
    >
      {isConnecting ? (
        <>
          Connecting
          <Loader2Icon className="ml-2 h-4 w-4 animate-spin" />
        </>
      ) : (
        <>
          Connect
          <LogInIcon className="ml-2 h-4 w-4" />
        </>
      )}
    </Button>
  );
};

function IdentityAvatar({ avatarUrl, className }: { avatarUrl?: string; className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-full border bg-background", className)}>
      {avatarUrl ? (
        <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <UserIcon className="h-4 w-4 text-muted-foreground" />
      )}
    </span>
  );
}

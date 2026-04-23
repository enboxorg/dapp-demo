import { LogInIcon, Loader2Icon, PowerIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useEnbox } from "./use-enbox";
import ConnectSelector from "@/components/connect/connect-selector";
import { toastError } from "@/lib/utils";

interface EnboxConnectionProps {
  connectButtonClassName?: string;
}

export const EnboxConnection = ({
  connectButtonClassName,
}: EnboxConnectionProps): JSX.Element => {
  const { did, isConnecting, disconnect } = useEnbox();
  const [isOpen, setIsOpen] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const handleDisconnect = async (): Promise<void> => {
    if (!disconnect) {
      return;
    }
    setIsDisconnecting(true);
    try {
      await disconnect();
    } catch (error) {
      toastError('Disconnect failed', error);
    } finally {
      setIsDisconnecting(false);
    }
  };

  if (did) {
    return (
      <div className="flex flex-col gap-2">
        <div
          className="text-xs break-all font-mono rounded bg-muted p-2 text-muted-foreground"
          data-testid="connected-did"
          title={did}
        >
          {did}
        </div>
        <Button
          variant="outline"
          onClick={handleDisconnect}
          disabled={isDisconnecting}
          data-testid="disconnect-button"
        >
          {isDisconnecting ? (
            <>Disconnecting <Loader2Icon className="ml-2 h-4 w-4 animate-spin" /></>
          ) : (
            <>Disconnect <PowerIcon className="ml-2 h-4 w-4" /></>
          )}
        </Button>
      </div>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        className={connectButtonClassName}
        disabled={isConnecting}
        onClick={() => setIsOpen(true)}
        data-testid="connect-cta"
      >
        {isConnecting ? (
          <>
            Connecting <Loader2Icon className="ml-2 h-4 w-4 animate-spin" />
          </>
        ) : (
          <>
            Connect <LogInIcon className="ml-2 h-4 w-4" />
          </>
        )}
      </Button>

      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black bg-opacity-60 flex items-center justify-center p-4">
          <ConnectSelector close={() => setIsOpen(false)} />
        </div>
      )}
    </>
  );
};

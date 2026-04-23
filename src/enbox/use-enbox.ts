import { useContext } from "react";
import { EnboxContext } from "./EnboxProvider";

export const useEnbox = () => {
  const context = useContext(EnboxContext);
  if (!context) {
    throw new Error("useEnbox must be used within an EnboxProvider");
  }

  const {
    enbox,
    auth,
    did,
    recoveryPhrase,
    isConnecting,
    connect,
    restoreSession,
    disconnect,
    previouslyConnected,
    walletConnect,
    protocolsInitialized,
    dismissRecoveryPhrase,
    dismissError,
    lastError,
  } = context;

  const isConnected = enbox !== undefined;

  return {
    isConnecting,
    connect,
    restoreSession,
    disconnect,
    enbox,
    auth,
    did,
    recoveryPhrase,
    isConnected,
    previouslyConnected,
    walletConnect,
    protocolsInitialized,
    dismissRecoveryPhrase,
    dismissError,
    lastError,
  };
};

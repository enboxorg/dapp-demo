import { useContext } from "react";
import { EnboxContext } from "./EnboxProvider";

export const useEnbox = () => {
  const context = useContext(EnboxContext);
  if (!context) {
    throw new Error("useEnbox must be used within an EnboxProvider");
  }

  const { enboxConnection, isConnecting, connect, previouslyConnected, walletConnect, protocolsInitialized } = context;

  const isConnected = enboxConnection !== undefined;

  return {
    enboxConnection,
    isConnecting,
    connect,
    enbox: enboxConnection?.enbox,
    did: enboxConnection?.did,
    isConnected,
    previouslyConnected,
    walletConnect,
    protocolsInitialized,
  };
};

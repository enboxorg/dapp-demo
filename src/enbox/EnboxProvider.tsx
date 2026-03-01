import React, { createContext, useEffect, useState } from "react";

import { ConnectOptions, Enbox, EnboxConnectResult } from "@enbox/api";
import { installProtocols } from "./protocols";

declare global {
  interface Window {
    enbox: EnboxConnectResult;
  }
}

interface EnboxContextProps {
  previouslyConnected: boolean;
  protocolsInitialized: boolean;
  enboxConnection?: EnboxConnectResult;
  connect?: () => Promise<EnboxConnectResult>;
  walletConnect?: (walletConnectOptions: ConnectOptions) => Promise<EnboxConnectResult>;
  isConnecting: boolean;
}

export const EnboxContext = createContext<EnboxContextProps>({
  previouslyConnected: false,
  isConnecting: false,
  protocolsInitialized: false,
});

export const EnboxProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {

  const [ previouslyConnected, setPreviouslyConnected ] = useState(false);
  const [protocolsInitialized, setProtocolsInitialized] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [enboxConnection, setEnboxConnection] = useState<
    EnboxConnectResult | undefined
  >(undefined);

  useEffect(() => {
    const previouslyConnected = localStorage.getItem('previouslyConnected');
    if (previouslyConnected) {
      setPreviouslyConnected(previouslyConnected === 'true');
    }

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === 'previouslyConnected') {
        setPreviouslyConnected(event.newValue === 'true');
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [ setPreviouslyConnected ]);

  useEffect(() => {
    if (enboxConnection && !protocolsInitialized) {
      // Check if we have a valid DID before installing protocols
      if (!enboxConnection.did) {
        console.error('EnboxConnection exists but DID is undefined:', enboxConnection);
        return;
      }
      
      console.log('Installing protocols for DID:', enboxConnection.did);
      installProtocols(enboxConnection.enbox).then(
        (installationResult) => {
          setProtocolsInitialized(installationResult);
        }
      ).catch((error) => {
        console.error('Protocol installation error:', error);
      });
    }
  }, [enboxConnection, protocolsInitialized]);

  const walletConnect = async (walletConnectOptions: ConnectOptions) => {
    try {
      console.log('Starting wallet connection with options:', walletConnectOptions);
      const connection = await Enbox.connect({ walletConnectOptions, sync: '15s' });
      console.log('Connection result:', connection);
      
      if (!connection || !connection.did) {
        throw new Error('Invalid connection result - missing did');
      }
      
      window.enbox = connection;
      localStorage.setItem('previouslyConnected', 'true');
      setEnboxConnection(connection);
      setIsConnecting(false);
      return connection;
    } catch (error) {
      console.error('Wallet connection error:', error);
      setIsConnecting(false);
      throw error;
    }
  }

  const connect = async () => {
    setIsConnecting(true);

    try {
      const connection = await Enbox.connect({ sync: '15s' });
      window.enbox = connection;
      localStorage.setItem('previouslyConnected', 'true');
      setEnboxConnection(connection);
      setIsConnecting(false);
      return connection;
    } catch (error) {
      setIsConnecting(false);
      throw error;
    }
  };

  return (
    <EnboxContext.Provider
      value={{
        previouslyConnected,
        protocolsInitialized,
        walletConnect,
        connect,
        enboxConnection,
        isConnecting,
      }}
    >
      {children}
    </EnboxContext.Provider>
  );
};

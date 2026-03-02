import React, { createContext, useEffect, useRef, useState } from "react";

import { AuthManager } from "@enbox/auth";
import type { AuthSession, WalletConnectOptions } from "@enbox/auth";
import { Enbox } from "@enbox/api";
import { installProtocols } from "./protocols";

declare global {
  interface Window {
    enbox: Enbox;
  }
}

interface EnboxContextProps {
  previouslyConnected: boolean;
  protocolsInitialized: boolean;
  enbox?: Enbox;
  did?: string;
  connect?: () => Promise<void>;
  walletConnect?: (options: Omit<WalletConnectOptions, 'sync'>) => Promise<void>;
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
  const authRef = useRef<AuthManager>();

  const [previouslyConnected, setPreviouslyConnected] = useState(false);
  const [protocolsInitialized, setProtocolsInitialized] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [enbox, setEnbox] = useState<Enbox | undefined>(undefined);
  const [did, setDid] = useState<string | undefined>(undefined);

  // Initialize AuthManager once.
  useEffect(() => {
    AuthManager.create({ sync: '15s' }).then((auth) => {
      authRef.current = auth;
    });
  }, []);

  useEffect(() => {
    const prev = localStorage.getItem('previouslyConnected');
    if (prev) {
      setPreviouslyConnected(prev === 'true');
    }

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === 'previouslyConnected') {
        setPreviouslyConnected(event.newValue === 'true');
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [setPreviouslyConnected]);

  /** After a successful session, wire up the Enbox API and install protocols. */
  const onSession = (session: AuthSession) => {
    const api = Enbox.connect({ session });
    window.enbox = api;
    setEnbox(api);
    setDid(session.did);
    localStorage.setItem('previouslyConnected', 'true');
  };

  useEffect(() => {
    if (enbox && !protocolsInitialized) {
      if (!did) {
        console.error('Enbox connection exists but DID is undefined');
        return;
      }

      console.log('Installing protocols for DID:', did);
      installProtocols(enbox).then(
        (installationResult) => {
          setProtocolsInitialized(installationResult);
        }
      ).catch((error) => {
        console.error('Protocol installation error:', error);
      });
    }
  }, [enbox, did, protocolsInitialized]);

  const walletConnect = async (options: Omit<WalletConnectOptions, 'sync'>) => {
    const auth = authRef.current;
    if (!auth) { throw new Error('AuthManager not initialized'); }

    try {
      console.log('Starting wallet connection with options:', options);
      const session = await auth.walletConnect(options as WalletConnectOptions);
      console.log('Connection result: DID', session.did);

      onSession(session);
      setIsConnecting(false);
    } catch (error) {
      console.error('Wallet connection error:', error);
      setIsConnecting(false);
      throw error;
    }
  };

  const connect = async () => {
    const auth = authRef.current;
    if (!auth) { throw new Error('AuthManager not initialized'); }

    setIsConnecting(true);

    try {
      // Try restoring a previous session first, then fall back to new connect.
      const session = await auth.restoreSession() ?? await auth.connect();
      onSession(session);
      setIsConnecting(false);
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
        enbox,
        did,
        isConnecting,
      }}
    >
      {children}
    </EnboxContext.Provider>
  );
};

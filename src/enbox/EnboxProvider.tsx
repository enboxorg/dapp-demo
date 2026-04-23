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

/**
 * Default remote DWN endpoint for this research-preview demo.
 *
 * NOTE: keep in sync with the README "Known Limitations" section and the
 * top-level mission validation contract (VAL-CROSS-003). This demo uses
 * the hosted Fly.io DWN; the tester's tenant is registered against it
 * via provider-auth-v0 during the connect flow.
 */
export const DEFAULT_DWN_ENDPOINT = 'https://enbox-dwn.fly.dev';

/** Interval for DWN sync. Also referenced by the sync-timing validator. */
export const DEFAULT_SYNC_INTERVAL = '15s' as const;

/**
 * Keys written to localStorage by the provider. Exported so the
 * disconnect / reset affordance can clear them without guessing.
 */
export const ENBOX_LOCAL_STORAGE_KEYS = [
  'previouslyConnected',
] as const;

interface EnboxContextProps {
  previouslyConnected: boolean;
  protocolsInitialized: boolean;
  enbox?: Enbox;
  auth?: AuthManager;
  did?: string;
  recoveryPhrase?: string;
  connect?: (password: string) => Promise<void>;
  walletConnect?: (options: Omit<WalletConnectOptions, 'sync'>) => Promise<void>;
  restoreSession?: (password: string) => Promise<boolean>;
  disconnect?: () => Promise<void>;
  dismissRecoveryPhrase?: () => void;
  dismissError?: () => void;
  isConnecting: boolean;
  lastError?: string;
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
  const [auth, setAuth] = useState<AuthManager | undefined>(undefined);
  const [did, setDid] = useState<string | undefined>(undefined);
  const [recoveryPhrase, setRecoveryPhrase] = useState<string | undefined>(undefined);
  const [lastError, setLastError] = useState<string | undefined>(undefined);

  // Initialize AuthManager once.
  useEffect(() => {
    AuthManager.create({
      sync         : DEFAULT_SYNC_INTERVAL,
      dwnEndpoints : [DEFAULT_DWN_ENDPOINT],
      registration : {
        /**
         * Default hosted DWN runs the built-in `OpenAuthHandler`
         * (see `@enbox/dwn-server`'s `open-auth-handler.ts`). The
         * authorize endpoint returns `{ code, state }` as JSON with
         * no user interaction required — so a plain `fetch` is
         * sufficient.
         *
         * A "real" provider (passkey, OIDC, …) would instead open a
         * popup/new tab and wait for a redirect back.
         */
        onProviderAuthRequired: async ({ authorizeUrl }) => {
          const res = await fetch(authorizeUrl, {
            method : 'GET',
            signal : AbortSignal.timeout(30_000),
          });
          if (!res.ok) {
            throw new Error(
              `provider-auth-v0 authorize failed: ${res.status} ${res.statusText}`,
            );
          }
          const { code, state } = await res.json() as { code: string; state: string };
          return { code, state };
        },
        onSuccess : () => {
          console.info('[EnboxProvider] DWN registration complete');
        },
        onFailure: (error) => {
          console.error('[EnboxProvider] DWN registration failed', error);
          setLastError(
            `DWN registration failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        },
      },
    }).then((instance) => {
      authRef.current = instance;
      setAuth(instance);

      // Surface a visible error if any subsequent sync failure happens.
      // AuthManager already logs sync failures; also listen for state
      // transitions to detect unexpected drops.
      instance.on('state-change', ({ previous, current }) => {
        console.info('[EnboxProvider] auth state', previous, '→', current);
      });
    }).catch((error) => {
      console.error('[EnboxProvider] failed to create AuthManager', error);
      setLastError(
        `Failed to initialize AuthManager: ${error instanceof Error ? error.message : String(error)}`,
      );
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
    setPreviouslyConnected(true);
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
          if (!installationResult) {
            setLastError('Protocol installation returned false. Check console for details.');
          }
        }
      ).catch((error) => {
        console.error('Protocol installation error:', error);
        setLastError(
          `Protocol installation failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    }
  }, [enbox, did, protocolsInitialized]);

  const walletConnect = async (options: Omit<WalletConnectOptions, 'sync'>) => {
    const authInstance = authRef.current;
    if (!authInstance) { throw new Error('AuthManager not initialized'); }

    setIsConnecting(true);
    setLastError(undefined);

    try {
      console.log('Starting wallet connection with options:', options);
      const session = await authInstance.walletConnect(options as WalletConnectOptions);
      console.log('Connection result: DID', session.did);

      onSession(session);
    } catch (error) {
      console.error('Wallet connection error:', error);
      setLastError(
        `Wallet connect failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    } finally {
      setIsConnecting(false);
    }
  };

  /**
   * Password-based first-launch connect. Creates a new identity on the
   * authenticated agent, registers the tenant against the configured DWN,
   * and starts sync.
   *
   * The 12-word BIP-39 recovery phrase produced during vault
   * initialisation is surfaced so the tester can record it (VAL-DEMO-003).
   */
  const connect = async (password: string) => {
    const authInstance = authRef.current;
    if (!authInstance) { throw new Error('AuthManager not initialized'); }

    // Enforce a visible password boundary. The dapp-demo NEVER uses the
    // `INSECURE_DEFAULT_PASSWORD` fallback — testers set a real value.
    if (!password || password.length < 12) {
      const message = 'Password must be at least 12 characters long.';
      setLastError(message);
      throw new Error(message);
    }

    setIsConnecting(true);
    setLastError(undefined);

    try {
      let session = await authInstance.restoreSession({ password });
      if (!session) {
        session = await authInstance.connect({ password, createIdentity: true });
      }

      // AuthSession.recoveryPhrase is populated on first-launch only.
      // Surface it so the tester can record their 12-word phrase.
      if (session.recoveryPhrase) {
        setRecoveryPhrase(session.recoveryPhrase);
      }

      onSession(session);
    } catch (error) {
      console.error('Connect error:', error);
      setLastError(
        `Connect failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    } finally {
      setIsConnecting(false);
    }
  };

  /**
   * Attempt a password-based session restore for a previously-connected
   * vault. Returns `true` if a session was restored.
   */
  const restoreSession = async (password: string): Promise<boolean> => {
    const authInstance = authRef.current;
    if (!authInstance) { throw new Error('AuthManager not initialized'); }

    setIsConnecting(true);
    setLastError(undefined);

    try {
      const session = await authInstance.restoreSession({ password });
      if (session) {
        onSession(session);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Restore-session error:', error);
      setLastError(
        `Restore session failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    } finally {
      setIsConnecting(false);
    }
  };

  /**
   * Disconnect and return the app to first-visit state: clear all
   * localStorage + IndexedDB so a subsequent reload lands on the Connect
   * CTA with no residual session data.
   */
  const disconnect = async (): Promise<void> => {
    const authInstance = authRef.current;
    setIsConnecting(true);
    setLastError(undefined);

    // Race each step against a short timeout so a hung LevelDB / sync
    // teardown never traps the user in a "Disconnecting…" spinner.
    const withTimeout = async <T,>(p: Promise<T>, ms: number, label: string): Promise<void> => {
      try {
        await Promise.race([
          p,
          new Promise<void>((_, reject) => setTimeout(
            () => reject(new Error(`${label} timed out after ${ms}ms`)),
            ms,
          )),
        ]);
      } catch (err) {
        console.warn(`[EnboxProvider] ${label}:`, err);
      }
    };

    try {
      if (authInstance) {
        // `clearStorage: true` may close LevelDB while the sync engine is
        // mid-push; don't let it hold the disconnect open.
        await withTimeout(
          authInstance.disconnect({ clearStorage: true }) as unknown as Promise<void>,
          2_000,
          'AuthManager.disconnect',
        );
      }

      // Belt-and-suspenders: clear any residual app state we own.
      try { localStorage.clear(); } catch { /* ignore */ }

      await withTimeout(
        (async () => {
          const dbs = await indexedDB.databases?.();
          if (Array.isArray(dbs)) {
            await Promise.all(
              dbs
                .filter((db) => typeof db.name === 'string')
                .map((db) => new Promise<void>((resolve) => {
                  const req = indexedDB.deleteDatabase(db.name as string);
                  req.onsuccess = req.onerror = req.onblocked = () => resolve();
                })),
            );
          }
        })(),
        2_000,
        'IndexedDB cleanup',
      );
    } finally {
      // Reset React-managed state even if the hard reload races ahead.
      setEnbox(undefined);
      setDid(undefined);
      setRecoveryPhrase(undefined);
      setPreviouslyConnected(false);
      setProtocolsInitialized(false);
      setIsConnecting(false);

      // Trigger a hard reload so the AuthManager is re-created against
      // a clean slate. `setTimeout(0)` lets the current microtask drain
      // (and the React state updates above flush) before navigation.
      setTimeout(() => {
        try {
          window.location.reload();
        } catch { /* ignore */ }
      }, 0);
    }
  };

  const dismissRecoveryPhrase = (): void => setRecoveryPhrase(undefined);
  const dismissError = (): void => setLastError(undefined);

  return (
    <EnboxContext.Provider
      value={{
        previouslyConnected,
        protocolsInitialized,
        walletConnect,
        connect,
        restoreSession,
        disconnect,
        dismissRecoveryPhrase,
        dismissError,
        enbox,
        auth,
        did,
        recoveryPhrase,
        isConnecting,
        lastError,
      }}
    >
      {children}
    </EnboxContext.Provider>
  );
};

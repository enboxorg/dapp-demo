import React, { createContext, useCallback, useEffect, useRef, useState } from "react";

import { AuthManager, Enbox, isSessionExpiredError, isSessionInvalidError } from "@enbox/browser";
import type { AuthSession } from "@enbox/browser";

import {
  connectLocalVaultEffect,
  connectWalletEffect,
  createDappAuthManagerEffect,
  disconnectAuthEffect,
  disconnectEnboxEffect,
  getOrCreateVaultPasswordEffect,
  isIncorrectVaultPasswordError,
  resetScopedDappAuthStorageEffect,
  restoreSessionEffect,
} from "./auth-effects";
import { DAPP_PROTOCOLS } from "./config";
import { runEnboxPromise } from "./effect/runtime";
import { ensureProtocolsReadyEffect } from "./protocols";

declare global {
  interface Window {
    enbox: Enbox;
  }
}

interface EnboxContextProps {
  auth: AuthManager | null;
  protocolsInitialized: boolean;
  protocolSetupError?: string;
  enbox?: Enbox;
  did?: string;
  delegateDid?: string;
  isConnecting: boolean;
  isConnected: boolean;
  isDelegateSession: boolean;
  connectLocal: () => Promise<void>;
  connectWallet: () => Promise<void>;
  applySession: (session: AuthSession) => void;
  disconnect: (options?: { clearStorage?: boolean }) => Promise<void>;
  recoveryPhrase?: string;
  clearRecoveryPhrase: () => void;
}

export const EnboxContext = createContext<EnboxContextProps>({
  auth: null,
  protocolsInitialized: false,
  isConnecting: false,
  isConnected: false,
  isDelegateSession: false,
  connectLocal: () => Promise.reject(new Error("EnboxProvider not mounted")),
  connectWallet: () => Promise.reject(new Error("EnboxProvider not mounted")),
  applySession: () => {},
  disconnect: () => Promise.reject(new Error("EnboxProvider not mounted")),
  clearRecoveryPhrase: () => {},
});

export const EnboxProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const authRef = useRef<AuthManager | null>(null);
  const stopMonitorRef = useRef<(() => void) | null>(null);

  const [protocolsInitialized, setProtocolsInitialized] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [enbox, setEnbox] = useState<Enbox | undefined>();
  const [did, setDid] = useState<string | undefined>();
  const [delegateDid, setDelegateDid] = useState<string | undefined>();
  const [isDelegateSession, setIsDelegateSession] = useState(false);
  const [protocolSetupError, setProtocolSetupError] = useState<string | undefined>();
  const [recoveryPhrase, setRecoveryPhrase] = useState<string | undefined>();

  const applySession = useCallback((session: AuthSession) => {
    const api = Enbox.fromSession(session);
    const isDelegate = !!session.delegateDid;

    window.enbox = api;

    setProtocolsInitialized(false);
    setProtocolSetupError(undefined);
    setEnbox(api);
    setDid(session.did);
    setDelegateDid(session.delegateDid);
    setIsDelegateSession(isDelegate);

    if (session.recoveryPhrase) {
      setRecoveryPhrase(session.recoveryPhrase);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setIsConnecting(true);

      try {
        const password = await runEnboxPromise(getOrCreateVaultPasswordEffect());
        const auth = await runEnboxPromise(createDappAuthManagerEffect(password));

        if (cancelled) {
          return;
        }

        authRef.current = auth;

        const session = await runEnboxPromise(restoreSessionEffect(auth, password));
        if (!cancelled && session) {
          applySession(session);
        }
      } catch (error) {
        console.error("[focus-boards] Auth init failed:", error);
      } finally {
        if (!cancelled) {
          setIsConnecting(false);
        }
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [applySession]);

  useEffect(() => {
    if (!enbox || protocolsInitialized) {
      return;
    }

    let cancelled = false;

    setProtocolSetupError(undefined);

    runEnboxPromise(ensureProtocolsReadyEffect(enbox, delegateDid))
      .then((installationResult) => {
        if (!cancelled) {
          setProtocolsInitialized(installationResult);
          if (!installationResult) {
            setProtocolSetupError("Protocol setup failed. Check the console for the underlying Enbox SDK error.");
          }
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Protocol installation error:", error);
          setProtocolSetupError(error instanceof Error ? error.message : "Protocol setup failed.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [delegateDid, enbox, protocolsInitialized]);

  const connectLocal = useCallback(async () => {
    const auth = authRef.current;
    if (!auth) {
      throw new Error("AuthManager not ready");
    }

    setIsConnecting(true);
    try {
      const password = await runEnboxPromise(getOrCreateVaultPasswordEffect());
      const session = await runEnboxPromise(connectLocalVaultEffect(auth, password));
      applySession(session);
    } finally {
      setIsConnecting(false);
    }
  }, [applySession]);

  const connectWallet = useCallback(async () => {
    let auth = authRef.current;
    if (!auth) {
      throw new Error("AuthManager not ready");
    }

    const connectWithAuth = (activeAuth: AuthManager) =>
      runEnboxPromise(connectWalletEffect(activeAuth, DAPP_PROTOCOLS));

    setIsConnecting(true);
    try {
      let session: AuthSession;
      try {
        session = await connectWithAuth(auth);
      } catch (error) {
        if (!isIncorrectVaultPasswordError(error)) {
          throw error;
        }

        console.warn("[focus-boards] Resetting stale local dapp vault after password mismatch");
        await runEnboxPromise(resetScopedDappAuthStorageEffect());
        const password = await runEnboxPromise(getOrCreateVaultPasswordEffect());
        auth = await runEnboxPromise(createDappAuthManagerEffect(password));
        authRef.current = auth;
        session = await connectWithAuth(auth);
      }

      applySession(session);
    } finally {
      setIsConnecting(false);
    }
  }, [applySession]);

  const disconnect = useCallback(async (options?: { clearStorage?: boolean }) => {
    const auth = authRef.current;

    try {
      await runEnboxPromise(disconnectEnboxEffect(enbox));
      if (auth) {
        await runEnboxPromise(disconnectAuthEffect(auth, { clearStorage: options?.clearStorage }));
      }
    } finally {
      setEnbox(undefined);
      setDid(undefined);
      setDelegateDid(undefined);
      setIsDelegateSession(false);
      setRecoveryPhrase(undefined);
      setProtocolsInitialized(false);
      setProtocolSetupError(undefined);

      if (options?.clearStorage) {
        window.location.reload();
      }
    }
  }, [enbox]);

  // Keep delegate (wallet) sessions alive: renew grants before they expire and
  // reset to the connect screen once the session can no longer be recovered.
  // The monitor is tied to the component lifecycle - it starts when a delegate
  // session becomes active (fresh connect or restore) and stops on disconnect
  // (isDelegateSession flips false) and on unmount (cleanup). Renewal runs
  // through the connect handler, so it may briefly surface wallet UI.
  useEffect(() => {
    const auth = authRef.current;
    if (!auth || !isDelegateSession) {
      return;
    }

    stopMonitorRef.current?.();
    stopMonitorRef.current = auth.startConnectionMonitor({
      autoRefresh: { protocols: DAPP_PROTOCOLS },
      onError: (err) => {
        if (isSessionExpiredError(err) || isSessionInvalidError(err)) {
          void disconnect();
        } else {
          console.warn("[focus-boards] connection refresh failed; will retry", err);
        }
      },
    });

    return () => {
      stopMonitorRef.current?.();
      stopMonitorRef.current = null;
    };
  }, [disconnect, isDelegateSession]);

  const clearRecoveryPhrase = useCallback(() => {
    setRecoveryPhrase(undefined);
  }, []);

  return (
    <EnboxContext.Provider
      value={{
        auth: authRef.current,
        protocolsInitialized,
        protocolSetupError,
        enbox,
        did,
        delegateDid,
        isConnecting,
        isConnected: enbox !== undefined,
        isDelegateSession,
        connectLocal,
        connectWallet,
        applySession,
        disconnect,
        recoveryPhrase,
        clearRecoveryPhrase,
      }}
    >
      {children}
    </EnboxContext.Provider>
  );
};

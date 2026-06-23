import { Effect } from "effect";
import { AuthManager, BrowserConnectHandler } from "@enbox/browser";
import type {
  AuthManagerOptions,
  Enbox,
  ProtocolRequest,
} from "@enbox/browser";
import { BrowserStorage } from "@enbox/auth";
import type { ProviderAuthParams, ProviderAuthResult } from "@enbox/auth";

import {
  AUTH_DATA_PATH,
  AUTH_STORAGE_PREFIX,
  DAPP_NAME,
  DWN_ENDPOINTS,
  IDENTITY_SYNC_PROTOCOLS,
  VAULT_PASSWORD_STORAGE_KEY,
  WALLET_OPTIONS,
} from "./config";
import { DwnRegistrationError, sdkError } from "./effect/errors";
import { runEnboxPromise } from "./effect/runtime";
import {
  getOrCreateLocalStorageValueEffect,
  indexedDbDeleteByNamePartEffect,
  localStorageRemoveByPrefixEffect,
  localStorageRemoveEffect,
  randomHexEffect,
} from "@/lib/browser-effects";

export type DappAuthManager = Awaited<ReturnType<typeof AuthManager.create>>;
export type DappAuthSession = Awaited<ReturnType<DappAuthManager["connectVault"]>>;

export function getOrCreateVaultPasswordEffect() {
  return getOrCreateLocalStorageValueEffect(
    VAULT_PASSWORD_STORAGE_KEY,
    () => randomHexEffect(32),
  );
}

export function resolveProviderAuthEffect(request: ProviderAuthParams) {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: () => fetch(request.authorizeUrl, { signal: AbortSignal.timeout(30_000) }),
      catch: sdkError("providerAuth.fetch"),
    });

    if (!response.ok) {
      const responseText = yield* Effect.tryPromise({
        try: () => response.text(),
        catch: sdkError("providerAuth.errorText"),
      });

      return yield* Effect.fail(
        new DwnRegistrationError({
          operation: "providerAuth.fetch",
          endpoint: request.dwnEndpoint,
          cause: response,
          message: `Provider auth failed (${response.status}): ${responseText}`,
        }),
      );
    }

    const data = yield* Effect.tryPromise({
      try: () => response.json() as Promise<ProviderAuthResult>,
      catch: sdkError("providerAuth.response.json"),
    });

    if (data.state !== request.state) {
      return yield* Effect.fail(
        new DwnRegistrationError({
          operation: "providerAuth.state",
          endpoint: request.dwnEndpoint,
          cause: { expected: request.state, actual: data.state },
          message: "Provider auth state mismatch - possible CSRF",
        }),
      );
    }

    return data;
  });
}

export function createDappAuthManagerEffect(password: string) {
  return Effect.tryPromise({
    try: () =>
      AuthManager.create({
        dataPath: AUTH_DATA_PATH,
        password,
        storage: new BrowserStorage(AUTH_STORAGE_PREFIX),
        dwnEndpoints: DWN_ENDPOINTS,
        identitySyncProtocols: IDENTITY_SYNC_PROTOCOLS,
        connectHandler: BrowserConnectHandler({
          wallets: WALLET_OPTIONS,
          appName: DAPP_NAME,
          appIcon: `${globalThis.window.location.origin}/favicon.svg`,
        }),
        registration: {
          onSuccess: () => console.info("[focus-boards] DWN registration complete"),
          onFailure: (error: unknown) => console.warn("[focus-boards] DWN registration failed:", error),
          persistTokens: true,
          onProviderAuthRequired: (params: ProviderAuthParams) =>
            runEnboxPromise(resolveProviderAuthEffect(params)),
        },
      } satisfies AuthManagerOptions),
    catch: sdkError("authManager.create"),
  });
}

export function isIncorrectVaultPasswordError(error: unknown): boolean {
  return error instanceof Error
    && error.message.includes("Unable to unlock the vault due to an incorrect password");
}

export function resetScopedDappAuthStorageEffect() {
  return Effect.gen(function* () {
    yield* localStorageRemoveEffect(VAULT_PASSWORD_STORAGE_KEY);
    yield* localStorageRemoveByPrefixEffect(AUTH_STORAGE_PREFIX);
    yield* indexedDbDeleteByNamePartEffect(AUTH_DATA_PATH);
  });
}

export function restoreSessionEffect(auth: DappAuthManager, password: string) {
  return Effect.tryPromise({
    try: () => auth.restoreSession({ password }),
    catch: sdkError("authManager.restoreSession"),
  });
}

export function connectLocalVaultEffect(auth: DappAuthManager, password: string) {
  return Effect.tryPromise({
    try: () =>
      auth.connectVault({
        password,
        createIdentity: true,
        sync: "5m",
        dwnEndpoints: DWN_ENDPOINTS,
        identitySyncProtocols: IDENTITY_SYNC_PROTOCOLS,
      }),
    catch: sdkError("authManager.connectVault"),
  });
}

export function disconnectAuthEffect(
  auth: DappAuthManager,
  options?: Parameters<DappAuthManager["disconnect"]>[0],
) {
  return Effect.tryPromise({
    try: () => auth.disconnect(options),
    catch: sdkError("authManager.disconnect"),
  });
}

export function disconnectEnboxEffect(enbox: Enbox | undefined) {
  if (!enbox) {
    return Effect.void;
  }

  return Effect.tryPromise({
    try: () => enbox.disconnect(),
    catch: sdkError("enbox.disconnect"),
  });
}

export function connectWalletEffect(
  auth: DappAuthManager,
  protocols: ProtocolRequest[],
) {
  return Effect.tryPromise({
    try: () =>
      auth.connect({
        protocols,
      }),
    catch: sdkError("authManager.connectWallet"),
  });
}

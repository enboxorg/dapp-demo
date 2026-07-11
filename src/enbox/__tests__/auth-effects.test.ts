import { describe, expect, it, vi } from "vitest";

import { runEnboxPromise } from "../effect/runtime";
import {
  connectWalletEffect,
  isIncorrectVaultPasswordError,
  resetScopedDappAuthStorageEffect,
  resolveProviderAuthEffect,
  type DappAuthManager,
} from "../auth-effects";
import { AUTH_STORAGE_PREFIX, VAULT_PASSWORD_STORAGE_KEY } from "../config";

const providerRequest = {
  authorizeUrl: "https://auth.example/authorize",
  dwnEndpoint: "https://dwn.example",
  state: "state-1",
};

describe("auth effects", () => {
  it("resolves provider auth and validates state", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(
        JSON.stringify({ code: "code-1", state: "state-1" }),
        { status: 200 },
      )),
    );

    await expect(runEnboxPromise(resolveProviderAuthEffect(providerRequest))).resolves.toEqual({
      code: "code-1",
      state: "state-1",
    });
  });

  it("fails provider auth on HTTP errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("nope", { status: 401 })),
    );

    await expect(runEnboxPromise(resolveProviderAuthEffect(providerRequest))).rejects.toMatchObject({
      _tag: "DwnRegistrationError",
      endpoint: "https://dwn.example",
      message: "Provider auth failed (401): nope",
    });
  });

  it("fails provider auth on state mismatch", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(
        JSON.stringify({ code: "code-1", state: "other" }),
        { status: 200 },
      )),
    );

    await expect(runEnboxPromise(resolveProviderAuthEffect(providerRequest))).rejects.toMatchObject({
      _tag: "DwnRegistrationError",
      message: "Provider auth state mismatch - possible CSRF",
    });
  });

  it("delegates wallet connect to AuthManager with the SDK connect handler", async () => {
    const protocols = [{ protocol: "https://example/protocol" }] as never;
    const session = { did: "did:example:alice" };
    const auth = {
      connect: vi.fn().mockResolvedValue(session),
    } as unknown as DappAuthManager;

    const connection = runEnboxPromise(connectWalletEffect(auth, protocols));

    // BrowserConnectHandler opens the wallet popup synchronously so strict
    // popup blockers still recognize the originating click as a user gesture.
    expect(auth.connect).toHaveBeenCalledWith({ protocols });
    await expect(connection).resolves.toBe(session);
  });

  it("detects incorrect local vault passwords", () => {
    expect(isIncorrectVaultPasswordError(
      new Error("HdIdentityVault: Unable to unlock the vault due to an incorrect password."),
    )).toBe(true);
    expect(isIncorrectVaultPasswordError(new Error("Connection denied"))).toBe(false);
  });

  it("resets scoped dapp auth localStorage without clearing unrelated keys", async () => {
    localStorage.setItem(VAULT_PASSWORD_STORAGE_KEY, "old-password");
    localStorage.setItem(`${AUTH_STORAGE_PREFIX}enbox:auth:activeIdentity`, "did:example:old");
    localStorage.setItem("unrelated", "keep");

    await runEnboxPromise(resetScopedDappAuthStorageEffect());

    expect(localStorage.getItem(VAULT_PASSWORD_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(`${AUTH_STORAGE_PREFIX}enbox:auth:activeIdentity`)).toBeNull();
    expect(localStorage.getItem("unrelated")).toBe("keep");
  });
});

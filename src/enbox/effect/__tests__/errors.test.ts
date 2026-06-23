import { describe, expect, it } from "vitest";

import {
  enboxEffectErrorToError,
  focusBoardRepositoryError,
  getUnknownErrorMessage,
  getUserFacingErrorMessage,
  isReconnectRequiredError,
  sdkError,
  storageError,
} from "../errors";

describe("enbox effect errors", () => {
  it("extracts useful messages from unknown error shapes", () => {
    expect(getUnknownErrorMessage(new Error("boom"))).toBe("boom");
    expect(getUnknownErrorMessage("plain")).toBe("plain");
    expect(getUnknownErrorMessage({ message: "object message" })).toBe("object message");
    expect(getUnknownErrorMessage(undefined, "fallback")).toBe("fallback");
  });

  it("creates tagged SDK, storage, and repository errors", () => {
    expect(sdkError("auth.connect")("denied")).toMatchObject({
      _tag: "EnboxSdkError",
      operation: "auth.connect",
      message: "denied",
    });
    expect(storageError("localStorage.get")(new Error("blocked"))).toMatchObject({
      _tag: "EnboxStorageError",
      operation: "localStorage.get",
      message: "blocked",
    });
    expect(focusBoardRepositoryError("focusBoard.list")(null)).toMatchObject({
      _tag: "FocusBoardRepositoryError",
      operation: "focusBoard.list",
      message: "focusBoard.list failed",
    });
  });

  it("normalizes non-Error failures to Error", () => {
    expect(enboxEffectErrorToError("failed")).toEqual(new Error("failed"));
    const error = new Error("already an error");
    expect(enboxEffectErrorToError(error)).toBe(error);
  });

  it("maps known DWN and permission failures to user-facing messages", () => {
    expect(getUserFacingErrorMessage(new Error("AgentDwnApi: Unable to get signer: Key not found"))).toMatch(
      /cannot sign DWN writes/,
    );
    expect(getUserFacingErrorMessage(new Error(
      "CachedPermissions: No permissions found for ProtocolsConfigure: https://identity.foundation/protocols/profile",
    ))).toMatch(/expired or no longer has active grants/);
    expect(getUserFacingErrorMessage(new Error(
      "ProtocolsConfigureComposedProtocolNotInstalled: composed protocol is not installed",
    ))).toMatch(/target identity does not have the required protocols/);
    expect(getUserFacingErrorMessage(new Error(
      "ProtocolAuthorizationInvalidType: record with type shareEvent not allowed in protocol",
    ))).toMatch(/missing share lifecycle support/);
  });

  it("classifies expired or revoked connect grants as reconnect-required", () => {
    expect(isReconnectRequiredError(new Error(
      "GrantAuthorizationGrantExpired: The message has timestamp after the expiry of the associated permission grant",
    ))).toBe(true);
    expect(isReconnectRequiredError(new Error(
      "SyncEngineLevel: delegate did:jwk:delegate has no active sync grants for did:dht:alice.",
    ))).toBe(true);
    expect(isReconnectRequiredError(new Error(
      "Permission grant with CID bafy123 has been revoked",
    ))).toBe(true);
    expect(isReconnectRequiredError(new Error("temporary network failure"))).toBe(false);
  });
});

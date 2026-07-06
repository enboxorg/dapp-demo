import { Schema } from "effect";

export function getUnknownErrorMessage(error: unknown, fallback = "Unknown error"): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "string" && error.length > 0) {
    return error;
  }

  if (
    typeof error === "object"
    && error !== null
    && "message" in error
    && typeof error.message === "string"
    && error.message.length > 0
  ) {
    return error.message;
  }

  return fallback;
}

function errorText(error: unknown): string {
  if (error instanceof Error) {
    const cause = "cause" in error ? (error as { cause?: unknown }).cause : undefined;
    return [error.name, error.message, cause ? errorText(cause) : ""].filter(Boolean).join(" ");
  }
  if (typeof error === "object" && error !== null) {
    return [
      getUnknownErrorMessage(error, ""),
      "cause" in error ? errorText((error as { cause?: unknown }).cause) : "",
    ].filter(Boolean).join(" ");
  }
  return getUnknownErrorMessage(error, "");
}

export function getUserFacingErrorMessage(error: unknown): string {
  const text = errorText(error);

  if (/Unable to get signer|Key not found/i.test(text)) {
    return "This wallet connection cannot sign DWN writes for the selected identity. Disconnect and reconnect the wallet identity.";
  }

  if (isReconnectRequiredError(error)) {
    return "Your wallet connection has expired or no longer has active grants. Disconnect and reconnect the wallet identity to continue.";
  }

  if (/ProtocolAuthorizationProtocolNotFound|ProtocolsConfigureComposedProtocolNotInstalled|composed protocol .* not installed/i.test(text)) {
    return "The target identity does not have the required protocols installed yet. Ask them to open this app and connect once, then try again.";
  }

  if (/ProtocolAuthorizationInvalidType|record with type shareEvent not allowed/i.test(text) && /shareEvent/i.test(text)) {
    return "The connected identity's Focus Board protocol is missing share lifecycle support. Disconnect and reconnect with the latest wallet approval, then try again.";
  }

  if (/MessageStoreUpdateMessageAndIndexesMessageNotFound|no message found/i.test(text)) {
    return "That record was already removed or is no longer available. Refresh the board and try again.";
  }

  if (/ERR_NAME_NOT_RESOLVED|https:\/\/dweb|Bad Request/i.test(text) && /avatar|profile/i.test(text)) {
    return "The profile avatar URL could not be resolved from the DWN response. Refresh the profile after it finishes syncing.";
  }

  if (/^ParseError:|record .* is not valid|FocusBoardRecordDecodeError/i.test(text)) {
    return "A DWN record did not match the expected Focus Board schema. Refresh and try again after sync completes.";
  }

  return getUnknownErrorMessage(error);
}

export function isReconnectRequiredError(error: unknown): boolean {
  const text = errorText(error);

  return /CachedPermissions: No permissions found|no active sync grants|No active Messages\.Read permission|No active protocol-root Messages\.Read permission|GrantAuthorizationGrantExpired|permission grant .*expired|grant has expired|GrantAuthorizationGrantRevoked|Permission grant .*revoked|has been revoked/i
    .test(text);
}

export class EnboxSdkError extends Schema.TaggedError<EnboxSdkError>()("EnboxSdkError", {
  operation: Schema.String,
  cause: Schema.Unknown,
  message: Schema.String,
}) {}

export class EnboxStorageError extends Schema.TaggedError<EnboxStorageError>()("EnboxStorageError", {
  operation: Schema.String,
  cause: Schema.Unknown,
  message: Schema.String,
}) {}

export class DwnRegistrationError extends Schema.TaggedError<DwnRegistrationError>()("DwnRegistrationError", {
  operation: Schema.String,
  endpoint: Schema.optional(Schema.String),
  cause: Schema.Unknown,
  message: Schema.String,
}) {}

export class ProtocolInstallationError extends Schema.TaggedError<ProtocolInstallationError>()("ProtocolInstallationError", {
  protocol: Schema.String,
  statusCode: Schema.optional(Schema.Number),
  statusDetail: Schema.optional(Schema.String),
  cause: Schema.Unknown,
  message: Schema.String,
}) {}

export class FocusBoardRepositoryError extends Schema.TaggedError<FocusBoardRepositoryError>()("FocusBoardRepositoryError", {
  operation: Schema.String,
  cause: Schema.Unknown,
  message: Schema.String,
}) {}

export class FocusBoardRecordDecodeError extends Schema.TaggedError<FocusBoardRecordDecodeError>()("FocusBoardRecordDecodeError", {
  recordType: Schema.String,
  recordId: Schema.String,
  cause: Schema.Unknown,
  message: Schema.String,
}) {}

export type EnboxSdkOperation =
  | "auth.connect"
  | "authManager.create"
  | "authManager.restoreSession"
  | "authManager.connectVault"
  | "authManager.disconnect"
  | "authManager.connectWallet"
  | "drl.fetchRecord"
  | "drl.readProtocol"
  | "drl.response.json"
  | "drl.response.text"
  | "enbox.disconnect"
  | "providerAuth.errorText"
  | "providerAuth.fetch"
  | "providerAuth.response.json"
  | `protocol.configure:${string}`
  | `protocol.delegateReady:${string}`
  | `protocol.publish:${string}`;

export type EnboxStorageOperation =
  | "clipboard.writeText"
  | "crypto.getRandomValues"
  | `fetch.noStore:${string}`
  | `indexedDB.deleteByNamePart:${string}`
  | `localStorage.get${string}`
  | `localStorage.remove${string}`
  | `localStorage.removePrefix:${string}`
  | `localStorage.set${string}`;

export type FocusBoardOperation = `focusBoard.${string}`;

export type EnboxEffectError =
  | EnboxSdkError
  | EnboxStorageError
  | DwnRegistrationError
  | ProtocolInstallationError
  | FocusBoardRepositoryError
  | FocusBoardRecordDecodeError;

export function sdkError(operation: EnboxSdkOperation) {
  return (cause: unknown) =>
    new EnboxSdkError({
      operation,
      cause,
      message: getUnknownErrorMessage(cause, `${operation} failed`),
    });
}

export function storageError(operation: EnboxStorageOperation) {
  return (cause: unknown) =>
    new EnboxStorageError({
      operation,
      cause,
      message: getUnknownErrorMessage(cause, `${operation} failed`),
    });
}

export function focusBoardRepositoryError(operation: FocusBoardOperation) {
  return (cause: unknown) =>
    new FocusBoardRepositoryError({
      operation,
      cause,
      message: getUnknownErrorMessage(cause, `${operation} failed`),
    });
}

export function focusBoardRecordDecodeError(recordType: string, recordId: string) {
  return (cause: unknown) =>
    new FocusBoardRecordDecodeError({
      recordType,
      recordId,
      cause,
      message: getUnknownErrorMessage(cause, `${recordType} record ${recordId} is not valid`),
    });
}

export function enboxEffectErrorToError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  return new Error(getUnknownErrorMessage(error));
}

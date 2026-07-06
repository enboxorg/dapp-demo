import type { Enbox } from "@enbox/api";
import {
  ProfileProtocol,
  SocialGraphProtocol,
} from "@enbox/protocols";
import { Effect } from "effect";

import { ProtocolInstallationError, sdkError } from "./effect/errors";
import { logInfo, logError } from "./effect/observability";
import { withNetworkPolicy } from "./effect/network-policy";
import { runEnboxPromise } from "./effect/runtime";
import { FocusBoardDefinition, FocusBoardProtocol } from "./focus-board-protocol";

type ConfigureStatus = {
  code: number;
  detail: string;
};

type InstalledProtocol = {
  definition?: unknown;
  send?: (target: string) => Promise<{ status: ConfigureStatus }>;
};

export type ConfigurableProtocol = {
  protocol: string;
  configure: () => Promise<{ status: ConfigureStatus; protocol?: InstalledProtocol }>;
};

const isSuccessfulConfigureStatus = (status: ConfigureStatus) =>
  (status.code >= 200 && status.code < 300) || status.code === 409;

function protocolInstallationFailure(
  protocol: string,
  status: ConfigureStatus,
) {
  return new ProtocolInstallationError({
    protocol,
    statusCode: status.code,
    statusDetail: status.detail,
    cause: status,
    message: `${protocol}: ${status.detail}`,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function installedFocusBoardDefinitionTypes(definition: unknown) {
  if (!isRecord(definition) || !isRecord(definition.types)) {
    return [];
  }
  return Object.keys(definition.types).sort();
}

const REQUIRED_SHARE_EVENT_STATUSES = ["pending", "accepted", "removed", "revoked", "deleted"] as const;

export function installedFocusBoardDefinitionSupportsLifecycle(definition: unknown) {
  if (!isRecord(definition) || !isRecord(definition.types) || !isRecord(definition.structure)) {
    return false;
  }

  if (!isRecord(definition.types.shareEvent) || !isRecord(definition.structure.shareEvent)) {
    return false;
  }

  const shareEventTags = definition.structure.shareEvent.$tags;
  if (!isRecord(shareEventTags) || !isRecord(shareEventTags.status)) {
    return false;
  }

  const statusTag = shareEventTags.status;
  const statusEnum = statusTag.enum;
  if (!Array.isArray(statusEnum)) {
    return false;
  }

  return REQUIRED_SHARE_EVENT_STATUSES.every((status) => (
    statusEnum.includes(status)
  ));
}

function focusBoardLifecycleUnavailableFailure(definition: unknown) {
  const installedTypes = installedFocusBoardDefinitionTypes(definition);
  const statusDetail = installedTypes.length > 0
    ? `Installed types: ${installedTypes.join(", ")}`
    : "No installed type map was returned";

  return new ProtocolInstallationError({
    protocol: FocusBoardDefinition.protocol,
    statusCode: 422,
    statusDetail,
    cause: definition,
    message:
      "The connected identity's Focus Board protocol is missing share lifecycle support. " +
      `${statusDetail}. Disconnect and reconnect with the latest wallet approval, then try again.`,
  });
}

export const configureProtocolEffect = Effect.fn("EnboxProtocols.configure")(function* (
  protocol: ConfigurableProtocol,
  publishTargetDid?: string,
) {
  const { status, protocol: installedProtocol } = yield* withNetworkPolicy(
    `protocol.configure:${protocol.protocol}`,
    Effect.tryPromise({
      try: () => protocol.configure(),
      catch: sdkError(`protocol.configure:${protocol.protocol}`),
    }),
    () => sdkError(`protocol.configure:${protocol.protocol}`)(new Error("Protocol configuration timed out")),
  );

  if (!isSuccessfulConfigureStatus(status)) {
    return yield* Effect.fail(protocolInstallationFailure(protocol.protocol, status));
  }

  yield* logInfo("protocol configured", {
    protocol: protocol.protocol,
    statusCode: status.code,
    statusDetail: status.detail,
  });

  const sendProtocol = installedProtocol?.send;
  if (!publishTargetDid || !sendProtocol) {
    return;
  }

  const { status: publishStatus } = yield* withNetworkPolicy(
    `protocol.publish:${protocol.protocol}`,
    Effect.tryPromise({
      try: () => sendProtocol(publishTargetDid),
      catch: sdkError(`protocol.publish:${protocol.protocol}`),
    }),
    () => sdkError(`protocol.publish:${protocol.protocol}`)(new Error("Protocol publication timed out")),
  );

  if (!isSuccessfulConfigureStatus(publishStatus)) {
    return yield* Effect.fail(protocolInstallationFailure(protocol.protocol, publishStatus));
  }

  yield* logInfo("protocol published", {
    protocol: protocol.protocol,
    statusCode: publishStatus.code,
    statusDetail: publishStatus.detail,
  });
});

export const installProtocolsStrictEffect = Effect.fn("EnboxProtocols.installStrict")(function* (
  enbox: Enbox,
  publishTargetDid?: string,
) {
  const protocols = [
    enbox.using(SocialGraphProtocol),
    enbox.using(ProfileProtocol),
    enbox.using(FocusBoardProtocol),
  ] as ConfigurableProtocol[];

  yield* Effect.forEach(
    protocols,
    (protocol) => configureProtocolEffect(protocol, publishTargetDid),
    { discard: true },
  );
});

export const installProtocolsEffect = Effect.fn("EnboxProtocols.install")((
  enbox: Enbox,
  publishTargetDid?: string,
) =>
  installProtocolsStrictEffect(enbox, publishTargetDid).pipe(
    Effect.as(true),
    Effect.catchAll((error) =>
      logError("protocol installation failed", { error: error instanceof Error ? error.message : String(error) }).pipe(
        Effect.as(false),
      ),
    ),
  ));

export const installDelegateFocusBoardProtocolEffect = Effect.fn("EnboxProtocols.installDelegateFocusBoard")(function* (
  enbox: Enbox,
  delegateDid?: string,
) {
  if (!delegateDid) {
    return yield* Effect.fail(new Error("Delegate DID unavailable for delegated protocol setup"));
  }

  const focus = enbox.using(FocusBoardProtocol) as ConfigurableProtocol;
  const { status, protocol } = yield* withNetworkPolicy(
    `protocol.delegateReady:${FocusBoardDefinition.protocol}`,
    Effect.tryPromise({
      try: () => focus.configure(),
      catch: sdkError(`protocol.delegateReady:${FocusBoardDefinition.protocol}`),
    }),
    () => sdkError(`protocol.delegateReady:${FocusBoardDefinition.protocol}`)(new Error("Protocol readiness check timed out")),
  );

  if (!isSuccessfulConfigureStatus(status)) {
    return yield* Effect.fail(protocolInstallationFailure(FocusBoardDefinition.protocol, status));
  }

  if (!installedFocusBoardDefinitionSupportsLifecycle(protocol?.definition)) {
    return yield* Effect.fail(focusBoardLifecycleUnavailableFailure(protocol?.definition));
  }

  yield* logInfo("delegate protocol ready", {
    protocol: FocusBoardDefinition.protocol,
    delegateDid,
    statusCode: status.code,
    statusDetail: status.detail,
  });
});

export const installDelegateProtocolsEffect = Effect.fn("EnboxProtocols.installDelegate")((
  enbox: Enbox,
  delegateDid?: string,
) =>
  installDelegateFocusBoardProtocolEffect(enbox, delegateDid).pipe(
    Effect.as(true),
    Effect.catchAll((error) =>
      logError("delegate protocol readiness failed", { error: error instanceof Error ? error.message : String(error) }).pipe(
        Effect.as(false),
      ),
    ),
  ));

export const ensureProtocolsReadyEffect = Effect.fn("EnboxProtocols.ensureReady")(function* (
  enbox: Enbox,
  delegateDid?: string,
  connectedDid?: string,
) {
  if (delegateDid) {
    yield* installDelegateFocusBoardProtocolEffect(enbox, delegateDid);
    return true;
  }

  return yield* installProtocolsEffect(enbox, connectedDid);
});

export function installProtocols(enbox: Enbox): Promise<boolean> {
  return runEnboxPromise(installProtocolsEffect(enbox));
}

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

export type ConfigurableProtocol = {
  protocol: string;
  configure: () => Promise<{ status: ConfigureStatus }>;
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

export const configureProtocolEffect = Effect.fn("EnboxProtocols.configure")(function* (protocol: ConfigurableProtocol) {
  const { status } = yield* withNetworkPolicy(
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
});

export const installProtocolsStrictEffect = Effect.fn("EnboxProtocols.installStrict")(function* (enbox: Enbox) {
  const protocols = [
    enbox.using(SocialGraphProtocol),
    enbox.using(ProfileProtocol),
    enbox.using(FocusBoardProtocol),
  ] as ConfigurableProtocol[];

  yield* Effect.forEach(
    protocols,
    configureProtocolEffect,
    { discard: true },
  );
});

export const installProtocolsEffect = Effect.fn("EnboxProtocols.install")((enbox: Enbox) =>
  installProtocolsStrictEffect(enbox).pipe(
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
  void enbox;
  yield* logInfo("delegate protocol uses wallet-approved grants", {
    protocol: FocusBoardDefinition.protocol,
    delegateDid,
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
) {
  if (delegateDid) {
    return yield* installDelegateProtocolsEffect(enbox, delegateDid);
  }

  return yield* installProtocolsEffect(enbox);
});

export function installProtocols(enbox: Enbox): Promise<boolean> {
  return runEnboxPromise(installProtocolsEffect(enbox));
}

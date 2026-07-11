import type { AuthManagerOptions, Permission, ProtocolRequest } from "@enbox/browser";
import { ProfileDefinition, SocialGraphDefinition } from "@enbox/protocols";
import { Context, Effect, Either, Layer, Schema } from "effect";

import { FocusBoardDefinition } from "./focus-board-protocol";

type IdentitySyncProtocols = NonNullable<AuthManagerOptions["identitySyncProtocols"]>;
const READ_ONLY_PERMISSIONS = ["read"] satisfies Permission[];

const EnboxAppConfigSchema = Schema.Struct({
  dappName: Schema.String,
  dwnEndpoints: Schema.Array(Schema.String),
  authDataPath: Schema.String,
  authStoragePrefix: Schema.String,
});

export type EnboxAppConfig = typeof EnboxAppConfigSchema.Type;

const DEFAULT_ENBOX_APP_CONFIG = {
  dappName: "Enbox Focus Boards",
  dwnEndpoints: [
    "https://dev.aws.dwn.enbox.id",
    "https://enbox-dwn.fly.dev",
  ],
  authDataPath: "DATA/ENBOX_FOCUS_BOARDS_DAPP",
  authStoragePrefix: "enbox:focus-boards:",
} satisfies EnboxAppConfig;

export function readEnboxAppConfig(env: Record<string, unknown> = import.meta.env): EnboxAppConfig {
  const rawConfig = {
    ...DEFAULT_ENBOX_APP_CONFIG,
    dappName: stringEnv(env, "VITE_ENBOX_DAPP_NAME") ?? DEFAULT_ENBOX_APP_CONFIG.dappName,
    dwnEndpoints: csvEnv(env, "VITE_ENBOX_DWN_ENDPOINTS") ?? DEFAULT_ENBOX_APP_CONFIG.dwnEndpoints,
  };

  const decoded = Schema.decodeUnknownEither(EnboxAppConfigSchema)(rawConfig);
  if (Either.isRight(decoded)) {
    return decoded.right;
  }

  throw new Error("Invalid Enbox app configuration");
}

export const EnboxConfig = Context.GenericTag<EnboxAppConfig>("@enbox/AppConfig");

export const EnboxConfigLive = Layer.succeed(EnboxConfig, readEnboxAppConfig());

export function readEnboxConfigEffect() {
  return Effect.flatMap(EnboxConfig, Effect.succeed);
}

function stringEnv(env: Record<string, unknown>, key: string) {
  const value = env[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function csvEnv(env: Record<string, unknown>, key: string) {
  const value = stringEnv(env, key);
  if (!value) {
    return undefined;
  }
  const values = value.split(",").map((item) => item.trim()).filter(Boolean);
  return values.length > 0 ? values : undefined;
}

export const ENBOX_APP_CONFIG = readEnboxAppConfig();

export const DAPP_NAME = ENBOX_APP_CONFIG.dappName;

export const DAPP_PROTOCOLS = [
  { definition: SocialGraphDefinition, permissions: READ_ONLY_PERMISSIONS },
  { definition: ProfileDefinition, permissions: READ_ONLY_PERMISSIONS },
  FocusBoardDefinition,
] satisfies ProtocolRequest[];

export const IDENTITY_SYNC_PROTOCOLS: IdentitySyncProtocols = [
  SocialGraphDefinition.protocol,
  ProfileDefinition.protocol,
  FocusBoardDefinition.protocol,
];

export const DWN_ENDPOINTS = [...ENBOX_APP_CONFIG.dwnEndpoints];

export const AUTH_DATA_PATH = ENBOX_APP_CONFIG.authDataPath;
export const AUTH_STORAGE_PREFIX = ENBOX_APP_CONFIG.authStoragePrefix;
export const VAULT_PASSWORD_STORAGE_KEY = `${AUTH_STORAGE_PREFIX}vault-password`;

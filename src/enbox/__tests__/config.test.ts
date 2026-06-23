import { describe, expect, it } from "vitest";
import { normalizeProtocolRequests } from "@enbox/browser";
import { ProfileDefinition, SocialGraphDefinition } from "@enbox/protocols";
import { Effect } from "effect";

import { runEnboxPromise } from "../effect/runtime";
import { DAPP_PROTOCOLS, DWN_ENDPOINTS, EnboxConfig, WALLET_OPTIONS, readEnboxAppConfig, readEnboxConfigEffect } from "../config";
import { FocusBoardDefinition } from "../focus-board-protocol";

describe("dapp protocol permission requests", () => {
  function allPermissionScopes() {
    return normalizeProtocolRequests(DAPP_PROTOCOLS).flatMap((request) => request.permissionScopes);
  }

  it("requests read-only sync access for shared identity protocols", () => {
    expect(DAPP_PROTOCOLS).toEqual([
      {
        definition: SocialGraphDefinition,
        permissions: ["read"],
      },
      {
        definition: ProfileDefinition,
        permissions: ["read"],
      },
      FocusBoardDefinition,
    ]);
  });

  it("normalizes shared identity protocols to Records.Read without record query or subscribe grants", () => {
    const sharedProtocolUris = new Set<string>([
      SocialGraphDefinition.protocol,
      ProfileDefinition.protocol,
    ]);

    const sharedRequests = normalizeProtocolRequests(DAPP_PROTOCOLS).filter((request) => (
      sharedProtocolUris.has(request.protocolDefinition.protocol)
    ));

    expect(sharedRequests).toHaveLength(2);
    for (const request of sharedRequests) {
      expect(request.permissionScopes).toEqual([
        {
          protocol: request.protocolDefinition.protocol,
          interface: "Protocols",
          method: "Query",
        },
        {
          protocol: request.protocolDefinition.protocol,
          interface: "Messages",
          method: "Read",
        },
        {
          protocol: request.protocolDefinition.protocol,
          interface: "Records",
          method: "Read",
        },
      ]);
    }
  });

  it("does not request removed read-like record scopes or delegated protocol configure", () => {
    expect(allPermissionScopes()).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ interface: "Records", method: "Query" }),
      expect.objectContaining({ interface: "Records", method: "Subscribe" }),
      expect.objectContaining({ interface: "Records", method: "Count" }),
      expect.objectContaining({ interface: "Protocols", method: "Configure" }),
    ]));
  });

  it("keeps Focus Board on the latest SDK default record permissions", () => {
    const focusRequest = normalizeProtocolRequests(DAPP_PROTOCOLS).find((request) => (
      request.protocolDefinition.protocol === FocusBoardDefinition.protocol
    ));

    expect(focusRequest?.permissionScopes).toEqual([
      {
        protocol: FocusBoardDefinition.protocol,
        interface: "Protocols",
        method: "Query",
      },
      {
        protocol: FocusBoardDefinition.protocol,
        interface: "Messages",
        method: "Read",
      },
      {
        protocol: FocusBoardDefinition.protocol,
        interface: "Records",
        method: "Read",
      },
      {
        protocol: FocusBoardDefinition.protocol,
        interface: "Records",
        method: "Write",
      },
      {
        protocol: FocusBoardDefinition.protocol,
        interface: "Records",
        method: "Delete",
      },
    ]);
  });

  it("uses explicit wallet icons instead of the SDK favicon fallback", () => {
    expect(WALLET_OPTIONS).toEqual([
      expect.objectContaining({
        name: "Enbox Wallet",
        icon: "https://enbox-wallet.pages.dev/favicon.ico",
      }),
      expect.objectContaining({
        name: "Blue Enbox Wallet",
        icon: "https://blue-enbox-wallet.pages.dev/favicon.ico",
      }),
    ]);
  });

  it("schema-decodes runtime config with env overrides", () => {
    const config = readEnboxAppConfig({
      VITE_ENBOX_DAPP_NAME: "Custom Focus",
      VITE_ENBOX_DWN_ENDPOINTS: "https://one.example, https://two.example",
    });

    expect(config.dappName).toBe("Custom Focus");
    expect(config.dwnEndpoints).toEqual(["https://one.example", "https://two.example"]);
  });

  it("keeps DWN endpoints behind the runtime config boundary", () => {
    expect(DWN_ENDPOINTS).toEqual([
      "https://dev.aws.dwn.enbox.id",
      "https://enbox-dwn.fly.dev",
    ]);
  });

  it("provides runtime config as an injectable Effect service", async () => {
    const config = readEnboxAppConfig({
      VITE_ENBOX_DAPP_NAME: "Injected Focus",
      VITE_ENBOX_DWN_ENDPOINTS: "https://dwn.example",
    });

    await expect(runEnboxPromise(readEnboxConfigEffect().pipe(
      Effect.provideService(EnboxConfig, EnboxConfig.of(config)),
    ))).resolves.toMatchObject({
      dappName: "Injected Focus",
      dwnEndpoints: ["https://dwn.example"],
    });
  });
});

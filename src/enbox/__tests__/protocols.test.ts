import { beforeEach, describe, expect, it, vi } from "vitest";

import { runEnboxPromise } from "../effect/runtime";
import {
  configureProtocolEffect,
  ensureProtocolsReadyEffect,
  installedFocusBoardDefinitionSupportsLifecycle,
  installDelegateFocusBoardProtocolEffect,
  installProtocolsEffect,
  type ConfigurableProtocol,
} from "../protocols";
import { FocusBoardDefinition } from "../focus-board-protocol";

describe("protocol effects", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("configures a protocol through structured Effect logging", async () => {
    const protocol: ConfigurableProtocol = {
      protocol: "https://example/protocol",
      configure: vi.fn().mockResolvedValue({ status: { code: 202, detail: "Accepted" } }),
    };

    await runEnboxPromise(configureProtocolEffect(protocol));

    expect(protocol.configure).toHaveBeenCalledOnce();
    expect(console.info).not.toHaveBeenCalled();
  });

  it("retries transient protocol configuration failures", async () => {
    const protocol: ConfigurableProtocol = {
      protocol: "https://example/protocol",
      configure: vi.fn()
        .mockRejectedValueOnce(new Error("temporary network failure"))
        .mockResolvedValue({ status: { code: 202, detail: "Accepted" } }),
    };

    await runEnboxPromise(configureProtocolEffect(protocol));

    expect(protocol.configure).toHaveBeenCalledTimes(2);
  });

  it("fails strict configuration on rejected status codes", async () => {
    const protocol: ConfigurableProtocol = {
      protocol: "https://example/protocol",
      configure: vi.fn().mockResolvedValue({ status: { code: 500, detail: "Nope" } }),
    };

    await expect(runEnboxPromise(configureProtocolEffect(protocol))).rejects.toMatchObject({
      _tag: "ProtocolInstallationError",
      protocol: "https://example/protocol",
      statusCode: 500,
      statusDetail: "Nope",
    });
  });

  it("returns false from the compatibility installer when a protocol fails", async () => {
    const protocols: ConfigurableProtocol[] = [
      { protocol: "one", configure: vi.fn().mockResolvedValue({ status: { code: 202, detail: "OK" } }) },
      { protocol: "two", configure: vi.fn().mockResolvedValue({ status: { code: 500, detail: "Nope" } }) },
      { protocol: "three", configure: vi.fn().mockResolvedValue({ status: { code: 202, detail: "OK" } }) },
    ];
    const enbox = {
      using: vi.fn(() => protocols.shift()),
    };

    await expect(runEnboxPromise(installProtocolsEffect(enbox as never))).resolves.toBe(false);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("imports and validates wallet-owned focus board protocol after delegated wallet connect", async () => {
    const focusProtocol = {
      protocol: FocusBoardDefinition.protocol,
      configure: vi.fn().mockResolvedValue({
        status: { code: 200, detail: "OK" },
        protocol: { definition: FocusBoardDefinition },
      }),
    };
    const enbox = { using: vi.fn(() => focusProtocol) };

    await expect(runEnboxPromise(
      ensureProtocolsReadyEffect(enbox as never, "did:example:delegate"),
    )).resolves.toBe(true);
    expect(enbox.using).toHaveBeenCalledOnce();
    expect(focusProtocol.configure).toHaveBeenCalledOnce();
  });

  it("fails delegated setup when the installed focus board definition is stale", async () => {
    const staleDefinition = {
      ...FocusBoardDefinition,
      types: {
        board: FocusBoardDefinition.types.board,
      },
      structure: {
        board: FocusBoardDefinition.structure.board,
      },
    };
    const focusProtocol = {
      protocol: FocusBoardDefinition.protocol,
      configure: vi.fn().mockResolvedValue({
        status: { code: 200, detail: "OK" },
        protocol: { definition: staleDefinition },
      }),
    };
    const enbox = { using: vi.fn(() => focusProtocol) };

    await expect(runEnboxPromise(
      ensureProtocolsReadyEffect(enbox as never, "did:example:delegate"),
    )).rejects.toMatchObject({
      _tag: "ProtocolInstallationError",
      protocol: FocusBoardDefinition.protocol,
      statusCode: 422,
      message: expect.stringContaining("missing share lifecycle support"),
    });
  });

  it("detects focus board lifecycle support from the installed definition", () => {
    expect(installedFocusBoardDefinitionSupportsLifecycle(FocusBoardDefinition)).toBe(true);
    expect(installedFocusBoardDefinitionSupportsLifecycle({
      ...FocusBoardDefinition,
      types: { board: FocusBoardDefinition.types.board },
    })).toBe(false);
    expect(installedFocusBoardDefinitionSupportsLifecycle({
      ...FocusBoardDefinition,
      structure: {
        ...FocusBoardDefinition.structure,
        shareEvent: {
          ...FocusBoardDefinition.structure.shareEvent,
          $tags: {
            ...FocusBoardDefinition.structure.shareEvent.$tags,
            status: { type: "string", enum: ["pending", "accepted"] },
          },
        },
      },
    })).toBe(false);
  });

  it("fails delegated setup when delegate DID is unavailable", async () => {
    const enbox = { using: vi.fn() };

    await expect(runEnboxPromise(installDelegateFocusBoardProtocolEffect(enbox as never))).rejects.toMatchObject({
      message: "Delegate DID unavailable for delegated protocol setup",
    });
  });
});

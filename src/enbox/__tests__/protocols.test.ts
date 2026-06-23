import { beforeEach, describe, expect, it, vi } from "vitest";

import { runEnboxPromise } from "../effect/runtime";
import {
  configureProtocolEffect,
  ensureProtocolsReadyEffect,
  installDelegateFocusBoardProtocolEffect,
  installProtocolsEffect,
  type ConfigurableProtocol,
} from "../protocols";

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

  it("does not configure protocols after delegated wallet connect", async () => {
    const enbox = { using: vi.fn() };

    await expect(runEnboxPromise(
      ensureProtocolsReadyEffect(enbox as never, "did:example:delegate"),
    )).resolves.toBe(true);
    expect(enbox.using).not.toHaveBeenCalled();
  });

  it("fails delegated setup when delegate DID is unavailable", async () => {
    const enbox = { using: vi.fn() };

    await expect(runEnboxPromise(installDelegateFocusBoardProtocolEffect(enbox as never))).rejects.toMatchObject({
      message: "Delegate DID unavailable for delegated protocol setup",
    });
  });
});

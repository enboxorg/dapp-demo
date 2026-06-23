import { Effect } from "effect";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { runEnboxPromise } from "@/enbox/effect/runtime";
import {
  BrowserEnvironmentLive,
  browserLocalStorageGetEffect,
  browserLocalStorageSetEffect,
  copyToClipboardEffect,
  fetchNoStoreEffect,
  getOrCreateLocalStorageValueEffect,
  localStorageGetEffect,
  localStorageSetEffect,
  randomHexEffect,
} from "../browser-effects";

describe("browser effects", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("reads and writes localStorage through effects", async () => {
    await runEnboxPromise(localStorageSetEffect("key", "value"));
    await expect(runEnboxPromise(localStorageGetEffect("key"))).resolves.toBe("value");
  });

  it("provides browser APIs through a service layer", async () => {
    await runEnboxPromise(browserLocalStorageSetEffect("service-key", "service-value").pipe(
      Effect.provide(BrowserEnvironmentLive),
    ));

    await expect(runEnboxPromise(browserLocalStorageGetEffect("service-key").pipe(
      Effect.provide(BrowserEnvironmentLive),
    ))).resolves.toBe("service-value");
  });

  it("creates a localStorage value only when missing", async () => {
    const createValue = vi.fn(() => Effect.succeed("created"));

    await expect(
      runEnboxPromise(getOrCreateLocalStorageValueEffect("missing", createValue)),
    ).resolves.toBe("created");
    expect(createValue).toHaveBeenCalledTimes(1);

    await expect(
      runEnboxPromise(getOrCreateLocalStorageValueEffect("missing", createValue)),
    ).resolves.toBe("created");
    expect(createValue).toHaveBeenCalledTimes(1);
  });

  it("returns hex strings from crypto random bytes", async () => {
    const value = await runEnboxPromise(randomHexEffect(4));
    expect(value).toMatch(/^[a-f0-9]{8}$/);
  });

  it("returns false when clipboard writes fail", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });

    await expect(runEnboxPromise(copyToClipboardEffect("secret"))).resolves.toBe(false);
  });

  it("fetches no-store resources with cache-busting headers", async () => {
    const response = new Response("ok", { status: 200 });
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);

    await expect(runEnboxPromise(fetchNoStoreEffect("/sw.js"))).resolves.toBe(response);
    expect(fetchMock).toHaveBeenCalledWith("/sw.js", {
      cache: "no-store",
      headers: {
        cache: "no-store",
        "cache-control": "no-cache",
      },
    });
  });
});

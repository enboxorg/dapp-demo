import { Context, Effect, Layer } from "effect";

import { storageError } from "@/enbox/effect/errors";

export function localStorageGetEffect(key: string) {
  return Effect.try({
    try: () => globalThis.localStorage?.getItem(key) ?? null,
    catch: storageError(`localStorage.get:${key}`),
  }).pipe(Effect.catchAll(() => Effect.succeed(null)));
}

export function localStorageSetEffect(key: string, value: string) {
  return Effect.try({
    try: () => {
      globalThis.localStorage?.setItem(key, value);
    },
    catch: storageError(`localStorage.set:${key}`),
  }).pipe(Effect.catchAll(() => Effect.void));
}

export function localStorageRemoveEffect(key: string) {
  return Effect.try({
    try: () => {
      globalThis.localStorage?.removeItem(key);
    },
    catch: storageError(`localStorage.remove:${key}`),
  }).pipe(Effect.catchAll(() => Effect.void));
}

export function localStorageRemoveByPrefixEffect(prefix: string) {
  return Effect.try({
    try: () => {
      const keysToRemove: string[] = [];
      const storage = globalThis.localStorage;
      if (!storage) {
        return;
      }

      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (key?.startsWith(prefix)) {
          keysToRemove.push(key);
        }
      }

      for (const key of keysToRemove) {
        storage.removeItem(key);
      }
    },
    catch: storageError(`localStorage.removePrefix:${prefix}`),
  }).pipe(Effect.catchAll(() => Effect.void));
}

export function indexedDbDeleteByNamePartEffect(namePart: string) {
  return Effect.tryPromise({
    try: async () => {
      const indexedDb = globalThis.indexedDB;
      if (!indexedDb || typeof indexedDb.databases !== "function") {
        return;
      }

      const databases = await indexedDb.databases();
      const matchingNames = databases
        .map((database) => database.name)
        .filter((name): name is string => !!name && name.includes(namePart));

      await Promise.all(matchingNames.map((name) => new Promise<void>((resolve) => {
        const request = indexedDb.deleteDatabase(name);
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        request.onblocked = () => resolve();
      })));
    },
    catch: storageError(`indexedDB.deleteByNamePart:${namePart}`),
  }).pipe(Effect.catchAll(() => Effect.void));
}

export function randomHexEffect(byteLength: number) {
  return Effect.try({
    try: () => {
      const bytes = new Uint8Array(byteLength);
      globalThis.crypto.getRandomValues(bytes);
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    },
    catch: storageError("crypto.getRandomValues"),
  });
}

export function getOrCreateLocalStorageValueEffect(
  key: string,
  createValue: () => Effect.Effect<string, unknown, never>,
) {
  return Effect.gen(function* () {
    const stored = yield* localStorageGetEffect(key);
    if (stored) {
      return stored;
    }

    const value = yield* createValue();
    yield* localStorageSetEffect(key, value);
    return value;
  });
}

export function copyToClipboardEffect(text: string) {
  return Effect.tryPromise({
    try: async () => {
      await globalThis.navigator.clipboard.writeText(text);
      return true;
    },
    catch: storageError("clipboard.writeText"),
  }).pipe(Effect.catchAll(() => Effect.succeed(false)));
}

export function fetchNoStoreEffect(url: string) {
  return Effect.tryPromise({
    try: () =>
      fetch(url, {
        cache: "no-store",
        headers: {
          cache: "no-store",
          "cache-control": "no-cache",
        },
      }),
    catch: storageError(`fetch.noStore:${url}`),
  });
}

export interface BrowserEnvironment {
  readonly localStorageGet: typeof localStorageGetEffect;
  readonly localStorageSet: typeof localStorageSetEffect;
  readonly localStorageRemove: typeof localStorageRemoveEffect;
  readonly localStorageRemoveByPrefix: typeof localStorageRemoveByPrefixEffect;
  readonly indexedDbDeleteByNamePart: typeof indexedDbDeleteByNamePartEffect;
  readonly randomHex: typeof randomHexEffect;
  readonly copyToClipboard: typeof copyToClipboardEffect;
  readonly fetchNoStore: typeof fetchNoStoreEffect;
}

export const BrowserEnvironment = Context.GenericTag<BrowserEnvironment>("@enbox/BrowserEnvironment");

export const BrowserEnvironmentLive = Layer.succeed(BrowserEnvironment, {
  localStorageGet: localStorageGetEffect,
  localStorageSet: localStorageSetEffect,
  localStorageRemove: localStorageRemoveEffect,
  localStorageRemoveByPrefix: localStorageRemoveByPrefixEffect,
  indexedDbDeleteByNamePart: indexedDbDeleteByNamePartEffect,
  randomHex: randomHexEffect,
  copyToClipboard: copyToClipboardEffect,
  fetchNoStore: fetchNoStoreEffect,
});

export function browserLocalStorageGetEffect(key: string) {
  return Effect.flatMap(BrowserEnvironment, (browser) => browser.localStorageGet(key));
}

export function browserLocalStorageSetEffect(key: string, value: string) {
  return Effect.flatMap(BrowserEnvironment, (browser) => browser.localStorageSet(key, value));
}

export function browserCopyToClipboardEffect(text: string) {
  return Effect.flatMap(BrowserEnvironment, (browser) => browser.copyToClipboard(text));
}

import { Effect } from "effect";

export interface KeyedMutex<Key> {
  readonly size: Effect.Effect<number>;
  readonly withLock: (key: Key) => <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
}

export function makeKeyedMutexUnsafe<Key>(): KeyedMutex<Key> {
  const locks = new Map<Key, { readonly semaphore: Effect.Semaphore; users: number }>();

  const withLock =
    (key: Key) =>
    <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      Effect.suspend(() => {
        const current = locks.get(key);
        const entry = current ?? { semaphore: Effect.runSync(Effect.makeSemaphore(1)), users: 0 };
        if (!current) {
          locks.set(key, entry);
        }
        entry.users += 1;
        return entry.semaphore.withPermits(1)(effect).pipe(
          Effect.ensuring(Effect.sync(() => {
            entry.users -= 1;
            if (entry.users === 0) {
              locks.delete(key);
            }
          })),
        );
      });

  return {
    size: Effect.sync(() => locks.size),
    withLock,
  };
}

export function makeKeyedMutex<Key>() {
  return Effect.sync(() => makeKeyedMutexUnsafe<Key>());
}

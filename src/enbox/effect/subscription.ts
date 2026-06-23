import { Effect, Fiber, Stream } from "effect";

import { runEnboxPromise } from "./runtime";

export type SubscriptionCleanup = () => void;

export function startEffectSubscription<E>(
  effect: Effect.Effect<SubscriptionCleanup | undefined, E, never>,
  onError: (error: unknown) => void,
): SubscriptionCleanup {
  let closed = false;
  let cleanup: SubscriptionCleanup | undefined;

  void runEnboxPromise(effect).then((nextCleanup) => {
    if (closed) {
      nextCleanup?.();
      return;
    }
    cleanup = nextCleanup;
  }).catch(onError);

  return () => {
    if (closed) {
      return;
    }
    closed = true;
    cleanup?.();
    cleanup = undefined;
  };
}

export function startEffectStream<A, E>(
  stream: Stream.Stream<A, E, never>,
  onValue: (value: A) => void,
  onError: (error: unknown) => void,
): SubscriptionCleanup {
  let closed = false;
  const fiber = Effect.runFork(
    Stream.runForEach(stream, (value) => Effect.sync(() => {
      if (!closed) {
        onValue(value);
      }
    })),
  );

  void Effect.runPromise(Fiber.join(fiber)).catch((error) => {
    if (!closed) {
      onError(error);
    }
  });

  return () => {
    if (closed) {
      return;
    }
    closed = true;
    void Effect.runPromise(Fiber.interrupt(fiber));
  };
}

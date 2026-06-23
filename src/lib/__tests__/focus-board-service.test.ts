import { Chunk, Deferred, Effect, Fiber, Stream } from "effect";
import { describe, expect, it, vi } from "vitest";

import { runEnboxPromise } from "@/enbox/effect/runtime";
import { FocusBoardRepository } from "../focus-board-repository";
import {
  FocusBoardService,
  FocusBoardServiceOps,
  focusBoardServiceLayer,
  makeFocusBoardService,
} from "../focus-board-service";

const status = (code = 200, detail = "OK") => ({ status: { code, detail } });

function record<T>(data: T, overrides: Record<string, unknown> = {}) {
  return {
    id: "record-1",
    contextId: "context-1",
    timestamp: "2026-06-21T00:00:00.000Z",
    data: {
      json: vi.fn().mockResolvedValue(data),
    },
    send: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function repositoryWithFocus(focus: unknown) {
  const enbox = {
    using: vi.fn()
      .mockReturnValueOnce(focus)
      .mockReturnValueOnce({})
      .mockReturnValueOnce({}),
  };

  return new FocusBoardRepository(enbox as never);
}

describe("FocusBoardService", () => {
  it("provides repository operations through a Layer", async () => {
    const boardRecord = record({
      name: "Launch",
      createdAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [boardRecord] }),
      },
    };
    const enbox = {
      using: vi.fn()
        .mockReturnValueOnce(focus)
        .mockReturnValueOnce({})
        .mockReturnValueOnce({}),
    };

    const boards = await runEnboxPromise(
      FocusBoardServiceOps.listBoards().pipe(
        Effect.provide(focusBoardServiceLayer(enbox as never)),
      ),
    );

    expect(boards).toEqual([
      expect.objectContaining({ name: "Launch", id: "record-1" }),
    ]);
  });

  it("publishes domain events for service mutations", async () => {
    const boardRecord = record({
      name: "Launch",
      createdAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        create: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: boardRecord }),
      },
    };
    const service = makeFocusBoardService(repositoryWithFocus(focus));

    const result = await runEnboxPromise(Effect.gen(function* () {
      const eventsFiber = yield* service.events().pipe(
        Stream.take(1),
        Stream.runCollect,
        Effect.fork,
      );
      const board = yield* service.createBoard({ name: "Launch" });
      const events = yield* Fiber.join(eventsFiber);
      return { board, events: Chunk.toArray(events) };
    }));

    expect(result.board).toMatchObject({ id: "record-1", name: "Launch" });
    expect(result.events).toEqual([
      {
        type: "boardCreated",
        boardId: "record-1",
        boardContextId: "context-1",
      },
    ]);
  });

  it("can provide a custom FocusBoardService implementation", async () => {
    const service = FocusBoardService.of({
      ...makeFocusBoardService(repositoryWithFocus({ records: {} })),
      listBoards: () => Effect.succeed([
        {
          id: "custom-board",
          contextId: "custom-board",
          timestamp: "2026-06-21T00:00:00.000Z",
          name: "Custom",
          createdAt: "2026-06-21T00:00:00.000Z",
        },
      ]),
    });

    const boards = await runEnboxPromise(FocusBoardServiceOps.listBoards().pipe(
      Effect.provideService(FocusBoardService, service),
    ));

    expect(boards[0]?.id).toBe("custom-board");
  });

  it("serializes same-board mutations", async () => {
    let active = 0;
    let maxActive = 0;
    let firstStarted!: Deferred.Deferred<void>;
    let releaseFirst!: Deferred.Deferred<void>;
    const repository = {
      createTaskEffect: vi.fn((boardContextId: string, input: { title: string }) =>
        Effect.gen(function* () {
          active += 1;
          maxActive = Math.max(maxActive, active);
          if (input.title === "First") {
            yield* Deferred.succeed(firstStarted, undefined);
            yield* Deferred.await(releaseFirst);
          }
          active -= 1;
          return {
            id: `${input.title}-task`,
            contextId: boardContextId,
            timestamp: "2026-06-21T00:00:00.000Z",
            title: input.title,
            completed: false,
            createdAt: "2026-06-21T00:00:00.000Z",
            updatedAt: "2026-06-21T00:00:00.000Z",
          };
        })),
    };
    const service = makeFocusBoardService(repository as unknown as FocusBoardRepository);

    const result = await runEnboxPromise(Effect.gen(function* () {
      firstStarted = yield* Deferred.make<void>();
      releaseFirst = yield* Deferred.make<void>();
      const first = yield* service.createTask("board-context", { title: "First" }).pipe(Effect.fork);
      yield* Deferred.await(firstStarted);
      const second = yield* service.createTask("board-context", { title: "Second" }).pipe(Effect.fork);
      yield* Effect.sleep("10 millis");
      const maxWhileFirstHeld = maxActive;
      yield* Deferred.succeed(releaseFirst, undefined);
      yield* Fiber.join(first);
      yield* Fiber.join(second);
      return { maxActive, maxWhileFirstHeld };
    }));

    expect(result.maxWhileFirstHeld).toBe(1);
    expect(result.maxActive).toBe(1);
  });
});

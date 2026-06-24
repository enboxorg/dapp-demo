import { describe, expect, it, vi } from "vitest";

import { runEnboxPromise } from "@/enbox/effect/runtime";
import {
  FocusBoardRepository,
  type FocusBoard,
  type FocusBoardRepositoryOptions,
  type FocusShare,
  type FocusShareRequest,
} from "../focus-board-repository";

const status = (code = 200, detail = "OK") => ({ status: { code, detail } });

function record<T>(data: T, overrides: Record<string, unknown> = {}) {
  return {
    id: "record-1",
    contextId: "context-1",
    timestamp: "2026-06-21T00:00:00.000Z",
    recipient: undefined,
    data: {
      json: vi.fn().mockResolvedValue(data),
      blob: vi.fn().mockResolvedValue(new Blob(["avatar"], { type: "image/png" })),
    },
    send: vi.fn().mockResolvedValue(undefined),
    update: vi.fn(),
    delete: vi.fn(),
    ...overrides,
  };
}

function repositoryWithProtocols(
  focus: unknown,
  profile = {},
  social = {},
  options?: FocusBoardRepositoryOptions,
) {
  const enbox = {
    using: vi.fn()
      .mockReturnValueOnce(focus)
      .mockReturnValueOnce(profile)
      .mockReturnValueOnce(social),
  };

  return new FocusBoardRepository(enbox as never, options);
}

describe("FocusBoardRepository effects", () => {
  const board: FocusBoard = {
    id: "board-record",
    contextId: "board-context",
    timestamp: "2026-06-21T00:00:00.000Z",
    name: "Launch",
    description: "Ship it",
    createdAt: "2026-06-21T00:00:00.000Z",
  };

  it("lists boards with normalized record metadata", async () => {
    const boardRecord = record({
      name: "Launch",
      createdAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [boardRecord] }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    await expect(runEnboxPromise(repository.listBoardsEffect())).resolves.toEqual([
      {
        name: "Launch",
        createdAt: "2026-06-21T00:00:00.000Z",
        id: "record-1",
        contextId: "context-1",
        timestamp: "2026-06-21T00:00:00.000Z",
      },
    ]);
    expect(focus.records.query).toHaveBeenCalledWith("board", {
      filter: { tags: { boardType: "focus" } },
    });
  });

  it("fails invalid board records with a typed decode error", async () => {
    const boardRecord = record({
      createdAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [boardRecord] }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    await expect(runEnboxPromise(repository.listBoardsEffect())).rejects.toMatchObject({
      _tag: "FocusBoardRecordDecodeError",
      recordType: "board",
      recordId: "record-1",
    });
  });

  it("creates boards, sends the record, and returns normalized data", async () => {
    const boardRecord = record({
      name: "Launch",
      description: "Ship it",
      createdAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        create: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: boardRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    const board = await runEnboxPromise(repository.createBoardEffect({
      name: "Launch",
      description: "Ship it",
      icon: "ListChecks",
      color: "bg-sky-500",
    }));

    expect(focus.records.create).toHaveBeenCalledWith("board", {
      data: expect.objectContaining({
        name: "Launch",
        description: "Ship it",
        icon: "ListChecks",
        color: "bg-sky-500",
      }),
      tags: { boardType: "focus" },
    });
    expect(boardRecord.send).toHaveBeenCalledOnce();
    expect(board).toMatchObject({ id: "record-1", name: "Launch" });
  });

  it("returns existing shares without creating duplicates", async () => {
    const shareRecord = record({
      did: "did:example:alice",
      access: "read",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      recipient: "did:example:alice",
    });
    const requestRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "record-1",
      shareContextId: "context-1",
      name: board.name,
      description: board.description,
      status: "pending",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      recipient: "did:example:alice",
    });
    const focus = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [shareRecord] }),
        create: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: requestRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:owner",
    });

    const share = await runEnboxPromise(repository.shareBoardEffect(
      board,
      "did:example:alice",
      "Alice",
    ));

    expect(focus.records.create).toHaveBeenCalledWith("shareEvent", expect.objectContaining({
      recipient: "did:example:alice",
    }));
    expect(requestRecord.send).toHaveBeenCalledWith("did:example:alice");
    expect((share as FocusShare).did).toBe("did:example:alice");
  });

  it("creates a recipient share request when sharing a board", async () => {
    const shareRecord = record({
      did: "did:example:alice",
      alias: "Alice",
      access: "read",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      recipient: "did:example:alice",
    });
    const requestRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "record-1",
      shareContextId: "context-1",
      name: board.name,
      description: board.description,
      status: "pending",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "request-record",
      recipient: "did:example:alice",
    });
    const focus = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [] }),
        create: vi.fn()
          .mockResolvedValueOnce({ ...status(202, "Accepted"), record: shareRecord })
          .mockResolvedValueOnce({ ...status(202, "Accepted"), record: requestRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:owner",
    });

    const share = await runEnboxPromise(repository.shareBoardEffect(
      board,
      "did:example:alice",
      "Alice",
    ));

    expect(focus.records.create).toHaveBeenNthCalledWith(1, "board/share", {
      data: expect.objectContaining({
        did: "did:example:alice",
        alias: "Alice",
        access: "read",
      }),
      parentContextId: board.contextId,
      recipient: "did:example:alice",
      tags: { did: "did:example:alice" },
    });
    expect(focus.records.create).toHaveBeenNthCalledWith(2, "shareEvent", {
      data: expect.objectContaining({
        ownerDid: "did:example:owner",
        recipientDid: "did:example:alice",
        boardId: board.id,
        boardContextId: board.contextId,
        shareId: "record-1",
        shareContextId: "context-1",
        name: board.name,
        description: board.description,
        status: "pending",
      }),
      recipient: "did:example:alice",
      tags: {
        ownerDid: "did:example:owner",
        recipientDid: "did:example:alice",
        boardId: board.id,
        shareId: "record-1",
        status: "pending",
      },
    });
    expect(shareRecord.send).toHaveBeenCalledWith();
    expect(requestRecord.send).toHaveBeenCalledWith("did:example:alice");
    expect(share).toMatchObject({ did: "did:example:alice" });
  });

  it("retries transient share request delivery failures without duplicating records", async () => {
    const shareRecord = record({
      did: "did:example:alice",
      alias: "Alice",
      access: "read",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      recipient: "did:example:alice",
    });
    const requestRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "record-1",
      shareContextId: "context-1",
      name: board.name,
      description: board.description,
      status: "pending",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "request-record",
      recipient: "did:example:alice",
      send: vi.fn()
        .mockRejectedValueOnce(new Error("temporary send failure"))
        .mockResolvedValue(undefined),
    });
    const focus = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [] }),
        create: vi.fn()
          .mockResolvedValueOnce({ ...status(202, "Accepted"), record: shareRecord })
          .mockResolvedValueOnce({ ...status(202, "Accepted"), record: requestRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:owner",
    });

    await runEnboxPromise(repository.shareBoardEffect(
      board,
      "did:example:alice",
      "Alice",
    ));

    expect(focus.records.create).toHaveBeenCalledTimes(2);
    expect(requestRecord.send).toHaveBeenCalledTimes(2);
    expect(requestRecord.send).toHaveBeenCalledWith("did:example:alice");
  });

  it("lists pending share requests for the connected DID", async () => {
    const requestRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      description: board.description,
      status: "pending",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      recipient: "did:example:alice",
    });
    const staleOutboundRecord = record({
      ownerDid: "did:example:alice",
      recipientDid: "did:example:bob",
      boardId: "stale-board",
      boardContextId: "stale-board",
      shareId: "stale-share",
      shareContextId: "stale-board/stale-share",
      name: "Stale outbound",
      status: "pending",
      createdAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [requestRecord, staleOutboundRecord] }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:alice",
    });

    const requests = await runEnboxPromise(repository.listShareRequestsEffect());

    expect(focus.records.query).toHaveBeenCalledWith("shareEvent");
    expect(requests).toEqual([
      expect.objectContaining({
        ownerDid: "did:example:owner",
        boardId: board.id,
        recipientDid: "did:example:alice",
      }),
    ]);
  });

  it("does not show a pending share request after a later lifecycle event", async () => {
    const pendingRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "pending",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "pending-request",
      timestamp: "2026-06-21T00:00:00.000Z",
    });
    const deletedRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "deleted",
      createdAt: "2026-06-21T00:03:00.000Z",
    }, {
      id: "deleted-event",
      timestamp: "2026-06-21T00:03:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [pendingRecord, deletedRecord] }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:alice",
    });

    await expect(runEnboxPromise(repository.listShareRequestsEffect())).resolves.toEqual([]);
  });

  it("imports shared boards without receipt metadata", async () => {
    const importedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      name: board.name,
      description: board.description,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
      lastViewedAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [] })
          .mockResolvedValueOnce({ records: [] })
          .mockResolvedValueOnce({ records: [] }),
        create: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: importedRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    const imported = await runEnboxPromise(repository.importSharedBoardEffect("did:example:owner", board.id, {
      boardContextId: board.contextId,
      name: board.name,
      description: board.description,
    }));

    expect(focus.records.create).toHaveBeenCalledWith("importedBoard", {
      data: expect.objectContaining({
        ownerDid: "did:example:owner",
        boardId: board.id,
        boardContextId: board.contextId,
        name: board.name,
        description: board.description,
        status: "active",
      }),
      tags: { ownerDid: "did:example:owner", boardId: board.id },
    });
    expect(importedRecord.send).toHaveBeenCalledOnce();
    expect(imported).toMatchObject({ ownerDid: "did:example:owner", boardId: board.id });
  });

  it("reactivates an inactive imported board when a new share request is accepted", async () => {
    const inactiveImportedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-old",
      shareContextId: "board-context/share-old",
      name: board.name,
      description: board.description,
      status: "revoked",
      importedAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "inactive-import",
      timestamp: "2026-06-21T00:01:00.000Z",
    });
    const updatedImportedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-new",
      shareContextId: "board-context/share-new",
      name: board.name,
      description: board.description,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
      lastViewedAt: "2026-06-21T00:02:00.000Z",
    }, {
      id: "inactive-import",
      timestamp: "2026-06-21T00:02:00.000Z",
    });
    inactiveImportedRecord.update = vi.fn().mockResolvedValue({
      ...status(202, "Accepted"),
      record: updatedImportedRecord,
    });
    const acceptedEventRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-new",
      shareContextId: "board-context/share-new",
      name: board.name,
      description: board.description,
      status: "accepted",
      createdAt: "2026-06-21T00:02:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [] })
          .mockResolvedValueOnce({ records: [] })
          .mockResolvedValueOnce({ records: [inactiveImportedRecord] }),
        read: vi.fn().mockResolvedValue({ record: inactiveImportedRecord }),
        create: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: acceptedEventRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:alice",
    });

    const imported = await runEnboxPromise(repository.importSharedBoardEffect("did:example:owner", board.id, {
      boardContextId: board.contextId,
      name: board.name,
      description: board.description,
      shareId: "share-new",
      shareContextId: "board-context/share-new",
    }));

    expect(focus.records.read).toHaveBeenCalledWith("importedBoard", {
      filter: { recordId: "inactive-import" },
    });
    expect(inactiveImportedRecord.update).toHaveBeenCalledWith({
      data: expect.objectContaining({
        shareId: "share-new",
        shareContextId: "board-context/share-new",
        status: "active",
      }),
      tags: { ownerDid: "did:example:owner", boardId: board.id },
    });
    expect(updatedImportedRecord.send).toHaveBeenCalledOnce();
    expect(acceptedEventRecord.send).toHaveBeenCalledWith("did:example:owner");
    expect(imported).toMatchObject({
      id: "inactive-import",
      shareId: "share-new",
      status: "active",
    });
  });

  it("notifies the owner when a share request is accepted", async () => {
    const importedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      description: board.description,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
      lastViewedAt: "2026-06-21T00:00:00.000Z",
    });
    const acceptedEventRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      description: board.description,
      status: "accepted",
      createdAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [] })
          .mockResolvedValueOnce({ records: [] })
          .mockResolvedValueOnce({ records: [] }),
        create: vi.fn()
          .mockResolvedValueOnce({ ...status(202, "Accepted"), record: importedRecord })
          .mockResolvedValueOnce({ ...status(202, "Accepted"), record: acceptedEventRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:alice",
    });
    const request: FocusShareRequest = {
      id: "request-record",
      contextId: "request-context",
      timestamp: "2026-06-21T00:00:00.000Z",
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      description: board.description,
      status: "pending",
      createdAt: "2026-06-21T00:00:00.000Z",
    };

    await runEnboxPromise(repository.acceptShareRequestEffect(request));

    expect(focus.records.create).toHaveBeenNthCalledWith(1, "importedBoard", {
      data: expect.objectContaining({
        ownerDid: "did:example:owner",
        boardId: board.id,
        shareId: "share-record",
        shareContextId: "board-context/share-record",
        status: "active",
      }),
      tags: { ownerDid: "did:example:owner", boardId: board.id },
    });
    expect(focus.records.create).toHaveBeenNthCalledWith(2, "shareEvent", {
      data: expect.objectContaining({
        ownerDid: "did:example:owner",
        recipientDid: "did:example:alice",
        boardId: board.id,
        boardContextId: board.contextId,
        shareId: "share-record",
        shareContextId: "board-context/share-record",
        name: board.name,
        description: board.description,
        status: "accepted",
        createdAt: expect.any(String),
      }),
      recipient: "did:example:owner",
      tags: {
        ownerDid: "did:example:owner",
        recipientDid: "did:example:alice",
        boardId: board.id,
        shareId: "share-record",
        status: "accepted",
      },
    });
    expect(acceptedEventRecord.send).toHaveBeenCalledWith("did:example:owner");
  });

  it("fails share request acceptance when the owner receipt cannot be delivered", async () => {
    const importedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      description: board.description,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
      lastViewedAt: "2026-06-21T00:00:00.000Z",
    });
    const acceptedEventRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      description: board.description,
      status: "accepted",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      send: vi.fn().mockRejectedValue(new Error("owner DWN unavailable")),
    });
    const focus = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [] })
          .mockResolvedValueOnce({ records: [] })
          .mockResolvedValueOnce({ records: [] }),
        create: vi.fn()
          .mockResolvedValueOnce({ ...status(202, "Accepted"), record: importedRecord })
          .mockResolvedValueOnce({ ...status(202, "Accepted"), record: acceptedEventRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:alice",
    });
    const request: FocusShareRequest = {
      id: "request-record",
      contextId: "request-context",
      timestamp: "2026-06-21T00:00:00.000Z",
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      description: board.description,
      status: "pending",
      createdAt: "2026-06-21T00:00:00.000Z",
    };

    await expect(runEnboxPromise(repository.acceptShareRequestEffect(request))).rejects.toMatchObject({
      _tag: "FocusBoardRepositoryError",
      operation: "focusBoard.sendRecordToRecipient",
      message: "owner DWN unavailable",
    });
    expect(acceptedEventRecord.send).toHaveBeenCalledWith("did:example:owner");
  });

  it("lists the latest receipt status for each share", async () => {
    const acceptedReceipt = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "accepted",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "accepted-receipt",
      timestamp: "2026-06-21T00:00:00.000Z",
    });
    const removedReceipt = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "removed",
      createdAt: "2026-06-21T00:02:00.000Z",
    }, {
      id: "removed-receipt",
      timestamp: "2026-06-21T00:02:00.000Z",
    });
    const pendingReceipt = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "pending",
      createdAt: "2026-06-21T00:03:00.000Z",
    }, {
      id: "pending-receipt",
      timestamp: "2026-06-21T00:03:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [acceptedReceipt, removedReceipt, pendingReceipt] }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    const receipts = await runEnboxPromise(repository.listShareReceiptsEffect([
      {
        id: "share-record",
        contextId: "board-context/share-record",
        timestamp: "2026-06-21T00:00:00.000Z",
        did: "did:example:alice",
        access: "read",
        createdAt: "2026-06-21T00:00:00.000Z",
      },
    ]));

    expect(focus.records.query).toHaveBeenCalledWith("shareEvent", {
      filter: { tags: { shareId: "share-record" } },
    });
    expect(receipts).toEqual([
      expect.objectContaining({
        id: "removed-receipt",
        shareId: "share-record",
        status: "removed",
      }),
    ]);
  });

  it("keeps accepted receipt status above a later duplicate pending event", async () => {
    const acceptedReceipt = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "accepted",
      createdAt: "2026-06-21T00:01:00.000Z",
    }, {
      id: "accepted-receipt",
      timestamp: "2026-06-21T00:01:00.000Z",
    });
    const pendingReceipt = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "pending",
      createdAt: "2026-06-21T00:02:00.000Z",
    }, {
      id: "pending-receipt",
      timestamp: "2026-06-21T00:02:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [acceptedReceipt, pendingReceipt] }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    const receipts = await runEnboxPromise(repository.listShareReceiptsEffect([
      {
        id: "share-record",
        contextId: "board-context/share-record",
        timestamp: "2026-06-21T00:00:00.000Z",
        did: "did:example:alice",
        access: "read",
        createdAt: "2026-06-21T00:00:00.000Z",
      },
    ]));

    expect(receipts).toEqual([
      expect.objectContaining({
        id: "accepted-receipt",
        shareId: "share-record",
        status: "accepted",
      }),
    ]);
  });

  it("overlays revoked lifecycle events onto imported boards", async () => {
    const importedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "imported-record",
    });
    const revokedEventRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "revoked",
      createdAt: "2026-06-21T00:03:00.000Z",
    }, {
      id: "revoked-event",
      timestamp: "2026-06-21T00:03:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [importedRecord] })
          .mockResolvedValueOnce({ records: [revokedEventRecord] }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    const boards = await runEnboxPromise(repository.listImportedBoardsEffect());

    expect(focus.records.query).toHaveBeenNthCalledWith(1, "importedBoard");
    expect(focus.records.query).toHaveBeenNthCalledWith(2, "shareEvent");
    expect(boards).toEqual([
      expect.objectContaining({
        id: "imported-record",
        status: "revoked",
      }),
    ]);
  });

  it("deduplicates imported board markers and keeps the terminal lifecycle state", async () => {
    const activeImport = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "active-import",
      timestamp: "2026-06-21T00:01:00.000Z",
    });
    const staleImport = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "stale-import",
      timestamp: "2026-06-21T00:00:00.000Z",
    });
    const deletedEvent = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "deleted",
      createdAt: "2026-06-21T00:03:00.000Z",
    }, {
      id: "deleted-event",
      timestamp: "2026-06-21T00:03:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [staleImport, activeImport] })
          .mockResolvedValueOnce({ records: [deletedEvent] }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    const boards = await runEnboxPromise(repository.listImportedBoardsEffect());

    expect(boards).toEqual([
      expect.objectContaining({
        id: "active-import",
        status: "deleted",
      }),
    ]);
  });

  it("notifies the recipient before revoking a share", async () => {
    const shareRecord = record({
      did: "did:example:alice",
      alias: "Alice",
      access: "read",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "share-record",
      contextId: "board-context/share-record",
      recipient: "did:example:alice",
      delete: vi.fn().mockResolvedValue({
        ...status(202, "Accepted"),
        record: record({
          did: "did:example:alice",
          alias: "Alice",
          access: "read",
          createdAt: "2026-06-21T00:00:00.000Z",
        }),
      }),
    });
    const revokedEventRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      description: board.description,
      status: "revoked",
      createdAt: "2026-06-21T00:01:00.000Z",
    });
    const focus = {
      records: {
        read: vi.fn().mockResolvedValue({ record: shareRecord }),
        create: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: revokedEventRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:owner",
    });

    await runEnboxPromise(repository.deleteShareEffect(board, "share-record"));

    expect(focus.records.create).toHaveBeenCalledWith("shareEvent", {
      data: expect.objectContaining({
        ownerDid: "did:example:owner",
        recipientDid: "did:example:alice",
        boardId: board.id,
        shareId: "share-record",
        status: "revoked",
      }),
      recipient: "did:example:alice",
      tags: {
        ownerDid: "did:example:owner",
        recipientDid: "did:example:alice",
        boardId: board.id,
        shareId: "share-record",
        status: "revoked",
      },
    });
    expect(revokedEventRecord.send).toHaveBeenCalledWith("did:example:alice");
    expect(shareRecord.delete).toHaveBeenCalledOnce();
  });

  it("treats existing revoke lifecycle events as idempotent", async () => {
    const shareRecord = record({
      did: "did:example:alice",
      alias: "Alice",
      access: "read",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "share-record",
      contextId: "board-context/share-record",
      recipient: "did:example:alice",
      delete: vi.fn().mockResolvedValue({
        ...status(202, "Accepted"),
        record: record({
          did: "did:example:alice",
          alias: "Alice",
          access: "read",
          createdAt: "2026-06-21T00:00:00.000Z",
        }),
      }),
    });
    const focus = {
      records: {
        read: vi.fn().mockResolvedValue({ record: shareRecord }),
        create: vi.fn().mockResolvedValue({ ...status(409, "Conflict") }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:owner",
    });

    await expect(runEnboxPromise(repository.deleteShareEffect(board, "share-record"))).resolves.toBeUndefined();

    expect(focus.records.create).toHaveBeenCalledOnce();
    expect(shareRecord.delete).toHaveBeenCalledOnce();
  });

  it("treats conflict responses while syncing share revocation as idempotent", async () => {
    const deletedShareRecord = record({
      did: "did:example:alice",
      alias: "Alice",
      access: "read",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      send: vi.fn().mockResolvedValue({ ...status(409, "Conflict") }),
    });
    const shareRecord = record({
      did: "did:example:alice",
      alias: "Alice",
      access: "read",
      createdAt: "2026-06-21T00:00:00.000Z",
    }, {
      id: "share-record",
      contextId: "board-context/share-record",
      recipient: "did:example:alice",
      delete: vi.fn().mockResolvedValue({
        ...status(202, "Accepted"),
        record: deletedShareRecord,
      }),
    });
    const revokedEventRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      description: board.description,
      status: "revoked",
      createdAt: "2026-06-21T00:01:00.000Z",
    }, {
      send: vi.fn().mockResolvedValue({ ...status(409, "Conflict") }),
    });
    const focus = {
      records: {
        read: vi.fn().mockResolvedValue({ record: shareRecord }),
        create: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: revokedEventRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:owner",
    });

    await expect(runEnboxPromise(repository.deleteShareEffect(board, "share-record"))).resolves.toBeUndefined();

    expect(revokedEventRecord.send).toHaveBeenCalledWith("did:example:alice");
    expect(deletedShareRecord.send).toHaveBeenCalledOnce();
    expect(shareRecord.delete).toHaveBeenCalledOnce();
  });

  it("removes imported board markers locally without sending a remote delete", async () => {
    const deletedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      name: board.name,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
    });
    const importedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      name: board.name,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
    }, {
      delete: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: deletedRecord }),
    });
    const focus = {
      records: {
        read: vi.fn().mockResolvedValue({ record: importedRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    await runEnboxPromise(repository.deleteImportedBoardEffect("imported-record"));

    expect(focus.records.read).toHaveBeenCalledWith("importedBoard", {
      filter: { recordId: "imported-record" },
    });
    expect(importedRecord.delete).toHaveBeenCalledOnce();
    expect(deletedRecord.send).not.toHaveBeenCalled();
  });

  it("notifies the owner when an imported board is removed", async () => {
    const deletedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
    });
    const importedRecord = record({
      ownerDid: "did:example:owner",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "active",
      importedAt: "2026-06-21T00:00:00.000Z",
    }, {
      delete: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: deletedRecord }),
    });
    const removedEventRecord = record({
      ownerDid: "did:example:owner",
      recipientDid: "did:example:alice",
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: "share-record",
      shareContextId: "board-context/share-record",
      name: board.name,
      status: "removed",
      createdAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        read: vi.fn().mockResolvedValue({ record: importedRecord }),
        create: vi.fn().mockResolvedValue({ ...status(202, "Accepted"), record: removedEventRecord }),
      },
    };
    const repository = repositoryWithProtocols(focus, {}, {}, {
      connectedDid: "did:example:alice",
    });

    await runEnboxPromise(repository.deleteImportedBoardEffect("imported-record"));

    expect(importedRecord.delete).toHaveBeenCalledOnce();
    expect(deletedRecord.send).not.toHaveBeenCalled();
    expect(focus.records.create).toHaveBeenCalledWith("shareEvent", {
      data: expect.objectContaining({
        ownerDid: "did:example:owner",
        recipientDid: "did:example:alice",
        boardId: board.id,
        boardContextId: board.contextId,
        shareId: "share-record",
        shareContextId: "board-context/share-record",
        name: board.name,
        status: "removed",
        createdAt: expect.any(String),
      }),
      recipient: "did:example:owner",
      tags: {
        ownerDid: "did:example:owner",
        recipientDid: "did:example:alice",
        boardId: board.id,
        shareId: "share-record",
        status: "removed",
      },
    });
    expect(removedEventRecord.send).toHaveBeenCalledWith("did:example:owner");
  });

  it("fails effects with repository tagged errors on SDK failures", async () => {
    const focus = {
      records: {
        query: vi.fn().mockRejectedValue(new Error("DWN unavailable")),
      },
    };
    const repository = repositoryWithProtocols(focus);

    await expect(runEnboxPromise(repository.listBoardsEffect())).rejects.toMatchObject({
      _tag: "FocusBoardRepositoryError",
      operation: "focusBoard.listBoards",
      message: "DWN unavailable",
    });
  });

  it("keeps Promise bridges for React callers", async () => {
    const boardRecord = record({
      name: "Launch",
      createdAt: "2026-06-21T00:00:00.000Z",
    });
    const focus = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [boardRecord] }),
      },
    };
    const repository = repositoryWithProtocols(focus);

    const boards: FocusBoard[] = await repository.listBoards();
    expect(boards[0]?.name).toBe("Launch");
  });

  it("does not mutate typed protocol internals for delegated wallet sessions", () => {
    const focus = {};
    const profile = {};
    const social = {};

    repositoryWithProtocols(focus, profile, social, {
      connectedDid: "did:example:owner",
      isDelegateSession: true,
    });

    expect(profile).not.toHaveProperty("_configured");
    expect(social).not.toHaveProperty("_configured");
    expect(focus).not.toHaveProperty("_configured");
  });

  it("queries delegated shared identity protocols from the connected DID", async () => {
    const profileRecord = record({
      displayName: "Alice",
      bio: "Builder",
    });
    const friendRecord = record({
      did: "did:example:bob",
      alias: "Bob",
    });
    const groupRecord = record({
      name: "Team",
      description: "Launch group",
    });
    const profile = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [profileRecord] }),
      },
    };
    const social = {
      records: {
        query: vi.fn()
          .mockResolvedValueOnce({ records: [friendRecord] })
          .mockResolvedValueOnce({ records: [groupRecord] }),
      },
    };
    const repository = repositoryWithProtocols({}, profile, social, {
      connectedDid: "did:example:owner",
      isDelegateSession: true,
    });

    await expect(runEnboxPromise(repository.readProfileEffect())).resolves.toMatchObject({
      displayName: "Alice",
      id: "record-1",
      contextId: "context-1",
    });
    await expect(runEnboxPromise(repository.listFriendsEffect())).resolves.toEqual([
      expect.objectContaining({ did: "did:example:bob", alias: "Bob" }),
    ]);
    await expect(runEnboxPromise(repository.listGroupsEffect())).resolves.toEqual([
      expect.objectContaining({ name: "Team", contextId: "context-1" }),
    ]);

    expect(profile.records.query).toHaveBeenCalledWith("profile", { from: "did:example:owner" });
    expect(social.records.query).toHaveBeenNthCalledWith(1, "friend", { from: "did:example:owner" });
    expect(social.records.query).toHaveBeenNthCalledWith(2, "group", { from: "did:example:owner" });
  });

  it("reads delegated profile avatars from the connected DID and profile context", async () => {
    const avatarRecord = record(undefined);
    const profile = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [avatarRecord] }),
      },
    };
    const repository = repositoryWithProtocols({}, profile, {}, {
      connectedDid: "did:example:owner",
      isDelegateSession: true,
    });

    const avatar = await runEnboxPromise(repository.readProfileAvatarEffect("profile-context"));

    expect(profile.records.query).toHaveBeenCalledWith("profile/avatar", {
      from: "did:example:owner",
      filter: { contextId: "profile-context" },
    });
    expect(avatar).toMatchObject({
      id: "record-1",
      contextId: "context-1",
      timestamp: "2026-06-21T00:00:00.000Z",
    });
    await expect(avatar?.blob.text()).resolves.toBe("avatar");
  });

  it("keeps shared identity protocol reads local for non-delegated sessions", async () => {
    const profile = {
      records: {
        query: vi.fn().mockResolvedValue({ records: [] }),
      },
    };
    const repository = repositoryWithProtocols({}, profile, {}, {
      connectedDid: "did:example:owner",
      isDelegateSession: false,
    });

    await expect(runEnboxPromise(repository.readProfileEffect())).resolves.toBeUndefined();

    expect(profile.records.query).toHaveBeenCalledWith("profile", undefined);
  });
});

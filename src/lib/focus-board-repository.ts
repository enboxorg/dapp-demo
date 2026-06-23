import type { Enbox } from "@enbox/api";
import { Effect, Schema } from "effect";
import {
  ProfileProtocol,
  SocialGraphProtocol,
  type FriendData,
  type GroupData,
  type ProfileData,
} from "@enbox/protocols";

import {
  FocusBoardDataSchema,
  FocusBoardProtocol,
  FocusShareDataSchema,
  FocusShareReceiptDataSchema,
  FocusShareRequestDataSchema,
  FocusTaskDataSchema,
  ImportedBoardDataSchema,
  type FocusBoardData,
  type FocusShareData,
  type FocusShareReceiptData,
  type FocusShareReceiptStatus,
  type FocusShareRequestData,
  type FocusTaskData,
  type ImportedBoardData,
} from "@/enbox/focus-board-protocol";
import {
  FocusBoardRecordDecodeError,
  FocusBoardRepositoryError,
  type FocusBoardOperation,
  focusBoardRecordDecodeError,
  focusBoardRepositoryError,
} from "@/enbox/effect/errors";
import { DidSchema } from "@/enbox/effect/ids";
import { withNetworkPolicy } from "@/enbox/effect/network-policy";
import { annotateOperation, logWarning } from "@/enbox/effect/observability";
import { runEnboxPromise } from "@/enbox/effect/runtime";

export type FocusBoard = FocusBoardData & {
  id: string;
  contextId: string;
  timestamp: string;
};

export type FocusTask = FocusTaskData & {
  id: string;
  contextId: string;
  timestamp: string;
};

export type FocusShare = FocusShareData & {
  id: string;
  contextId: string;
  recipient?: string;
  timestamp: string;
};

export type FocusShareReceipt = FocusShareReceiptData & {
  id: string;
  contextId: string;
  timestamp: string;
};

export type FocusShareRequest = FocusShareRequestData & {
  id: string;
  contextId: string;
  recipient?: string;
  timestamp: string;
};

export type ImportedFocusBoard = ImportedBoardData & {
  id: string;
  contextId: string;
  timestamp: string;
};

export type SocialFriend = FriendData & {
  id: string;
  timestamp: string;
};

export type SocialGroup = GroupData & {
  id: string;
  contextId: string;
  timestamp: string;
};

export type FocusBoardProfile = ProfileData & {
  id: string;
  contextId: string;
  timestamp: string;
};

export type FocusBoardProfileAvatar = {
  id: string;
  contextId: string;
  timestamp: string;
  blob: Blob;
};

export type FocusBoardRepositoryOptions = {
  connectedDid?: string;
  isDelegateSession?: boolean;
};

const BOARD_TAGS = { boardType: "focus" } as const;
const SHARE_ROLE = "board/share";
const PENDING_SHARE_REQUEST_TAG = "pending";

const isSuccess = (code: number) => code >= 200 && code < 300;

const now = () => new Date().toISOString();

type JsonRecord = {
  id: string;
  contextId?: string;
  recipient?: string;
  timestamp: string;
  data: {
    json: () => Promise<unknown>;
  };
};

type LiveQuery = {
  on: (event: "change", onChange: () => void) => () => void;
  close: () => Promise<unknown> | unknown;
};

function isKnownFocusBoardError(cause: unknown): cause is FocusBoardRepositoryError | FocusBoardRecordDecodeError {
  return cause instanceof FocusBoardRepositoryError || cause instanceof FocusBoardRecordDecodeError;
}

function repositoryError(operation: string) {
  return (cause: unknown) => {
    if (isKnownFocusBoardError(cause)) {
      return cause;
    }
    return focusBoardRepositoryError(focusBoardOperation(operation))(cause);
  };
}

function focusBoardOperation(operation: string): FocusBoardOperation {
  return `focusBoard.${operation}` as FocusBoardOperation;
}

function repositoryEffect<A>(operation: string, run: () => Promise<A>) {
  return annotateOperation(
    focusBoardOperation(operation),
    Effect.tryPromise({
      try: run,
      catch: repositoryError(operation),
    }),
  );
}

function repositoryNetworkEffect<A>(operation: string, run: () => Promise<A>) {
  return withNetworkPolicy(
    focusBoardOperation(operation),
    repositoryEffect(operation, run),
    () => repositoryError(operation)(new Error(`${operation} timed out`)),
  );
}

function requireDidEffect(operation: string, value: string) {
  return Schema.decodeUnknown(DidSchema)(value).pipe(
    Effect.mapError(repositoryError(operation)),
  );
}

function ensureSuccessfulStatusEffect(operation: string, status: { code: number; detail: string }) {
  return isSuccess(status.code)
    ? Effect.void
    : Effect.fail(repositoryError(operation)(new Error(status.detail)));
}

function requireRecordEffect<A>(operation: string, record: A | undefined, message: string) {
  return record
    ? Effect.succeed(record)
    : Effect.fail(repositoryError(operation)(new Error(message)));
}

function contextIdFor(record: { id: string; contextId?: string }) {
  return record.contextId ?? record.id;
}

function decodeRecordData<A, I>(
  recordType: string,
  record: JsonRecord,
  schema: Schema.Schema<A, I, never>,
) {
  return Effect.tryPromise({
    try: () => record.data.json(),
    catch: focusBoardRepositoryError(focusBoardOperation(`${recordType}.readJson`)),
  }).pipe(
    Effect.flatMap((data) => Schema.decodeUnknown(schema)(data).pipe(
      Effect.mapError(focusBoardRecordDecodeError(recordType, record.id)),
    )),
  );
}

function boardFromRecordEffect(record: JsonRecord) {
  return decodeRecordData("board", record, FocusBoardDataSchema).pipe(
    Effect.map((data) => ({
      ...data,
      id: record.id,
      contextId: contextIdFor(record),
      timestamp: record.timestamp,
    })),
  );
}

function taskFromRecordEffect(record: JsonRecord) {
  return decodeRecordData("task", record, FocusTaskDataSchema).pipe(
    Effect.map((data) => ({
      ...data,
      id: record.id,
      contextId: contextIdFor(record),
      timestamp: record.timestamp,
    })),
  );
}

function shareFromRecordEffect(record: JsonRecord) {
  return decodeRecordData("share", record, FocusShareDataSchema).pipe(
    Effect.map((data) => ({
      ...data,
      id: record.id,
      contextId: contextIdFor(record),
      recipient: record.recipient,
      timestamp: record.timestamp,
    })),
  );
}

function shareReceiptFromRecordEffect(record: JsonRecord) {
  return decodeRecordData("shareReceipt", record, FocusShareReceiptDataSchema).pipe(
    Effect.map((data) => ({
      ...data,
      id: record.id,
      contextId: contextIdFor(record),
      timestamp: record.timestamp,
    })),
  );
}

function shareRequestFromRecordEffect(record: JsonRecord) {
  return decodeRecordData("shareRequest", record, FocusShareRequestDataSchema).pipe(
    Effect.map((data) => ({
      ...data,
      id: record.id,
      contextId: contextIdFor(record),
      recipient: record.recipient,
      timestamp: record.timestamp,
    })),
  );
}

function importedBoardFromRecordEffect(record: JsonRecord) {
  return decodeRecordData("importedBoard", record, ImportedBoardDataSchema).pipe(
    Effect.map((data) => ({
      ...data,
      id: record.id,
      contextId: contextIdFor(record),
      timestamp: record.timestamp,
    })),
  );
}

function liveQueryCleanup(liveQuery: LiveQuery, onChange: () => void) {
  const unsubscribe = liveQuery.on("change", onChange);
  let closed = false;

  return () => {
    if (closed) {
      return;
    }
    closed = true;
    unsubscribe();
    void liveQuery.close();
  };
}

function liveQuerySubscriptionEffect(
  operation: string,
  subscribe: () => Promise<{ liveQuery?: LiveQuery }>,
  onChange: () => void,
) {
  return repositoryEffect(operation, async () => {
    const { liveQuery } = await subscribe();
    return liveQuery ? liveQueryCleanup(liveQuery, onChange) : () => {};
  });
}

function dedupeShareRequests(requests: FocusShareRequest[]) {
  const byBoard = new Map<string, FocusShareRequest>();

  for (const request of requests) {
    const key = `${request.ownerDid}:${request.boardId}`;
    const current = byBoard.get(key);
    if (!current || request.timestamp > current.timestamp) {
      byBoard.set(key, request);
    }
  }

  return Array.from(byBoard.values());
}

function latestShareReceipts(receipts: FocusShareReceipt[]) {
  const byShare = new Map<string, FocusShareReceipt>();

  for (const receipt of receipts) {
    const current = byShare.get(receipt.shareId);
    if (!current || receipt.timestamp > current.timestamp) {
      byShare.set(receipt.shareId, receipt);
    }
  }

  return Array.from(byShare.values());
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  if (
    typeof error === "object"
    && error !== null
    && "message" in error
    && typeof error.message === "string"
  ) {
    return error.message;
  }

  return "Unknown error";
}

function isTargetProtocolUnavailable(error: unknown) {
  const message = getErrorMessage(error).toLowerCase();
  return message.includes("protocolauthorizationprotocolnotfound")
    || message.includes("protocolsconfigurecomposedprotocolnotinstalled")
    || message.includes("unable to find protocol definition")
    || message.includes("protocol definition")
    || message.includes("protocol not found");
}

function targetProtocolUnavailableError(targetDid: string) {
  return new Error(
    `${targetDid} cannot receive Focus Board share requests yet. Ask them to connect to this app once so its DWN installs the Focus Board protocol.`,
  );
}

function missingShareReceiptMetadataError() {
  return new Error(
    "This share request is missing status tracking data. Ask the owner to send a new share request.",
  );
}

type SendableRecord = {
  send: (target?: string) => Promise<unknown>;
};

async function ensureSuccessfulSend(
  send: () => Promise<unknown>,
  targetDid?: string,
) {
  try {
    const result = await send();
    const status = (result as { status?: { code: number; detail: string } } | undefined)?.status;
    if (status && !isSuccess(status.code)) {
      if (targetDid && isTargetProtocolUnavailable(status.detail)) {
        throw targetProtocolUnavailableError(targetDid);
      }
      throw new Error(status.detail);
    }
  } catch (error) {
    if (targetDid && isTargetProtocolUnavailable(error)) {
      throw targetProtocolUnavailableError(targetDid);
    }
    throw error;
  }
}

async function sendRecordToConnectedDwn(record: SendableRecord) {
  await ensureSuccessfulSend(() => record.send());
}

async function sendRecordToRecipient(record: SendableRecord, targetDid: string) {
  await ensureSuccessfulSend(() => record.send(targetDid), targetDid);
}

function sendRecordToConnectedDwnEffect(record: SendableRecord) {
  return repositoryNetworkEffect("sendRecordToConnectedDwn", () => sendRecordToConnectedDwn(record));
}

function sendRecordToRecipientEffect(record: SendableRecord, targetDid: string) {
  return repositoryNetworkEffect("sendRecordToRecipient", () => sendRecordToRecipient(record, targetDid));
}

export class FocusBoardRepository {
  private readonly focus;
  private readonly profile;
  private readonly social;
  private readonly connectedDid?: string;
  private readonly delegateSourceDid?: string;

  constructor(enbox: Enbox, options: FocusBoardRepositoryOptions = {}) {
    this.focus = enbox.using(FocusBoardProtocol);
    this.profile = enbox.using(ProfileProtocol);
    this.social = enbox.using(SocialGraphProtocol);
    this.connectedDid = options.connectedDid;
    this.delegateSourceDid = options.isDelegateSession ? options.connectedDid : undefined;
  }

  listBoardsEffect() {
    return repositoryEffect("listBoards", () => this.focus.records.query("board", {
      filter: { tags: BOARD_TAGS },
    })).pipe(
      Effect.flatMap(({ records }) => Effect.forEach(records, boardFromRecordEffect)),
    );
  }

  listBoards(): Promise<FocusBoard[]> {
    return runEnboxPromise(this.listBoardsEffect());
  }

  createBoardEffect(input: { name: string; description?: string; icon?: string; color?: string }) {
    return repositoryEffect("createBoard", async () => {
      const createdAt = now();
      const { status, record } = await this.focus.records.create("board", {
        data: {
          name: input.name,
          description: input.description,
          icon: input.icon,
          color: input.color,
          createdAt,
        },
        tags: BOARD_TAGS,
      });

      if (!isSuccess(status.code) || !record) {
        throw new Error(status.detail);
      }

      await record.send();
      return record;
    }).pipe(Effect.flatMap(boardFromRecordEffect));
  }

  createBoard(input: { name: string; description?: string; icon?: string; color?: string }): Promise<FocusBoard> {
    return runEnboxPromise(this.createBoardEffect(input));
  }

  deleteBoardEffect(board: FocusBoard) {
    return Effect.gen(this, function* () {
      const [tasks, shares] = yield* Effect.all([
        this.listTasksEffect(board.contextId),
        this.listSharesEffect(board.contextId),
      ]);

      for (const task of tasks) {
        yield* this.deleteTaskEffect(task.id);
      }
      for (const share of shares) {
        yield* this.deleteShareEffect(share.id);
      }

      const record = yield* this.readBoardRecordEffect(board.id);
      if (!record) {
        return;
      }

      const { status, record: deletedRecord } = yield* repositoryEffect("deleteBoard.delete", () => record.delete());
      yield* ensureSuccessfulStatusEffect("deleteBoard", status);
      yield* sendRecordToConnectedDwnEffect(deletedRecord);
    });
  }

  deleteBoard(board: FocusBoard): Promise<void> {
    return runEnboxPromise(this.deleteBoardEffect(board));
  }

  listTasksEffect(boardContextId: string) {
    return repositoryEffect("listTasks", () => this.focus.records.query("board/task", {
      filter: { contextId: boardContextId },
    })).pipe(
      Effect.flatMap(({ records }) => Effect.forEach(records, taskFromRecordEffect)),
    );
  }

  listTasks(boardContextId: string): Promise<FocusTask[]> {
    return runEnboxPromise(this.listTasksEffect(boardContextId));
  }

  listRemoteTasksEffect(ownerDid: string, boardContextId: string) {
    return Effect.gen(this, function* () {
      const remoteDid = yield* requireDidEffect("listRemoteTasks.ownerDid", ownerDid);
      const records = yield* repositoryNetworkEffect("listRemoteTasks", async () => {
      const response = await this.focus.records.query("board/task", {
        from: remoteDid,
        filter: { contextId: boardContextId },
        protocolRole: SHARE_ROLE,
      });
      if (!isSuccess(response.status.code)) {
        throw new Error(response.status.detail);
      }
      return response.records;
      });
      return yield* Effect.forEach(records, taskFromRecordEffect);
    });
  }

  listRemoteTasks(ownerDid: string, boardContextId: string): Promise<FocusTask[]> {
    return runEnboxPromise(this.listRemoteTasksEffect(ownerDid, boardContextId));
  }

  createTaskEffect(boardContextId: string, input: {
    title: string;
    note?: string;
    parentTaskId?: string;
  }) {
    return repositoryEffect("createTask", async () => {
      const timestamp = now();
      const data: FocusTaskData = {
        title: input.title,
        note: input.note,
        completed: false,
        parentTaskId: input.parentTaskId,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const { status, record } = await this.focus.records.create("board/task", {
        data,
        parentContextId: boardContextId,
        tags: input.parentTaskId ? { parentTaskId: input.parentTaskId } : undefined,
      });

      if (!isSuccess(status.code) || !record) {
        throw new Error(status.detail);
      }

      await record.send();
      return record;
    }).pipe(Effect.flatMap(taskFromRecordEffect));
  }

  createTask(boardContextId: string, input: {
    title: string;
    note?: string;
    parentTaskId?: string;
  }): Promise<FocusTask> {
    return runEnboxPromise(this.createTaskEffect(boardContextId, input));
  }

  updateTaskEffect(task: FocusTask, updates: Partial<Pick<FocusTaskData, "title" | "note" | "completed" | "parentTaskId">>) {
    return Effect.gen(this, function* () {
      const record = yield* requireRecordEffect(
        "updateTask",
        yield* this.readTaskRecordEffect(task.id),
        "Task not found",
      );

      const data: FocusTaskData = {
        title: updates.title ?? task.title,
        note: updates.note ?? task.note,
        completed: updates.completed ?? task.completed,
        parentTaskId: updates.parentTaskId ?? task.parentTaskId,
        sortOrder: task.sortOrder,
        createdAt: task.createdAt,
        updatedAt: now(),
      };

      const { status, record: updatedRecord } = yield* repositoryEffect("updateTask.update", () => record.update({
        data,
        tags: data.parentTaskId ? { parentTaskId: data.parentTaskId } : {},
      }));
      yield* ensureSuccessfulStatusEffect("updateTask", status);

      yield* sendRecordToConnectedDwnEffect(updatedRecord);
      return yield* taskFromRecordEffect(updatedRecord);
    });
  }

  updateTask(task: FocusTask, updates: Partial<Pick<FocusTaskData, "title" | "note" | "completed" | "parentTaskId">>): Promise<FocusTask> {
    return runEnboxPromise(this.updateTaskEffect(task, updates));
  }

  deleteTaskEffect(taskId: string) {
    return Effect.gen(this, function* () {
      const record = yield* requireRecordEffect(
        "deleteTask",
        yield* this.readTaskRecordEffect(taskId),
        "Task not found",
      );

      const { status } = yield* repositoryEffect("deleteTask.delete", () => record.delete());
      yield* ensureSuccessfulStatusEffect("deleteTask", status);
    });
  }

  deleteTask(taskId: string): Promise<void> {
    return runEnboxPromise(this.deleteTaskEffect(taskId));
  }

  deleteTaskCascadeEffect(boardContextId: string, taskId: string) {
    return Effect.gen(this, function* () {
      const tasks = yield* this.listTasksEffect(boardContextId);
      const childTasks = tasks.filter((task) => task.parentTaskId === taskId);

      for (const task of childTasks) {
        yield* this.deleteTaskEffect(task.id);
      }
      yield* this.deleteTaskEffect(taskId);
    });
  }

  deleteTaskCascade(boardContextId: string, taskId: string): Promise<void> {
    return runEnboxPromise(this.deleteTaskCascadeEffect(boardContextId, taskId));
  }

  listSharesEffect(boardContextId: string) {
    return repositoryEffect("listShares", () => this.focus.records.query("board/share", {
      filter: { contextId: boardContextId },
    })).pipe(
      Effect.flatMap(({ records }) => Effect.forEach(records, shareFromRecordEffect)),
    );
  }

  listShares(boardContextId: string): Promise<FocusShare[]> {
    return runEnboxPromise(this.listSharesEffect(boardContextId));
  }

  listShareReceiptsEffect(shares: FocusShare[]) {
    const shareIds = new Set(shares.map((share) => share.id));

    return repositoryEffect("listShareReceipts", async () => {
      if (shares.length === 0) {
        return [];
      }

      const receiptGroups = await Promise.all(shares.map(async (share) => {
        const { records } = await this.focus.records.query("board/share/receipt", {
          filter: { tags: { shareId: share.id } },
        });
        return records;
      }));

      return receiptGroups.flat();
    }).pipe(
      Effect.flatMap((records) => Effect.forEach(records, shareReceiptFromRecordEffect)),
      Effect.map((receipts) => receipts.filter((receipt) => shareIds.has(receipt.shareId))),
      Effect.map(latestShareReceipts),
    );
  }

  listShareReceipts(shares: FocusShare[]): Promise<FocusShareReceipt[]> {
    return runEnboxPromise(this.listShareReceiptsEffect(shares));
  }

  shareBoardEffect(board: FocusBoard, did: string, alias?: string) {
    return Effect.gen(this, function* () {
      const targetDid = yield* requireDidEffect("shareBoard.targetDid", did.trim());
      const existing = yield* this.listSharesEffect(board.contextId);
      let share = existing.find((item) => item.did === targetDid);

      if (!share) {
        share = yield* this.createShareEffect(board, targetDid, alias);
      }
      yield* this.ensureShareRequestEffect(board, share, targetDid);
      return share;
    });
  }

  shareBoard(board: FocusBoard, did: string, alias?: string): Promise<FocusShare> {
    return runEnboxPromise(this.shareBoardEffect(board, did, alias));
  }

  deleteShareEffect(shareId: string) {
    return Effect.gen(this, function* () {
      const record = yield* this.readShareRecordEffect(shareId);
      if (!record) {
        return;
      }

      const { status, record: deletedRecord } = yield* repositoryEffect("deleteShare.delete", () => record.delete());
      yield* ensureSuccessfulStatusEffect("deleteShare", status);
      yield* sendRecordToConnectedDwnEffect(deletedRecord);
    });
  }

  deleteShare(shareId: string): Promise<void> {
    return runEnboxPromise(this.deleteShareEffect(shareId));
  }

  listImportedBoardsEffect() {
    return repositoryEffect("listImportedBoards", () => this.focus.records.query("importedBoard")).pipe(
      Effect.flatMap(({ records }) => Effect.forEach(records, importedBoardFromRecordEffect)),
    );
  }

  listImportedBoards(): Promise<ImportedFocusBoard[]> {
    return runEnboxPromise(this.listImportedBoardsEffect());
  }

  importSharedBoardEffect(ownerDid: string, boardId: string, fallback?: {
    boardContextId: string;
    name: string;
    description?: string;
    shareId?: string;
    shareContextId?: string;
  }) {
    return Effect.gen(this, function* () {
      const remoteOwnerDid = yield* requireDidEffect("importSharedBoard.ownerDid", ownerDid);
      let boardName = fallback?.name ?? "Shared board";
      let description = fallback?.description;
      let boardContextId = fallback?.boardContextId ?? boardId;

      const remoteBoard = yield* this.readRemoteBoardEffect(remoteOwnerDid, boardId);
      if (remoteBoard) {
        boardName = remoteBoard.name;
        description = remoteBoard.description;
        boardContextId = remoteBoard.contextId;
      }

      const existing = yield* this.findImportedBoardEffect(remoteOwnerDid, boardId);
      const receiptTarget = fallback?.shareId && fallback.shareContextId
        ? { shareId: fallback.shareId, shareContextId: fallback.shareContextId }
        : undefined;
      const data: ImportedBoardData = {
        ownerDid: remoteOwnerDid,
        boardId,
        boardContextId,
        shareId: fallback?.shareId,
        shareContextId: fallback?.shareContextId,
        name: boardName,
        description,
        importedAt: existing?.importedAt ?? now(),
        lastViewedAt: now(),
      };

      if (existing) {
        const record = yield* requireRecordEffect(
          "importSharedBoard",
          yield* this.readImportedBoardRecordEffect(existing.id),
          "Imported board record not found",
        );
        const { status, record: updatedRecord } = yield* repositoryEffect("importSharedBoard.updateImportedBoard", () => record.update({
          data,
          tags: { ownerDid, boardId },
        }));
        yield* ensureSuccessfulStatusEffect("importSharedBoard", status);
        yield* sendRecordToConnectedDwnEffect(updatedRecord);
        const imported = yield* importedBoardFromRecordEffect(updatedRecord);
        if (receiptTarget) {
          yield* this.notifyShareReceiptEffect({
            status: "accepted",
            ownerDid: remoteOwnerDid,
            boardId,
            boardContextId,
            ...receiptTarget,
          });
        }
        return imported;
      }

      const { status, record } = yield* repositoryEffect("importSharedBoard.createImportedBoard", () => this.focus.records.create("importedBoard", {
        data,
        tags: { ownerDid: remoteOwnerDid, boardId },
      }));
      yield* ensureSuccessfulStatusEffect("importSharedBoard", status);
      const createdRecord = yield* requireRecordEffect("importSharedBoard", record, status.detail);

      yield* sendRecordToConnectedDwnEffect(createdRecord);
      const imported = yield* importedBoardFromRecordEffect(createdRecord);
      if (receiptTarget) {
        yield* this.notifyShareReceiptEffect({
          status: "accepted",
          ownerDid: remoteOwnerDid,
          boardId,
          boardContextId,
          ...receiptTarget,
        });
      }
      return imported;
    });
  }

  importSharedBoard(ownerDid: string, boardId: string, fallback?: {
    boardContextId: string;
    name: string;
    description?: string;
    shareId?: string;
    shareContextId?: string;
  }): Promise<ImportedFocusBoard> {
    return runEnboxPromise(this.importSharedBoardEffect(ownerDid, boardId, fallback));
  }

  listShareRequestsEffect() {
    return repositoryEffect("listShareRequests", async () => {
      if (!this.connectedDid) {
        return [];
      }

      const { records } = await this.focus.records.query("shareRequest", {
        filter: {
          tags: { status: PENDING_SHARE_REQUEST_TAG },
        },
      });

      return records;
    }).pipe(
      Effect.flatMap((records) => Effect.forEach(records, shareRequestFromRecordEffect)),
      Effect.map((requests) => dedupeShareRequests(
        requests.filter((request) => request.ownerDid !== this.connectedDid),
      )),
    );
  }

  listShareRequests(): Promise<FocusShareRequest[]> {
    return runEnboxPromise(this.listShareRequestsEffect());
  }

  acceptShareRequestEffect(request: FocusShareRequest) {
    if (!request.shareId || !request.shareContextId) {
      return Effect.fail(repositoryError("acceptShareRequest")(missingShareReceiptMetadataError()));
    }

    return this.importSharedBoardEffect(
      request.ownerDid,
      request.boardId,
      {
        boardContextId: request.boardContextId,
        name: request.name,
        description: request.description,
        shareId: request.shareId,
        shareContextId: request.shareContextId,
      },
    );
  }

  acceptShareRequest(request: FocusShareRequest): Promise<ImportedFocusBoard> {
    return runEnboxPromise(this.acceptShareRequestEffect(request));
  }

  subscribeShareRequestsEffect(onChange: () => void) {
    if (!this.connectedDid) {
      return Effect.succeed(() => {});
    }

    return liveQuerySubscriptionEffect(
      "subscribeShareRequests",
      () => this.focus.records.subscribe("shareRequest", {
        filter: {
          tags: { status: PENDING_SHARE_REQUEST_TAG },
        },
      }),
      onChange,
    );
  }

  subscribeShareRequests(onChange: () => void): Promise<() => void> {
    return runEnboxPromise(this.subscribeShareRequestsEffect(onChange));
  }

  touchImportedBoardEffect(importedBoard: ImportedFocusBoard) {
    return Effect.gen(this, function* () {
      const record = yield* this.readImportedBoardRecordEffect(importedBoard.id);
      if (!record) {
        return importedBoard;
      }

      const { status, record: updatedRecord } = yield* repositoryEffect("touchImportedBoard.update", () => record.update({
        data: {
          ownerDid: importedBoard.ownerDid,
          boardId: importedBoard.boardId,
          boardContextId: importedBoard.boardContextId,
          shareId: importedBoard.shareId,
          shareContextId: importedBoard.shareContextId,
          name: importedBoard.name,
          description: importedBoard.description,
          importedAt: importedBoard.importedAt,
          lastViewedAt: now(),
        },
        tags: { ownerDid: importedBoard.ownerDid, boardId: importedBoard.boardId },
      }));
      yield* ensureSuccessfulStatusEffect("touchImportedBoard", status);
      yield* sendRecordToConnectedDwnEffect(updatedRecord);
      return yield* importedBoardFromRecordEffect(updatedRecord);
    });
  }

  touchImportedBoard(importedBoard: ImportedFocusBoard): Promise<ImportedFocusBoard> {
    return runEnboxPromise(this.touchImportedBoardEffect(importedBoard));
  }

  deleteImportedBoardEffect(importedBoardId: string) {
    return Effect.gen(this, function* () {
      const record = yield* this.readImportedBoardRecordEffect(importedBoardId);
      if (!record) {
        return;
      }

      const importedBoard = yield* importedBoardFromRecordEffect(record);
      const { status } = yield* repositoryEffect("deleteImportedBoard.delete", () => record.delete());
      yield* ensureSuccessfulStatusEffect("deleteImportedBoard", status);

      if (importedBoard.shareId && importedBoard.shareContextId) {
        yield* this.notifyShareReceiptEffect({
          status: "removed",
          ownerDid: importedBoard.ownerDid,
          boardId: importedBoard.boardId,
          boardContextId: importedBoard.boardContextId,
          shareId: importedBoard.shareId,
          shareContextId: importedBoard.shareContextId,
        });
      }
    });
  }

  deleteImportedBoard(importedBoardId: string): Promise<void> {
    return runEnboxPromise(this.deleteImportedBoardEffect(importedBoardId));
  }

  readProfileEffect() {
    return repositoryEffect("readProfile", async () => {
      const { records } = await this.profile.records.query("profile", this.sharedIdentityRequest());
      const record = records[0];
      if (!record) {
        return undefined;
      }
      const data = await record.data.json();
      return {
        ...data,
        id: record.id,
        contextId: contextIdFor(record),
        timestamp: record.timestamp,
      };
    });
  }

  readProfile(): Promise<FocusBoardProfile | undefined> {
    return runEnboxPromise(this.readProfileEffect());
  }

  readProfileAvatarEffect(profileContextId: string) {
    return repositoryEffect("readProfileAvatar", async () => {
      const { records } = await this.profile.records.query("profile/avatar", {
        ...this.sharedIdentityRequest(),
        filter: { contextId: profileContextId },
      });
      const record = records[0];
      if (!record) {
        return undefined;
      }

      return {
        id: record.id,
        contextId: contextIdFor(record),
        timestamp: record.timestamp,
        blob: await record.data.blob(),
      };
    });
  }

  readProfileAvatar(profileContextId: string): Promise<FocusBoardProfileAvatar | undefined> {
    return runEnboxPromise(this.readProfileAvatarEffect(profileContextId));
  }

  listFriendsEffect() {
    return repositoryEffect("listFriends", async () => {
      const { records } = await this.social.records.query("friend", this.sharedIdentityRequest());
      return Promise.all(records.map(async (record) => ({
        ...(await record.data.json()),
        id: record.id,
        timestamp: record.timestamp,
      })));
    });
  }

  listFriends(): Promise<SocialFriend[]> {
    return runEnboxPromise(this.listFriendsEffect());
  }

  listGroupsEffect() {
    return repositoryEffect("listGroups", async () => {
      const { records } = await this.social.records.query("group", this.sharedIdentityRequest());
      return Promise.all(records.map(async (record) => ({
        ...(await record.data.json()),
        id: record.id,
        contextId: contextIdFor(record),
        timestamp: record.timestamp,
      })));
    });
  }

  listGroups(): Promise<SocialGroup[]> {
    return runEnboxPromise(this.listGroupsEffect());
  }

  subscribeProfileEffect(onChange: () => void) {
    return liveQuerySubscriptionEffect(
      "subscribeProfile",
      () => this.profile.records.subscribe("profile", this.sharedIdentityRequest()),
      onChange,
    );
  }

  subscribeProfile(onChange: () => void): Promise<() => void> {
    return runEnboxPromise(this.subscribeProfileEffect(onChange));
  }

  subscribeProfileAvatarEffect(profileContextId: string, onChange: () => void) {
    return liveQuerySubscriptionEffect(
      "subscribeProfileAvatar",
      () => this.profile.records.subscribe("profile/avatar", {
        ...this.sharedIdentityRequest(),
        filter: { contextId: profileContextId },
      }),
      onChange,
    );
  }

  subscribeProfileAvatar(profileContextId: string, onChange: () => void): Promise<() => void> {
    return runEnboxPromise(this.subscribeProfileAvatarEffect(profileContextId, onChange));
  }

  subscribeSocialGraphEffect(onChange: () => void) {
    return liveQuerySubscriptionEffect(
      "subscribeSocialGraph",
      () => this.social.records.subscribe("friend", this.sharedIdentityRequest()),
      onChange,
    );
  }

  subscribeSocialGraph(onChange: () => void): Promise<() => void> {
    return runEnboxPromise(this.subscribeSocialGraphEffect(onChange));
  }

  subscribeOwnedBoardEffect(boardContextId: string, onChange: () => void) {
    return liveQuerySubscriptionEffect(
      "subscribeOwnedBoard",
      () => this.focus.records.subscribe("board/task", {
        filter: { contextId: boardContextId },
      }),
      onChange,
    );
  }

  subscribeOwnedBoard(boardContextId: string, onChange: () => void): Promise<() => void> {
    return runEnboxPromise(this.subscribeOwnedBoardEffect(boardContextId, onChange));
  }

  subscribeShareReceiptsEffect(boardId: string, onChange: () => void) {
    return liveQuerySubscriptionEffect(
      "subscribeShareReceipts",
      () => this.focus.records.subscribe("board/share/receipt", {
        filter: { tags: { boardId } },
      }),
      onChange,
    );
  }

  subscribeShareReceipts(boardId: string, onChange: () => void): Promise<() => void> {
    return runEnboxPromise(this.subscribeShareReceiptsEffect(boardId, onChange));
  }

  subscribeRemoteBoardEffect(ownerDid: string, boardContextId: string, onChange: () => void) {
    return liveQuerySubscriptionEffect(
      "subscribeRemoteBoard",
      () => this.focus.records.subscribe("board/task", {
        from: ownerDid,
        filter: { contextId: boardContextId },
        protocolRole: SHARE_ROLE,
      }),
      onChange,
    );
  }

  subscribeRemoteBoard(ownerDid: string, boardContextId: string, onChange: () => void): Promise<() => void> {
    return runEnboxPromise(this.subscribeRemoteBoardEffect(ownerDid, boardContextId, onChange));
  }

  private createShareEffect(board: FocusBoard, targetDid: string, alias?: string) {
    return repositoryEffect("createShare", async () => {
      const { status, record } = await this.focus.records.create("board/share", {
        data: {
          did: targetDid,
          alias,
          access: "read",
          createdAt: now(),
        },
        parentContextId: board.contextId,
        recipient: targetDid,
        tags: { did: targetDid },
      });

      if (!isSuccess(status.code) || !record) {
        throw new Error(status.detail);
      }

      return record;
    }).pipe(
      Effect.tap(sendRecordToConnectedDwnEffect),
      Effect.flatMap(shareFromRecordEffect),
    );
  }

  private ensureShareRequestEffect(board: FocusBoard, share: FocusShare, targetDid: string) {
    const connectedDid = this.connectedDid;
    if (!connectedDid) {
      return Effect.fail(repositoryError("ensureShareRequest")(new Error("Connected DID unavailable")));
    }

    const data: FocusShareRequestData = {
      ownerDid: connectedDid,
      recipientDid: targetDid,
      boardId: board.id,
      boardContextId: board.contextId,
      shareId: share.id,
      shareContextId: share.contextId,
      name: board.name,
      description: board.description,
      status: PENDING_SHARE_REQUEST_TAG,
      createdAt: now(),
    };

    return repositoryEffect("ensureShareRequest.create", async () => {
      const { status, record } = await this.focus.records.create("shareRequest", {
        data,
        recipient: targetDid,
        store: false,
        tags: {
          ownerDid: connectedDid,
          boardId: board.id,
          status: PENDING_SHARE_REQUEST_TAG,
        },
      });

      if (!isSuccess(status.code) || !record) {
        throw new Error(status.detail);
      }

      return record;
    }).pipe(
      Effect.tap((record) => sendRecordToRecipientEffect(record, targetDid)),
      Effect.flatMap(shareRequestFromRecordEffect),
    );
  }

  private notifyShareReceiptEffect(input: {
    status: FocusShareReceiptStatus;
    ownerDid: string;
    boardId: string;
    boardContextId: string;
    shareId: string;
    shareContextId: string;
  }) {
    return this.sendShareReceiptEffect(input).pipe(
      Effect.tapError((error) => logWarning("share receipt delivery failed", {
        error: error instanceof Error ? error.message : String(error),
        ownerDid: input.ownerDid,
        boardId: input.boardId,
      })),
      Effect.asVoid,
    );
  }

  private sendShareReceiptEffect(input: {
    status: FocusShareReceiptStatus;
    ownerDid: string;
    boardId: string;
    boardContextId: string;
    shareId: string;
    shareContextId: string;
  }) {
    const connectedDid = this.connectedDid;
    if (!connectedDid) {
      return Effect.fail(repositoryError("sendShareReceipt.connectedDid")(new Error("Connected DID unavailable. Reconnect and try again.")));
    }

    return Effect.gen(this, function* () {
      const ownerDid = yield* requireDidEffect("sendShareReceipt.ownerDid", input.ownerDid);
      const recipientDid = yield* requireDidEffect("sendShareReceipt.connectedDid", connectedDid);
      const timestamp = now();
      const data: FocusShareReceiptData = {
        ownerDid,
        recipientDid,
        boardId: input.boardId,
        boardContextId: input.boardContextId,
        shareId: input.shareId,
        status: input.status,
        acceptedAt: input.status === "accepted" ? timestamp : undefined,
        removedAt: input.status === "removed" ? timestamp : undefined,
        updatedAt: timestamp,
      };

      return yield* repositoryEffect("sendShareReceipt.create", async () => {
        const { status, record } = await this.focus.records.create("board/share/receipt", {
          data,
          parentContextId: input.shareContextId,
          store: false,
          tags: {
            boardId: input.boardId,
            shareId: input.shareId,
            recipientDid,
            status: input.status,
          },
        });

        if (!isSuccess(status.code) || !record) {
          throw new Error(status.detail);
        }

        return record;
      }).pipe(
        Effect.tap((record) => sendRecordToRecipientEffect(record, ownerDid)),
        Effect.asVoid,
      );
    });
  }

  private readRemoteBoardEffect(ownerDid: string, boardId: string) {
    const attempts = [
      { protocolRole: SHARE_ROLE },
      {},
    ];

    return Effect.gen(this, function* () {
      const remoteOwnerDid = yield* requireDidEffect("readRemoteBoard.ownerDid", ownerDid);
      for (const attempt of attempts) {
        const { records } = yield* repositoryNetworkEffect("readRemoteBoard.query", () => this.focus.records.query("board", {
          from: remoteOwnerDid,
          filter: { recordId: boardId, contextId: boardId },
          ...attempt,
        }));
        if (records[0]) {
          return yield* boardFromRecordEffect(records[0]);
        }
      }

      return undefined;
    });
  }

  private findImportedBoardEffect(ownerDid: string, boardId: string) {
    return repositoryEffect("findImportedBoard", () => this.focus.records.query("importedBoard", {
      filter: { tags: { ownerDid, boardId } },
    })).pipe(
      Effect.flatMap(({ records }) => (
        records[0] ? importedBoardFromRecordEffect(records[0]) : Effect.succeed(undefined)
      )),
    );
  }

  private readImportedBoardRecordEffect(recordId: string) {
    return repositoryEffect("readImportedBoardRecord", async () => {
      const { record } = await this.focus.records.read("importedBoard", {
        filter: { recordId },
      });
      return record;
    });
  }

  private readBoardRecordEffect(recordId: string) {
    return repositoryEffect("readBoardRecord", async () => {
      const { record } = await this.focus.records.read("board", {
        filter: { recordId },
      });
      return record;
    });
  }

  private readTaskRecordEffect(recordId: string) {
    return repositoryEffect("readTaskRecord", async () => {
      const { record } = await this.focus.records.read("board/task", {
        filter: { recordId },
      });
      return record;
    });
  }

  private readShareRecordEffect(recordId: string) {
    return repositoryEffect("readShareRecord", async () => {
      const { record } = await this.focus.records.read("board/share", {
        filter: { recordId },
      });
      return record;
    });
  }

  private sharedIdentityRequest() {
    return this.delegateSourceDid ? { from: this.delegateSourceDid } : undefined;
  }
}

export const emptyFocusTask = {
  title: "",
  note: "",
  parentTaskId: "",
};

import type { Enbox } from "@enbox/browser";
import { Context, Effect, Layer, PubSub, Stream } from "effect";

import { makeKeyedMutexUnsafe } from "@/enbox/effect/keyed-mutex";
import { annotateOperation } from "@/enbox/effect/observability";
import {
  FocusBoardRepository,
  type FocusBoard,
  type FocusBoardProfile,
  type FocusBoardProfileAvatar,
  type FocusBoardRepositoryOptions,
  type FocusShare,
  type FocusShareReceipt,
  type FocusShareRequest,
  type FocusTask,
  type ImportedFocusBoard,
  type SocialFriend,
  type SocialGroup,
} from "./focus-board-repository";
import type { FocusTaskData } from "@/enbox/focus-board-protocol";
import type { FocusBoardDomainEvent } from "./focus-board-events";

export interface FocusBoardServiceApi {
  readonly listBoards: () => ReturnType<FocusBoardRepository["listBoardsEffect"]>;
  readonly createBoard: (input: { name: string; description?: string; icon?: string; color?: string }) => ReturnType<FocusBoardRepository["createBoardEffect"]>;
  readonly deleteBoard: (board: FocusBoard) => ReturnType<FocusBoardRepository["deleteBoardEffect"]>;
  readonly listTasks: (boardContextId: string) => ReturnType<FocusBoardRepository["listTasksEffect"]>;
  readonly listRemoteTasks: (ownerDid: string, boardContextId: string) => ReturnType<FocusBoardRepository["listRemoteTasksEffect"]>;
  readonly createTask: (boardContextId: string, input: { title: string; note?: string; parentTaskId?: string }) => ReturnType<FocusBoardRepository["createTaskEffect"]>;
  readonly updateTask: (task: FocusTask, updates: Partial<Pick<FocusTaskData, "title" | "note" | "completed" | "parentTaskId">>) => ReturnType<FocusBoardRepository["updateTaskEffect"]>;
  readonly deleteTaskCascade: (boardContextId: string, taskId: string) => ReturnType<FocusBoardRepository["deleteTaskCascadeEffect"]>;
  readonly listShares: (boardContextId: string) => ReturnType<FocusBoardRepository["listSharesEffect"]>;
  readonly listShareReceipts: (shares: FocusShare[]) => ReturnType<FocusBoardRepository["listShareReceiptsEffect"]>;
  readonly shareBoard: (board: FocusBoard, did: string, alias?: string) => ReturnType<FocusBoardRepository["shareBoardEffect"]>;
  readonly deleteShare: (board: FocusBoard, shareId: string) => ReturnType<FocusBoardRepository["deleteShareEffect"]>;
  readonly listImportedBoards: () => ReturnType<FocusBoardRepository["listImportedBoardsEffect"]>;
  readonly importSharedBoard: (
    ownerDid: string,
    boardId: string,
    fallback?: {
      boardContextId: string;
      name: string;
      description?: string;
      shareId?: string;
      shareContextId?: string;
    },
  ) => ReturnType<FocusBoardRepository["importSharedBoardEffect"]>;
  readonly listShareRequests: () => ReturnType<FocusBoardRepository["listShareRequestsEffect"]>;
  readonly acceptShareRequest: (request: FocusShareRequest) => ReturnType<FocusBoardRepository["acceptShareRequestEffect"]>;
  readonly touchImportedBoard: (importedBoard: ImportedFocusBoard) => ReturnType<FocusBoardRepository["touchImportedBoardEffect"]>;
  readonly deleteImportedBoard: (importedBoardId: string) => ReturnType<FocusBoardRepository["deleteImportedBoardEffect"]>;
  readonly readProfile: () => ReturnType<FocusBoardRepository["readProfileEffect"]>;
  readonly readProfileAvatar: (profileContextId: string) => ReturnType<FocusBoardRepository["readProfileAvatarEffect"]>;
  readonly listFriends: () => ReturnType<FocusBoardRepository["listFriendsEffect"]>;
  readonly listGroups: () => ReturnType<FocusBoardRepository["listGroupsEffect"]>;
  readonly subscribeShareRequests: (onChange: () => void) => ReturnType<FocusBoardRepository["subscribeShareRequestsEffect"]>;
  readonly subscribeProfile: (onChange: () => void) => ReturnType<FocusBoardRepository["subscribeProfileEffect"]>;
  readonly subscribeProfileAvatar: (profileContextId: string, onChange: () => void) => ReturnType<FocusBoardRepository["subscribeProfileAvatarEffect"]>;
  readonly subscribeSocialGraph: (onChange: () => void) => ReturnType<FocusBoardRepository["subscribeSocialGraphEffect"]>;
  readonly subscribeOwnedBoard: (boardContextId: string, onChange: () => void) => ReturnType<FocusBoardRepository["subscribeOwnedBoardEffect"]>;
  readonly subscribeShareReceipts: (boardId: string, onChange: () => void) => ReturnType<FocusBoardRepository["subscribeShareReceiptsEffect"]>;
  readonly subscribeRemoteBoard: (ownerDid: string, boardContextId: string, onChange: () => void) => ReturnType<FocusBoardRepository["subscribeRemoteBoardEffect"]>;
  readonly events: () => Stream.Stream<FocusBoardDomainEvent>;
  readonly profileEvents: () => Stream.Stream<FocusBoardDomainEvent, unknown>;
  readonly profileAvatarEvents: (profileContextId: string) => Stream.Stream<FocusBoardDomainEvent, unknown>;
  readonly socialGraphEvents: () => Stream.Stream<FocusBoardDomainEvent, unknown>;
  readonly shareRequestEvents: () => Stream.Stream<FocusBoardDomainEvent, unknown>;
  readonly shareLifecycleEvents: () => Stream.Stream<FocusBoardDomainEvent, unknown>;
  readonly ownedBoardEvents: (boardContextId: string) => Stream.Stream<FocusBoardDomainEvent, unknown>;
  readonly remoteBoardEvents: (ownerDid: string, boardContextId: string) => Stream.Stream<FocusBoardDomainEvent, unknown>;
  readonly shareReceiptEvents: (boardId: string) => Stream.Stream<FocusBoardDomainEvent, unknown>;
}

export interface FocusBoardEventBusApi {
  readonly publish: (event: FocusBoardDomainEvent) => Effect.Effect<void>;
  readonly stream: () => Stream.Stream<FocusBoardDomainEvent>;
}

export const FocusBoardService = Context.GenericTag<FocusBoardServiceApi>("@enbox/FocusBoardService");
export const FocusBoardEventBus = Context.GenericTag<FocusBoardEventBusApi>("@enbox/FocusBoardEventBus");

export function makeFocusBoardService(repository: FocusBoardRepository): FocusBoardServiceApi {
  const eventBus = makeFocusBoardEventBus();
  const mutationLocks = makeKeyedMutexUnsafe<string>();

  const mutation = <A, E, R>(
    operation: string,
    key: string,
    effect: Effect.Effect<A, E, R>,
  ) => mutationLocks.withLock(key)(annotateOperation(`FocusBoardService.${operation}`, effect));

  return {
    listBoards: () => repository.listBoardsEffect(),
    createBoard: (input) => mutation(
      "createBoard",
      "board:create",
      repository.createBoardEffect(input).pipe(
        Effect.tap((board) => eventBus.publish({
          type: "boardCreated",
          boardId: board.id,
          boardContextId: board.contextId,
        })),
      ),
    ),
    deleteBoard: (board) => mutation(
      "deleteBoard",
      `board:${board.contextId}`,
      repository.deleteBoardEffect(board).pipe(
        Effect.tap(() => eventBus.publish({
          type: "boardDeleted",
          boardId: board.id,
          boardContextId: board.contextId,
        })),
      ),
    ),
    listTasks: (boardContextId) => repository.listTasksEffect(boardContextId),
    listRemoteTasks: (ownerDid, boardContextId) => repository.listRemoteTasksEffect(ownerDid, boardContextId),
    createTask: (boardContextId, input) => mutation(
      "createTask",
      `board:${boardContextId}`,
      repository.createTaskEffect(boardContextId, input).pipe(
        Effect.tap((task) => eventBus.publish({
          type: "taskCreated",
          taskId: task.id,
          boardContextId,
        })),
      ),
    ),
    updateTask: (task, updates) => mutation(
      "updateTask",
      `board:${task.contextId}`,
      repository.updateTaskEffect(task, updates).pipe(
        Effect.tap((updatedTask) => eventBus.publish({
          type: "taskUpdated",
          taskId: updatedTask.id,
          boardContextId: updatedTask.contextId,
        })),
      ),
    ),
    deleteTaskCascade: (boardContextId, taskId) => mutation(
      "deleteTaskCascade",
      `board:${boardContextId}`,
      repository.deleteTaskCascadeEffect(boardContextId, taskId).pipe(
        Effect.tap(() => eventBus.publish({
          type: "taskDeleted",
          taskId,
          boardContextId,
        })),
      ),
    ),
    listShares: (boardContextId) => repository.listSharesEffect(boardContextId),
    listShareReceipts: (shares) => repository.listShareReceiptsEffect(shares),
    shareBoard: (board, did, alias) => mutation(
      "shareBoard",
      `share:${board.contextId}:${did.trim()}`,
      repository.shareBoardEffect(board, did, alias).pipe(
        Effect.tap((share) => eventBus.publish({
          type: "shareRequested",
          boardId: board.id,
          boardContextId: board.contextId,
          targetDid: share.did,
          shareId: share.id,
        })),
      ),
    ),
    deleteShare: (board, shareId) => mutation(
      "deleteShare",
      `share:${shareId}`,
      repository.deleteShareEffect(board, shareId),
    ),
    listImportedBoards: () => repository.listImportedBoardsEffect(),
    importSharedBoard: (ownerDid, boardId, fallback) => mutation(
      "importSharedBoard",
      `import:${ownerDid}:${boardId}`,
      repository.importSharedBoardEffect(ownerDid, boardId, fallback),
    ),
    listShareRequests: () => repository.listShareRequestsEffect(),
    acceptShareRequest: (request) => mutation(
      "acceptShareRequest",
      `share-request:${request.ownerDid}:${request.boardId}`,
      repository.acceptShareRequestEffect(request).pipe(
        Effect.tap((importedBoard) => eventBus.publish({
          type: "shareAccepted",
          ownerDid: request.ownerDid,
          boardId: request.boardId,
          importedBoardId: importedBoard.id,
        })),
      ),
    ),
    touchImportedBoard: (importedBoard) => repository.touchImportedBoardEffect(importedBoard),
    deleteImportedBoard: (importedBoardId) => mutation(
      "deleteImportedBoard",
      `imported:${importedBoardId}`,
      repository.deleteImportedBoardEffect(importedBoardId).pipe(
        Effect.tap(() => eventBus.publish({
          type: "importedBoardRemoved",
          importedBoardId,
        })),
      ),
    ),
    readProfile: () => repository.readProfileEffect(),
    readProfileAvatar: (profileContextId) => repository.readProfileAvatarEffect(profileContextId),
    listFriends: () => repository.listFriendsEffect(),
    listGroups: () => repository.listGroupsEffect(),
    subscribeShareRequests: (onChange) => repository.subscribeShareRequestsEffect(onChange),
    subscribeProfile: (onChange) => repository.subscribeProfileEffect(onChange),
    subscribeProfileAvatar: (profileContextId, onChange) => repository.subscribeProfileAvatarEffect(profileContextId, onChange),
    subscribeSocialGraph: (onChange) => repository.subscribeSocialGraphEffect(onChange),
    subscribeOwnedBoard: (boardContextId, onChange) => repository.subscribeOwnedBoardEffect(boardContextId, onChange),
    subscribeShareReceipts: (boardId, onChange) => repository.subscribeShareReceiptsEffect(boardId, onChange),
    subscribeRemoteBoard: (ownerDid, boardContextId, onChange) => repository.subscribeRemoteBoardEffect(ownerDid, boardContextId, onChange),
    events: () => eventBus.stream(),
    profileEvents: () => streamFromSubscription(
      (onChange) => repository.subscribeProfileEffect(onChange),
      () => ({ type: "profileChanged" }),
    ),
    profileAvatarEvents: (profileContextId) => streamFromSubscription(
      (onChange) => repository.subscribeProfileAvatarEffect(profileContextId, onChange),
      () => ({ type: "profileAvatarChanged", profileContextId }),
    ),
    socialGraphEvents: () => streamFromSubscription(
      (onChange) => repository.subscribeSocialGraphEffect(onChange),
      () => ({ type: "socialGraphChanged" }),
    ),
    shareRequestEvents: () => streamFromSubscription(
      (onChange) => repository.subscribeShareRequestsEffect(onChange),
      () => ({ type: "shareRequestsChanged" }),
    ),
    shareLifecycleEvents: () => streamFromSubscription(
      (onChange) => repository.subscribeShareLifecycleEffect(onChange),
      () => ({ type: "shareLifecycleChanged" }),
    ),
    ownedBoardEvents: (boardContextId) => streamFromSubscription(
      (onChange) => repository.subscribeOwnedBoardEffect(boardContextId, onChange),
      () => ({ type: "ownedBoardChanged", boardContextId }),
    ),
    remoteBoardEvents: (ownerDid, boardContextId) => streamFromSubscription(
      (onChange) => repository.subscribeRemoteBoardEffect(ownerDid, boardContextId, onChange),
      () => ({ type: "remoteBoardChanged", ownerDid, boardContextId }),
    ),
    shareReceiptEvents: (boardId) => streamFromSubscription(
      (onChange) => repository.subscribeShareReceiptsEffect(boardId, onChange),
      () => ({ type: "shareReceiptsChanged", boardId }),
    ),
  };
}

export function makeFocusBoardEventBusEffect() {
  return Effect.map(PubSub.sliding<FocusBoardDomainEvent>(64), (pubsub): FocusBoardEventBusApi => ({
    publish: (event) => PubSub.publish(pubsub, event).pipe(Effect.asVoid),
    stream: () => Stream.fromPubSub(pubsub, { maxChunkSize: 1 }),
  }));
}

function makeFocusBoardEventBus() {
  return Effect.runSync(makeFocusBoardEventBusEffect());
}

export const FocusBoardEventBusLive = Layer.effect(FocusBoardEventBus, makeFocusBoardEventBusEffect());

function streamFromSubscription(
  subscribe: (onChange: () => void) => Effect.Effect<() => void, unknown, never>,
  event: () => FocusBoardDomainEvent,
) {
  return Stream.asyncPush<FocusBoardDomainEvent, unknown>((emit) => Effect.acquireRelease(
    subscribe(() => {
      emit.single(event());
    }),
    (unsubscribe) => Effect.sync(() => unsubscribe()),
  ), { bufferSize: 16, strategy: "sliding" });
}

export function focusBoardServiceLayer(enbox: Enbox, options: FocusBoardRepositoryOptions = {}) {
  return Layer.succeed(
    FocusBoardService,
    makeFocusBoardService(new FocusBoardRepository(enbox, options)),
  );
}

export function provideFocusBoardService<A, E, R>(
  effect: Effect.Effect<A, E, R | FocusBoardServiceApi>,
  service: FocusBoardServiceApi,
) {
  return Effect.provideService(effect, FocusBoardService, service);
}

function withService<A, E>(
  run: (service: FocusBoardServiceApi) => Effect.Effect<A, E, never>,
) {
  return Effect.flatMap(FocusBoardService, run);
}

export const FocusBoardServiceOps = {
  listBoards: () => withService((service) => service.listBoards()),
  listImportedBoards: () => withService((service) => service.listImportedBoards()),
  readProfile: () => withService((service) => service.readProfile()),
  readProfileAvatar: (profileContextId: string) => withService((service) => service.readProfileAvatar(profileContextId)),
  listFriends: () => withService((service) => service.listFriends()),
  listGroups: () => withService((service) => service.listGroups()),
} as const;

export type {
  FocusBoard,
  FocusBoardProfile,
  FocusBoardProfileAvatar,
  FocusShare,
  FocusShareReceipt,
  FocusShareRequest,
  FocusTask,
  ImportedFocusBoard,
  SocialFriend,
  SocialGroup,
};

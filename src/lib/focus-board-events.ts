import { Schema } from "effect";

export const FocusBoardDomainEventSchema = Schema.Union(
  Schema.Struct({
    type: Schema.Literal("boardCreated"),
    boardId: Schema.String,
    boardContextId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("boardDeleted"),
    boardId: Schema.String,
    boardContextId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("taskCreated"),
    taskId: Schema.String,
    boardContextId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("taskUpdated"),
    taskId: Schema.String,
    boardContextId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("taskDeleted"),
    taskId: Schema.String,
    boardContextId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("shareRequested"),
    boardId: Schema.String,
    boardContextId: Schema.String,
    targetDid: Schema.String,
    shareId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("shareAccepted"),
    ownerDid: Schema.String,
    boardId: Schema.String,
    importedBoardId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("shareRemoved"),
    ownerDid: Schema.String,
    boardId: Schema.String,
    importedBoardId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("importedBoardRemoved"),
    importedBoardId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("profileChanged"),
  }),
  Schema.Struct({
    type: Schema.Literal("profileAvatarChanged"),
    profileContextId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("socialGraphChanged"),
  }),
  Schema.Struct({
    type: Schema.Literal("shareRequestsChanged"),
  }),
  Schema.Struct({
    type: Schema.Literal("shareLifecycleChanged"),
  }),
  Schema.Struct({
    type: Schema.Literal("ownedBoardChanged"),
    boardContextId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("remoteBoardChanged"),
    ownerDid: Schema.String,
    boardContextId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("shareReceiptsChanged"),
    boardId: Schema.String,
  }),
);

export type FocusBoardDomainEvent = typeof FocusBoardDomainEventSchema.Type;

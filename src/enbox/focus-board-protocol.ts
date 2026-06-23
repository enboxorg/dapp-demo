import { defineProtocol } from "@enbox/api";
import type { ProtocolDefinition } from "@enbox/dwn-sdk-js";
import { Schema } from "effect";

export const FOCUS_BOARD_PROTOCOL_URI = "https://enbox.org/protocols/focus-board/v2";

export const FocusBoardDataSchema = Schema.Struct({
  name: Schema.String,
  description: Schema.optional(Schema.String),
  icon: Schema.optional(Schema.String),
  color: Schema.optional(Schema.String),
  createdAt: Schema.String,
  archived: Schema.optional(Schema.Boolean),
});
export type FocusBoardData = typeof FocusBoardDataSchema.Type;

export const FocusTaskDataSchema = Schema.Struct({
  title: Schema.String,
  note: Schema.optional(Schema.String),
  completed: Schema.Boolean,
  parentTaskId: Schema.optional(Schema.String),
  sortOrder: Schema.optional(Schema.Number),
  createdAt: Schema.String,
  updatedAt: Schema.String,
});
export type FocusTaskData = typeof FocusTaskDataSchema.Type;

export const FocusShareDataSchema = Schema.Struct({
  did: Schema.String,
  alias: Schema.optional(Schema.String),
  access: Schema.Literal("read"),
  createdAt: Schema.String,
});
export type FocusShareData = typeof FocusShareDataSchema.Type;

export type ImportedBoardStatus = "active" | "revoked" | "deleted";

export const ImportedBoardDataSchema = Schema.Struct({
  ownerDid: Schema.String,
  boardId: Schema.String,
  boardContextId: Schema.String,
  shareId: Schema.optional(Schema.String),
  shareContextId: Schema.optional(Schema.String),
  name: Schema.String,
  description: Schema.optional(Schema.String),
  status: Schema.Literal("active", "revoked", "deleted"),
  importedAt: Schema.String,
  lastViewedAt: Schema.optional(Schema.String),
});
export type ImportedBoardData = typeof ImportedBoardDataSchema.Type;

export type FocusShareEventStatus = "pending" | "accepted" | "removed" | "revoked" | "deleted";

export const FocusShareEventDataSchema = Schema.Struct({
  ownerDid: Schema.String,
  recipientDid: Schema.String,
  boardId: Schema.String,
  boardContextId: Schema.String,
  shareId: Schema.String,
  shareContextId: Schema.String,
  name: Schema.String,
  description: Schema.optional(Schema.String),
  status: Schema.Literal("pending", "accepted", "removed", "revoked", "deleted"),
  createdAt: Schema.String,
});
export type FocusShareEventData = typeof FocusShareEventDataSchema.Type;

export type FocusBoardSchemaMap = {
  board: FocusBoardData;
  task: FocusTaskData;
  share: FocusShareData;
  shareEvent: FocusShareEventData;
  importedBoard: ImportedBoardData;
};

export const FocusBoardDefinition = {
  protocol: FOCUS_BOARD_PROTOCOL_URI,
  published: false,
  uses: {
    social: "https://identity.foundation/protocols/social-graph",
  },
  types: {
    board: {
      schema: "https://enbox.org/schemas/focus-board/board",
      dataFormats: ["application/json"],
    },
    task: {
      schema: "https://enbox.org/schemas/focus-board/task",
      dataFormats: ["application/json"],
    },
    share: {
      schema: "https://enbox.org/schemas/focus-board/share",
      dataFormats: ["application/json"],
    },
    shareEvent: {
      schema: "https://enbox.org/schemas/focus-board/share-event",
      dataFormats: ["application/json"],
    },
    importedBoard: {
      schema: "https://enbox.org/schemas/focus-board/imported-board",
      dataFormats: ["application/json"],
    },
  },
  structure: {
    board: {
      $actions: [
        { role: "social:friend", can: ["read"] },
        { role: "board/share", can: ["read"] },
      ],
      $tags: {
        $requiredTags: ["boardType"],
        $allowUndefinedTags: false,
        boardType: { type: "string", enum: ["focus"] },
      },
      task: {
        $actions: [
          { role: "social:friend", can: ["read"] },
          { role: "board/share", can: ["read"] },
        ],
        $tags: {
          $allowUndefinedTags: true,
          parentTaskId: { type: "string" },
        },
      },
      share: {
        $role: true,
        $actions: [
          { who: "author", of: "board", can: ["create", "read", "update", "delete"] },
        ],
        $tags: {
          $requiredTags: ["did"],
          $allowUndefinedTags: false,
          did: { type: "string" },
        },
      },
    },
    shareEvent: {
      $actions: [
        { who: "anyone", can: ["create"] },
      ],
      $tags: {
        $requiredTags: ["ownerDid", "recipientDid", "boardId", "shareId", "status"],
        $allowUndefinedTags: false,
        ownerDid: { type: "string" },
        recipientDid: { type: "string" },
        boardId: { type: "string" },
        shareId: { type: "string" },
        status: { type: "string", enum: ["pending", "accepted", "removed", "revoked", "deleted"] },
      },
    },
    importedBoard: {
      $tags: {
        $requiredTags: ["ownerDid", "boardId"],
        $allowUndefinedTags: false,
        ownerDid: { type: "string" },
        boardId: { type: "string" },
      },
    },
  },
} as const satisfies ProtocolDefinition;

export const FocusBoardProtocol = defineProtocol(
  FocusBoardDefinition,
  {} as FocusBoardSchemaMap,
);

import { defineProtocol } from "@enbox/api";
import type { ProtocolDefinition } from "@enbox/dwn-sdk-js";
import { Schema } from "effect";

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

export const FocusShareRequestDataSchema = Schema.Struct({
  ownerDid: Schema.String,
  recipientDid: Schema.optional(Schema.String),
  boardId: Schema.String,
  boardContextId: Schema.String,
  shareId: Schema.optional(Schema.String),
  shareContextId: Schema.optional(Schema.String),
  name: Schema.String,
  description: Schema.optional(Schema.String),
  status: Schema.Literal("pending"),
  createdAt: Schema.String,
});
export type FocusShareRequestData = typeof FocusShareRequestDataSchema.Type;

export const ImportedBoardDataSchema = Schema.Struct({
  ownerDid: Schema.String,
  boardId: Schema.String,
  boardContextId: Schema.String,
  shareId: Schema.optional(Schema.String),
  shareContextId: Schema.optional(Schema.String),
  name: Schema.String,
  description: Schema.optional(Schema.String),
  importedAt: Schema.String,
  lastViewedAt: Schema.optional(Schema.String),
});
export type ImportedBoardData = typeof ImportedBoardDataSchema.Type;

export type FocusShareReceiptStatus = "accepted" | "removed";

export const FocusShareReceiptDataSchema = Schema.Struct({
  ownerDid: Schema.String,
  recipientDid: Schema.String,
  boardId: Schema.String,
  boardContextId: Schema.String,
  shareId: Schema.String,
  status: Schema.Literal("accepted", "removed"),
  acceptedAt: Schema.optional(Schema.String),
  removedAt: Schema.optional(Schema.String),
  updatedAt: Schema.String,
});
export type FocusShareReceiptData = typeof FocusShareReceiptDataSchema.Type;

export type FocusBoardSchemaMap = {
  board: FocusBoardData;
  task: FocusTaskData;
  share: FocusShareData;
  receipt: FocusShareReceiptData;
  shareRequest: FocusShareRequestData;
  importedBoard: ImportedBoardData;
};

export const FocusBoardDefinition = {
  protocol: "https://enbox.org/protocols/focus-board",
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
    receipt: {
      schema: "https://enbox.org/schemas/focus-board/share-receipt",
      dataFormats: ["application/json"],
    },
    shareRequest: {
      schema: "https://enbox.org/schemas/focus-board/share-request",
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
        receipt: {
          $actions: [
            { who: "recipient", of: "board/share", can: ["create", "read"] },
            { who: "author", of: "board/share", can: ["read"] },
          ],
          $tags: {
            $requiredTags: ["boardId", "shareId", "recipientDid", "status"],
            $allowUndefinedTags: false,
            boardId: { type: "string" },
            shareId: { type: "string" },
            recipientDid: { type: "string" },
            status: { type: "string", enum: ["accepted", "removed"] },
          },
        },
      },
    },
    shareRequest: {
      $actions: [
        { who: "anyone", can: ["create"] },
      ],
      $tags: {
        $requiredTags: ["ownerDid", "boardId", "status"],
        $allowUndefinedTags: false,
        ownerDid: { type: "string" },
        boardId: { type: "string" },
        status: { type: "string", enum: ["pending"] },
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

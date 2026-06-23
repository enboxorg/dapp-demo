import { Schema } from "effect";

export const DidSchema = Schema.String.pipe(Schema.pattern(/^did:[a-z0-9]+:.+/i), Schema.brand("Did"));
export type Did = typeof DidSchema.Type;

export const RecordIdSchema = Schema.String.pipe(Schema.minLength(1), Schema.brand("RecordId"));
export type RecordId = typeof RecordIdSchema.Type;

export const ContextIdSchema = Schema.String.pipe(Schema.minLength(1), Schema.brand("ContextId"));
export type ContextId = typeof ContextIdSchema.Type;

export const BoardIdSchema = Schema.String.pipe(Schema.minLength(1), Schema.brand("BoardId"));
export type BoardId = typeof BoardIdSchema.Type;

export const ShareIdSchema = Schema.String.pipe(Schema.minLength(1), Schema.brand("ShareId"));
export type ShareId = typeof ShareIdSchema.Type;

export const did = DidSchema.make;
export const recordId = RecordIdSchema.make;
export const contextId = ContextIdSchema.make;
export const boardId = BoardIdSchema.make;
export const shareId = ShareIdSchema.make;

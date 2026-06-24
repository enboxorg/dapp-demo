import { describe, expect, it } from "vitest";

import {
  importedBoardCoversShareRequest,
  pendingShareRequestsForImportState,
} from "../focus-board-share-state";
import type {
  FocusShareRequest,
  ImportedFocusBoard,
} from "../focus-board-repository";

const baseRequest: FocusShareRequest = {
  id: "request-new",
  contextId: "request-new",
  timestamp: "2026-06-24T00:01:00.000Z",
  ownerDid: "did:example:owner",
  recipientDid: "did:example:alice",
  boardId: "board-record",
  boardContextId: "board-context",
  shareId: "share-new",
  shareContextId: "board-context/share-new",
  name: "Launch",
  status: "pending",
  createdAt: "2026-06-24T00:01:00.000Z",
};

const baseImport: ImportedFocusBoard = {
  id: "imported-board",
  contextId: "imported-board",
  timestamp: "2026-06-24T00:00:00.000Z",
  ownerDid: "did:example:owner",
  boardId: "board-record",
  boardContextId: "board-context",
  shareId: "share-old",
  shareContextId: "board-context/share-old",
  name: "Launch",
  status: "revoked",
  importedAt: "2026-06-24T00:00:00.000Z",
};

describe("focus board share state", () => {
  it("does not let an inactive old share marker hide a new share request", () => {
    expect(importedBoardCoversShareRequest(baseImport, baseRequest)).toBe(false);
    expect(pendingShareRequestsForImportState([baseRequest], [baseImport])).toEqual([baseRequest]);
  });

  it("hides duplicate requests for the share already represented by an import", () => {
    const matchingImport: ImportedFocusBoard = {
      ...baseImport,
      shareId: baseRequest.shareId,
      shareContextId: baseRequest.shareContextId,
      status: "active",
    };

    expect(importedBoardCoversShareRequest(matchingImport, baseRequest)).toBe(true);
    expect(pendingShareRequestsForImportState([baseRequest], [matchingImport])).toEqual([]);
  });

  it("hides requests behind legacy active imports that do not have share ids", () => {
    const legacyActiveImport: ImportedFocusBoard = {
      ...baseImport,
      shareId: undefined,
      shareContextId: undefined,
      status: "active",
    };

    expect(importedBoardCoversShareRequest(legacyActiveImport, baseRequest)).toBe(true);
  });
});

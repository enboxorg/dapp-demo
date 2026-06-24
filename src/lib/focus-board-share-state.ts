import type {
  FocusShareRequest,
  ImportedFocusBoard,
} from "./focus-board-repository";

export function importedBoardCoversShareRequest(
  board: ImportedFocusBoard,
  request: FocusShareRequest,
) {
  if (board.ownerDid !== request.ownerDid || board.boardId !== request.boardId) {
    return false;
  }

  if (board.shareId) {
    return board.shareId === request.shareId;
  }

  return board.status === "active";
}

export function pendingShareRequestsForImportState(
  requests: FocusShareRequest[],
  importedBoards: ImportedFocusBoard[],
) {
  return requests.filter((request) => !importedBoards.some((board) => (
    importedBoardCoversShareRequest(board, request)
  )));
}

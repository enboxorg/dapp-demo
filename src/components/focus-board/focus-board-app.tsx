import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2Icon,
  CircleIcon,
  CopyIcon,
  EyeIcon,
  ListChecksIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  Share2Icon,
  ShieldAlertIcon,
  Trash2Icon,
  XCircleIcon,
  XIcon,
} from "lucide-react";

import { useEnbox } from "@/enbox";
import { isReconnectRequiredError } from "@/enbox/effect/errors";
import { runEnboxPromise } from "@/enbox/effect/runtime";
import { startEffectStream } from "@/enbox/effect/subscription";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { copyToClipboardEffect } from "@/lib/browser-effects";
import { DEFAULT_DAPP_SETTINGS, useDappSettings, type TaskDensity } from "@/lib/dapp-settings";
import { pendingShareRequestsForImportState } from "@/lib/focus-board-share-state";
import { cn, toastError, toastSuccess } from "@/lib/utils";
import {
  FocusBoardRepository,
  emptyFocusTask,
  type FocusBoard,
  type FocusShare,
  type FocusShareReceipt,
  type FocusShareRequest,
  type FocusTask,
  type ImportedFocusBoard,
  type SocialFriend,
} from "@/lib/focus-board-repository";
import { makeFocusBoardService } from "@/lib/focus-board-service";

type ActiveBoardRef =
  | { kind: "owned"; id: string }
  | { kind: "imported"; id: string };

type TaskDraft = typeof emptyFocusTask & {
  id?: string;
};

const palette = [
  "bg-emerald-500",
  "bg-sky-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-violet-500",
];

export const FocusBoardApp = () => {
  const { enbox, did, delegateDid, isDelegateSession, disconnect } = useEnbox();
  const { settings } = useDappSettings();
  const repository = useMemo(
    () => {
      if (!enbox || (isDelegateSession && !did)) {
        return undefined;
      }
      return makeFocusBoardService(new FocusBoardRepository(enbox, { connectedDid: did, isDelegateSession }));
    },
    [did, enbox, isDelegateSession],
  );

  const [friends, setFriends] = useState<SocialFriend[]>([]);
  const [ownedBoards, setOwnedBoards] = useState<FocusBoard[]>([]);
  const [importedBoards, setImportedBoards] = useState<ImportedFocusBoard[]>([]);
  const [shareRequests, setShareRequests] = useState<FocusShareRequest[]>([]);
  const [activeRef, setActiveRef] = useState<ActiveBoardRef>();
  const [tasks, setTasks] = useState<FocusTask[]>([]);
  const [shares, setShares] = useState<FocusShare[]>([]);
  const [shareReceipts, setShareReceipts] = useState<FocusShareReceipt[]>([]);
  const [loading, setLoading] = useState(false);
  const [boardDialogOpen, setBoardDialogOpen] = useState(false);
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [reconnectRequired, setReconnectRequired] = useState(false);
  const activeBoardLoadToken = useRef(0);

  const defaultBoardName = settings.defaultBoardName.trim() || DEFAULT_DAPP_SETTINGS.defaultBoardName;
  const [newBoardName, setNewBoardName] = useState(defaultBoardName);
  const [newBoardDescription, setNewBoardDescription] = useState("");
  const [taskDraft, setTaskDraft] = useState<TaskDraft>({ ...emptyFocusTask });
  const [shareDid, setShareDid] = useState("");

  const activeBoard = useMemo(() => {
    if (!activeRef) {
      return undefined;
    }
    return activeRef.kind === "owned"
      ? ownedBoards.find((board) => board.id === activeRef.id)
      : importedBoards.find((board) => board.id === activeRef.id);
  }, [activeRef, importedBoards, ownedBoards]);

  const activeOwnedBoard = activeRef?.kind === "owned" ? activeBoard as FocusBoard | undefined : undefined;
  const activeImportedBoard = activeRef?.kind === "imported" ? activeBoard as ImportedFocusBoard | undefined : undefined;
  const isReadOnly = activeRef?.kind === "imported";
  const activeImportedBoardAvailable = !activeImportedBoard || activeImportedBoard.status === "active";
  const pendingShareRequests = useMemo(
    () => pendingShareRequestsForImportState(shareRequests, importedBoards),
    [importedBoards, shareRequests],
  );
  const shareReceiptsByShareId = useMemo(() => {
    const byShareId = new Map<string, FocusShareReceipt>();
    for (const receipt of shareReceipts) {
      byShareId.set(receipt.shareId, receipt);
    }
    return byShareId;
  }, [shareReceipts]);

  const visibleTasks = useMemo(
    () => settings.showCompletedTasks ? tasks : tasks.filter((task) => !task.completed),
    [settings.showCompletedTasks, tasks],
  );
  const visibleTaskIds = useMemo(
    () => new Set(visibleTasks.map((task) => task.id)),
    [visibleTasks],
  );
  const hiddenCompletedTaskCount = tasks.length - visibleTasks.length;
  const taskCountLabel = hiddenCompletedTaskCount > 0
    ? `${visibleTasks.length} active`
    : `${tasks.length} tasks`;

  const handleAppError = useCallback((message: string, error: unknown) => {
    if (isReconnectRequiredError(error)) {
      setReconnectRequired(true);
    }
    toastError(message, error);
  }, []);

  const clearActiveBoardData = useCallback(() => {
    activeBoardLoadToken.current += 1;
    setTasks([]);
    setShares([]);
    setShareReceipts([]);
  }, []);

  const rootTasks = useMemo(
    () => visibleTasks
      .filter((task) => !task.parentTaskId || !visibleTaskIds.has(task.parentTaskId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [visibleTaskIds, visibleTasks],
  );

  const childTasksByParent = useMemo(() => {
    const grouped = new Map<string, FocusTask[]>();
    for (const task of visibleTasks) {
      if (!task.parentTaskId || !visibleTaskIds.has(task.parentTaskId)) {
        continue;
      }
      const children = grouped.get(task.parentTaskId) ?? [];
      children.push(task);
      grouped.set(task.parentTaskId, children);
    }
    for (const children of grouped.values()) {
      children.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }
    return grouped;
  }, [visibleTaskIds, visibleTasks]);

  const loadSocialGraph = useCallback(async () => {
    if (!repository) {
      return;
    }
    setFriends(await runEnboxPromise(repository.listFriends()));
  }, [repository]);

  const loadBoards = useCallback(async () => {
    if (!repository) {
      return;
    }
    const [nextOwnedBoards, nextImportedBoards] = await Promise.all([
      runEnboxPromise(repository.listBoards()),
      runEnboxPromise(repository.listImportedBoards()),
    ]);
    setOwnedBoards(nextOwnedBoards);
    setImportedBoards(nextImportedBoards);

    setActiveRef((current) => {
      if (current?.kind === "owned" && nextOwnedBoards.some((board) => board.id === current.id)) {
        return current;
      }
      if (current?.kind === "imported" && nextImportedBoards.some((board) => board.id === current.id)) {
        return current;
      }
      if (nextOwnedBoards[0]) {
        return { kind: "owned", id: nextOwnedBoards[0].id };
      }
      if (nextImportedBoards[0]) {
        return { kind: "imported", id: nextImportedBoards[0].id };
      }
      return undefined;
    });
  }, [repository]);

  const loadShareRequests = useCallback(async () => {
    if (!repository) {
      return;
    }
    setShareRequests(await runEnboxPromise(repository.listShareRequests()));
  }, [repository]);

  const loadActiveBoard = useCallback(async () => {
    const loadToken = activeBoardLoadToken.current + 1;
    activeBoardLoadToken.current = loadToken;
    const isCurrentLoad = () => activeBoardLoadToken.current === loadToken;
    const clearIfCurrent = () => {
      if (!isCurrentLoad()) {
        return;
      }
      setTasks([]);
      setShares([]);
      setShareReceipts([]);
    };

    if (!repository || !activeBoard || !activeRef) {
      clearIfCurrent();
      return;
    }

    if (activeRef.kind === "owned") {
      const board = activeBoard as FocusBoard;
      const [nextTasks, nextShares] = await Promise.all([
        runEnboxPromise(repository.listTasks(board.contextId)),
        runEnboxPromise(repository.listShares(board.contextId)),
      ]);
      if (!isCurrentLoad()) {
        return;
      }
      setTasks(nextTasks);
      setShares(nextShares);
      try {
        const nextShareReceipts = await runEnboxPromise(repository.listShareReceipts(nextShares));
        if (!isCurrentLoad()) {
          return;
        }
        setShareReceipts(nextShareReceipts);
      } catch (error) {
        if (!isCurrentLoad()) {
          return;
        }
        setShareReceipts([]);
        console.info("Share receipt status unavailable", error);
      }
    } else {
      const board = activeBoard as ImportedFocusBoard;
      if (board.status !== "active") {
        clearIfCurrent();
        return;
      }
      const nextTasks = await runEnboxPromise(repository.listRemoteTasks(board.ownerDid, board.boardContextId));
      if (!isCurrentLoad()) {
        return;
      }
      setTasks(nextTasks);
      setShares([]);
      setShareReceipts([]);
      void runEnboxPromise(repository.touchImportedBoard(board)).then((updated) => {
        if (isCurrentLoad()) {
          setImportedBoards((boards) => boards.map((item) => item.id === updated.id ? updated : item));
        }
      });
    }
  }, [activeBoard, activeRef, repository]);

  useEffect(() => {
    setReconnectRequired(false);
  }, [did, delegateDid]);

  useEffect(() => {
    if (!repository) {
      return;
    }

    loadSocialGraph().catch((error) => handleAppError("Social graph unavailable", error));
    return startEffectStream(
      repository.socialGraphEvents(),
      () => {
        loadSocialGraph().catch((error) => handleAppError("Social graph refresh failed", error));
      },
      (error) => console.info("Social graph subscription unavailable", error),
    );
  }, [handleAppError, loadSocialGraph, repository]);

  useEffect(() => {
    loadBoards().catch((error) => handleAppError("Boards unavailable", error));
  }, [handleAppError, loadBoards]);

  useEffect(() => {
    loadShareRequests().catch((error) => handleAppError("Share requests unavailable", error));
  }, [handleAppError, loadShareRequests]);

  useEffect(() => {
    if (!repository) {
      return;
    }

    return startEffectStream(
      repository.shareRequestEvents(),
      () => {
        loadShareRequests().catch((error) => handleAppError("Share requests refresh failed", error));
      },
      (error) => console.info("Share request subscription unavailable", error),
    );
  }, [handleAppError, loadShareRequests, repository]);

  useEffect(() => {
    if (!repository) {
      return;
    }

    return startEffectStream(
      repository.shareLifecycleEvents(),
      () => {
        if (activeRef?.kind === "imported") {
          clearActiveBoardData();
        }
        void Promise.all([
          loadBoards(),
          loadShareRequests(),
        ]).then(() => {
          if (activeRef?.kind === "owned") {
            return loadActiveBoard();
          }
          return undefined;
        }).catch((error) => handleAppError("Share lifecycle refresh failed", error));
      },
      (error) => console.info("Share lifecycle subscription unavailable", error),
    );
  }, [activeRef?.kind, clearActiveBoardData, handleAppError, loadActiveBoard, loadBoards, loadShareRequests, repository]);

  useEffect(() => {
    loadActiveBoard().catch((error) => handleAppError("Board unavailable", error));
  }, [handleAppError, loadActiveBoard]);

  useEffect(() => {
    if (!repository || !activeBoard || !activeRef) {
      return;
    }

    if (activeRef.kind === "imported" && (activeBoard as ImportedFocusBoard).status !== "active") {
      return;
    }

    const eventStream = activeRef.kind === "owned"
      ? repository.ownedBoardEvents((activeBoard as FocusBoard).contextId)
      : repository.remoteBoardEvents(
        (activeBoard as ImportedFocusBoard).ownerDid,
        (activeBoard as ImportedFocusBoard).boardContextId,
      );

    return startEffectStream(
      eventStream,
      () => {
        loadActiveBoard().catch((error) => handleAppError("Board refresh failed", error));
      },
      (error) => console.info("Board subscription unavailable", error),
    );
  }, [activeBoard, activeRef, handleAppError, loadActiveBoard, repository]);

  useEffect(() => {
    if (!repository || !activeOwnedBoard) {
      return;
    }

    return startEffectStream(
      repository.shareReceiptEvents(activeOwnedBoard.id),
      () => {
        loadActiveBoard().catch((error) => handleAppError("Share status refresh failed", error));
      },
      (error) => console.info("Share receipt subscription unavailable", error),
    );
  }, [activeOwnedBoard, handleAppError, loadActiveBoard, repository]);

  if (!repository || !did) {
    return <div>Enbox not initialized</div>;
  }

  const createBoard = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newBoardName.trim()) {
      return;
    }
    setLoading(true);
    try {
      const color = palette[ownedBoards.length % palette.length];
      const board = await runEnboxPromise(repository.createBoard({
        name: newBoardName.trim(),
        description: newBoardDescription.trim() || undefined,
        icon: "ListChecks",
        color,
      }));
      setNewBoardName("");
      setNewBoardDescription("");
      await loadBoards();
      setActiveRef({ kind: "owned", id: board.id });
      setBoardDialogOpen(false);
      toastSuccess("Board created");
    } catch (error) {
      handleAppError("Could not create board", error);
    } finally {
      setLoading(false);
    }
  };

  const deleteBoard = async (board: FocusBoard) => {
    setLoading(true);
    try {
      await runEnboxPromise(repository.deleteBoard(board));
      await loadBoards();
      toastSuccess("Board deleted");
    } catch (error) {
      handleAppError("Could not delete board", error);
    } finally {
      setLoading(false);
    }
  };

  const saveTask = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeOwnedBoard || !taskDraft.title.trim()) {
      return;
    }

    setLoading(true);
    try {
      if (taskDraft.id) {
        const task = tasks.find((item) => item.id === taskDraft.id);
        if (!task) {
          throw new Error("Task not found");
        }
        await runEnboxPromise(repository.updateTask(task, {
          title: taskDraft.title.trim(),
          note: taskDraft.note.trim() || undefined,
          parentTaskId: taskDraft.parentTaskId || undefined,
        }));
      } else {
        await runEnboxPromise(repository.createTask(activeOwnedBoard.contextId, {
          title: taskDraft.title.trim(),
          note: taskDraft.note.trim() || undefined,
          parentTaskId: taskDraft.parentTaskId || undefined,
        }));
      }
      setTaskDraft({ ...emptyFocusTask });
      await loadActiveBoard();
      setTaskDialogOpen(false);
    } catch (error) {
      handleAppError("Could not save task", error);
    } finally {
      setLoading(false);
    }
  };

  const openNewTaskDialog = () => {
    setTaskDraft({ ...emptyFocusTask });
    setTaskDialogOpen(true);
  };

  const openEditTaskDialog = (task: FocusTask) => {
    setTaskDraft({
      id: task.id,
      title: task.title,
      note: task.note ?? "",
      parentTaskId: task.parentTaskId ?? "",
    });
    setTaskDialogOpen(true);
  };

  const toggleTask = async (task: FocusTask) => {
    if (!activeOwnedBoard) {
      return;
    }
    setLoading(true);
    try {
      await runEnboxPromise(repository.updateTask(task, { completed: !task.completed }));
      await loadActiveBoard();
    } catch (error) {
      handleAppError("Could not update task", error);
    } finally {
      setLoading(false);
    }
  };

  const deleteTask = async (task: FocusTask) => {
    if (!activeOwnedBoard) {
      return;
    }
    setLoading(true);
    try {
      await runEnboxPromise(repository.deleteTaskCascade(activeOwnedBoard.contextId, task.id));
      await loadActiveBoard();
    } catch (error) {
      handleAppError("Could not delete task", error);
    } finally {
      setLoading(false);
    }
  };

  const shareActiveBoard = async (targetDid: string, alias?: string) => {
    if (!activeOwnedBoard || !targetDid.trim()) {
      return;
    }
    setLoading(true);
    try {
      await runEnboxPromise(repository.shareBoard(activeOwnedBoard, targetDid.trim(), alias));
      setShareDid("");
      await loadActiveBoard();
      toastSuccess("Share request sent");
    } catch (error) {
      handleAppError("Could not share board", error);
    } finally {
      setLoading(false);
    }
  };

  const acceptShareRequest = async (request: FocusShareRequest) => {
    setLoading(true);
    try {
      const imported = await runEnboxPromise(repository.acceptShareRequest(request));
      await Promise.all([
        loadBoards(),
        loadShareRequests(),
      ]);
      setActiveRef({ kind: "imported", id: imported.id });
      toastSuccess("Share accepted");
    } catch (error) {
      handleAppError("Could not accept share", error);
    } finally {
      setLoading(false);
    }
  };

  const removeShare = async (shareId: string) => {
    if (!activeOwnedBoard) {
      return;
    }
    setLoading(true);
    try {
      await runEnboxPromise(repository.deleteShare(activeOwnedBoard, shareId));
      await loadActiveBoard();
      toastSuccess("Share removed");
    } catch (error) {
      handleAppError("Could not remove share", error);
    } finally {
      setLoading(false);
    }
  };

  const removeImportedBoard = async (board: ImportedFocusBoard) => {
    setLoading(true);
    try {
      await runEnboxPromise(repository.deleteImportedBoard(board.id));
      await loadBoards();
      toastSuccess("Imported board removed");
    } catch (error) {
      handleAppError("Could not remove imported board", error);
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (label: string, value: string) => {
    try {
      const copied = await runEnboxPromise(copyToClipboardEffect(value));
      if (!copied) {
        throw new Error("Clipboard unavailable");
      }
      toastSuccess(`${label} copied`);
    } catch (error) {
      toastError(`Could not copy ${label.toLowerCase()}`, error);
    }
  };

  return (
    <div className="flex w-full flex-col gap-4">
      <header className="flex flex-col gap-3 border-b pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <ListChecksIcon className="h-4 w-4" />
            Enbox Focus Boards
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-normal">Board workspace</h1>
          <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
            <span className="rounded-sm bg-muted px-2 py-1">{ownedBoards.length} owned</span>
            <span className="rounded-sm bg-muted px-2 py-1">{importedBoards.length} imported</span>
            <span className="rounded-sm bg-muted px-2 py-1">{pendingShareRequests.length} requests</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              setNewBoardName(defaultBoardName);
              setNewBoardDescription("");
              setBoardDialogOpen(true);
            }}
            disabled={loading}
          >
            <PlusIcon className="mr-2 h-4 w-4" />
            New Board
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              loadSocialGraph().catch((error) => handleAppError("Social refresh failed", error));
              loadBoards().catch((error) => handleAppError("Board refresh failed", error));
              loadShareRequests().catch((error) => handleAppError("Share request refresh failed", error));
              loadActiveBoard().catch((error) => handleAppError("Active board refresh failed", error));
            }}
            disabled={loading}
          >
            <RefreshCwIcon className={cn("mr-2 h-4 w-4", loading && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </header>

      {reconnectRequired && (
        <div className="flex flex-col gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <ShieldAlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <div>
              <div className="font-medium">Reconnect required</div>
              <p className="mt-1 text-muted-foreground">
                Wallet sessions expire after 24 hours. Reconnect to approve fresh Focus Board grants.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void disconnect({ clearStorage: true })
                .catch((error) => handleAppError("Could not disconnect", error));
            }}
          >
            Reconnect Wallet
          </Button>
        </div>
      )}

      <main className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="rounded-md border bg-card p-3">
          <section>
            <SectionHeader title="My Boards" count={ownedBoards.length} />
            <div className="space-y-2">
              {ownedBoards.map((board) => (
                <BoardButton
                  key={board.id}
                  active={activeRef?.kind === "owned" && activeRef.id === board.id}
                  name={board.name}
                  description={board.description}
                  color={board.color}
                  icon={<ListChecksIcon className="h-4 w-4" />}
                  onClick={() => setActiveRef({ kind: "owned", id: board.id })}
                />
              ))}
              {ownedBoards.length === 0 && (
                <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">No boards yet</div>
              )}
            </div>
          </section>

          <section className="mt-4 border-t pt-4">
            <SectionHeader title="Imported" count={importedBoards.length} />
            <div className="space-y-2">
              {importedBoards.map((board) => (
                <BoardButton
                  key={board.id}
                  active={activeRef?.kind === "imported" && activeRef.id === board.id}
                  name={board.name}
                  description={importedBoardDescription(board)}
                  icon={<EyeIcon className="h-4 w-4" />}
                  onClick={() => setActiveRef({ kind: "imported", id: board.id })}
                />
              ))}
              {importedBoards.length === 0 && (
                <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">No imported boards</div>
              )}
            </div>
          </section>

          <section className="mt-4 border-t pt-4">
            <SectionHeader title="Requests" count={pendingShareRequests.length} />
            <div className="space-y-2">
              {pendingShareRequests.map((request) => (
                <div key={request.id} className="space-y-3 rounded-md border p-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{request.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{shortDid(request.ownerDid)}</div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    onClick={() => acceptShareRequest(request)}
                    disabled={loading}
                  >
                    <CheckCircle2Icon className="mr-2 h-4 w-4" />
                    Accept
                  </Button>
                </div>
              ))}
              {pendingShareRequests.length === 0 && (
                <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">No pending requests</div>
              )}
            </div>
          </section>

        </aside>

        <section className="min-w-0 rounded-md border bg-card">
          {activeBoard ? (
            <>
              <div className="flex flex-col gap-4 border-b p-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
                    {isReadOnly ? <EyeIcon className="h-4 w-4" /> : <ListChecksIcon className="h-4 w-4" />}
                    {isReadOnly ? "Shared Board" : "Owned Board"}
                  </div>
                  <h2 className="truncate text-2xl font-semibold tracking-normal">{activeBoard.name}</h2>
                  {activeBoard.description && (
                    <p className="mt-1 text-sm text-muted-foreground">{activeBoard.description}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <span className="rounded-sm bg-muted px-2 py-1">{taskCountLabel}</span>
                    {hiddenCompletedTaskCount > 0 && (
                      <span className="rounded-sm bg-muted px-2 py-1">{hiddenCompletedTaskCount} hidden</span>
                    )}
                    {!isReadOnly && <span className="rounded-sm bg-muted px-2 py-1">{shares.length} shares</span>}
                    {isReadOnly && activeImportedBoard && <span className="rounded-sm bg-muted px-2 py-1">{shortDid(activeImportedBoard.ownerDid)}</span>}
                    {isReadOnly && activeImportedBoard && activeImportedBoard.status !== "active" && (
                      <span className="rounded-sm bg-muted px-2 py-1">{importedBoardStatusLabel(activeImportedBoard.status)}</span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!isReadOnly && activeOwnedBoard && (
                    <>
                      <Button variant="outline" size="sm" onClick={openNewTaskDialog} disabled={loading}>
                        <PlusIcon className="mr-2 h-4 w-4" />
                        New Task
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setShareDialogOpen(true)} disabled={loading}>
                        <Share2Icon className="mr-2 h-4 w-4" />
                        Share
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => copyText("Board ID", activeOwnedBoard.id)}>
                        <CopyIcon className="mr-2 h-4 w-4" />
                        Board ID
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => deleteBoard(activeOwnedBoard)} disabled={loading}>
                        <Trash2Icon className="mr-2 h-4 w-4" />
                        Delete
                      </Button>
                    </>
                  )}
                  {isReadOnly && activeImportedBoard && (
                    <Button variant="outline" size="sm" onClick={() => removeImportedBoard(activeImportedBoard)} disabled={loading}>
                      <Trash2Icon className="mr-2 h-4 w-4" />
                      Remove
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-4 p-5">
                {rootTasks.map((task) => (
                  <TaskGroup
                    key={task.id}
                    task={task}
                    childrenTasks={childTasksByParent.get(task.id) ?? []}
                    disabled={loading || isReadOnly}
                    readOnly={isReadOnly}
                    onToggle={toggleTask}
                    onEdit={openEditTaskDialog}
                    onDelete={deleteTask}
                    density={settings.taskDensity}
                  />
                ))}
                {rootTasks.length === 0 && (
                  <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                    <span>
                      {hiddenCompletedTaskCount > 0
                        ? "Completed tasks are hidden"
                        : importedBoardUnavailableMessage(activeImportedBoard) ?? (isReadOnly ? "No shared tasks available" : "No tasks yet")}
                    </span>
                    {activeImportedBoard && !activeImportedBoardAvailable && (
                      <Button variant="outline" size="sm" onClick={() => removeImportedBoard(activeImportedBoard)} disabled={loading}>
                        <Trash2Icon className="mr-2 h-4 w-4" />
                        Remove Import
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex min-h-96 items-center justify-center text-sm text-muted-foreground">
              Create or accept a board
            </div>
          )}
        </section>
      </main>

      {boardDialogOpen && (
        <AppModal title="New Board" onClose={() => setBoardDialogOpen(false)}>
          <form onSubmit={createBoard} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="board-name">Name</Label>
              <Input
                id="board-name"
                value={newBoardName}
                onChange={(event) => setNewBoardName(event.target.value)}
                disabled={loading}
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="board-description">Description</Label>
              <Input
                id="board-description"
                value={newBoardDescription}
                onChange={(event) => setNewBoardDescription(event.target.value)}
                disabled={loading}
              />
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setBoardDialogOpen(false)} disabled={loading}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading || !newBoardName.trim()}>
                {loading ? <Loader2Icon className="mr-2 h-4 w-4 animate-spin" /> : <PlusIcon className="mr-2 h-4 w-4" />}
                Create
              </Button>
            </ModalActions>
          </form>
        </AppModal>
      )}

      {taskDialogOpen && activeOwnedBoard && (
        <AppModal title={taskDraft.id ? "Edit Task" : "New Task"} onClose={() => setTaskDialogOpen(false)}>
          <form onSubmit={saveTask} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="task-title">Title</Label>
              <Input
                id="task-title"
                value={taskDraft.title}
                onChange={(event) => setTaskDraft((draft) => ({ ...draft, title: event.target.value }))}
                disabled={loading}
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-note">Note</Label>
              <Input
                id="task-note"
                value={taskDraft.note}
                onChange={(event) => setTaskDraft((draft) => ({ ...draft, note: event.target.value }))}
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-parent">Parent</Label>
              <select
                id="task-parent"
                className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={taskDraft.parentTaskId}
                onChange={(event) => setTaskDraft((draft) => ({ ...draft, parentTaskId: event.target.value }))}
                disabled={loading}
              >
                <option value="">Top level</option>
                {rootTasks
                  .filter((task) => task.id !== taskDraft.id)
                  .map((task) => (
                    <option key={task.id} value={task.id}>{task.title}</option>
                  ))}
              </select>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setTaskDialogOpen(false)} disabled={loading}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading || !taskDraft.title.trim()}>
                {loading ? <Loader2Icon className="mr-2 h-4 w-4 animate-spin" /> : <PlusIcon className="mr-2 h-4 w-4" />}
                {taskDraft.id ? "Update" : "Add"}
              </Button>
            </ModalActions>
          </form>
        </AppModal>
      )}

      {shareDialogOpen && activeOwnedBoard && (
        <AppModal title="Share Board" onClose={() => setShareDialogOpen(false)}>
          <div className="space-y-5">
            <div className="rounded-md border bg-muted/35 p-3">
              <div className="truncate text-sm font-medium">{activeOwnedBoard.name}</div>
              <div className="mt-1 flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span className="rounded-sm bg-background px-2 py-1">{taskCountLabel}</span>
                <span className="rounded-sm bg-background px-2 py-1">{shares.length} shares</span>
              </div>
            </div>

            <section className="space-y-3">
              <SectionHeader title="Share With Friends" />
              <div className="grid gap-2 sm:grid-cols-2">
                {friends.slice(0, 6).map((friend) => (
                  <Button
                    key={friend.id}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="justify-between"
                    onClick={() => shareActiveBoard(friend.did, friend.alias)}
                    disabled={loading}
                  >
                    <span className="truncate">{friend.alias || shortDid(friend.did)}</span>
                    <Share2Icon className="ml-2 h-4 w-4" />
                  </Button>
                ))}
              </div>
              {friends.length === 0 && (
                <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">No social graph friends</div>
              )}
            </section>

            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                shareActiveBoard(shareDid);
              }}
            >
              <Label htmlFor="share-did">DID</Label>
              <div className="flex gap-2">
                <Input
                  id="share-did"
                  value={shareDid}
                  onChange={(event) => setShareDid(event.target.value)}
                  disabled={loading}
                />
                <Button type="submit" disabled={loading || !shareDid.trim()}>
                  <Share2Icon className="h-4 w-4" />
                </Button>
              </div>
            </form>

            <section className="space-y-2 border-t pt-4">
              <SectionHeader title="Current Shares" count={shares.length} />
              {shares.map((share) => (
                <div key={share.id} className="flex items-center justify-between gap-2 rounded-md bg-muted p-2 text-sm">
                  <div className="min-w-0">
                    <div className="truncate">{share.alias || shortDid(share.did)}</div>
                    <ShareStatus receipt={shareReceiptsByShareId.get(share.id)} />
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => removeShare(share.id)} disabled={loading}>
                    <Trash2Icon className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {shares.length === 0 && (
                <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">No active shares</div>
              )}
            </section>
          </div>
        </AppModal>
      )}
    </div>
  );
};

function AppModal({ title, children, onClose }: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-md border bg-card shadow-lg">
        <div className="flex items-center justify-between gap-3 border-b p-4">
          <h2 className="truncate text-lg font-semibold tracking-normal">{title}</h2>
          <Button type="button" variant="ghost" size="icon" onClick={onClose}>
            <XIcon className="h-4 w-4" />
          </Button>
        </div>
        <div className="p-4">
          {children}
        </div>
      </div>
    </div>
  );
}

function ModalActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
      {children}
    </div>
  );
}

function SectionHeader({ title, count, icon, action }: {
  title: string;
  count?: number;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold uppercase text-muted-foreground">
        {icon}
        <span className="truncate">{title}</span>
      </h2>
      {action ?? (typeof count === "number" && (
        <span className="shrink-0 text-xs text-muted-foreground">{count}</span>
      ))}
    </div>
  );
}

function importedBoardStatusLabel(status: ImportedFocusBoard["status"]) {
  if (status === "revoked") {
    return "Access revoked";
  }
  if (status === "deleted") {
    return "Deleted by owner";
  }
  return "Active";
}

function importedBoardDescription(board: ImportedFocusBoard) {
  return board.status === "active"
    ? shortDid(board.ownerDid)
    : `${importedBoardStatusLabel(board.status)} · ${shortDid(board.ownerDid)}`;
}

function importedBoardUnavailableMessage(board?: ImportedFocusBoard) {
  if (!board || board.status === "active") {
    return undefined;
  }
  if (board.status === "revoked") {
    return "The owner removed your access to this board. You can remove it from your imported list.";
  }
  return "The owner deleted this board. You can remove it from your imported list.";
}

function ShareStatus({ receipt }: { receipt?: FocusShareReceipt }) {
  if (!receipt || receipt.status === "pending") {
    return (
      <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
        <CircleIcon className="h-3 w-3" />
        Pending
      </div>
    );
  }

  if (receipt.status === "removed") {
    return (
      <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
        <XCircleIcon className="h-3 w-3" />
        Removed
      </div>
    );
  }

  return (
    <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
      <CheckCircle2Icon className="h-3 w-3" />
      Accepted
    </div>
  );
}

function BoardButton({
  active,
  name,
  description,
  icon,
  color,
  onClick,
}: {
  active: boolean;
  name: string;
  description?: string;
  icon: React.ReactNode;
  color?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-md border p-3 text-left transition-colors hover:bg-muted",
        active && "border-primary bg-muted",
      )}
    >
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-white", color || "bg-muted text-foreground")}>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{name}</span>
        {description && <span className="block truncate text-xs text-muted-foreground">{description}</span>}
      </span>
    </button>
  );
}

function TaskGroup({
  task,
  childrenTasks,
  disabled,
  readOnly,
  density,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: FocusTask;
  childrenTasks: FocusTask[];
  disabled: boolean;
  readOnly: boolean;
  density: TaskDensity;
  onToggle: (task: FocusTask) => void;
  onEdit: (task: FocusTask) => void;
  onDelete: (task: FocusTask) => void;
}) {
  return (
    <div className="rounded-md border">
      <TaskRow
        task={task}
        disabled={disabled}
        readOnly={readOnly}
        density={density}
        onToggle={onToggle}
        onEdit={onEdit}
        onDelete={onDelete}
      />
      {childrenTasks.length > 0 && (
        <div className="border-t bg-muted/35">
          {childrenTasks.map((childTask) => (
            <TaskRow
              key={childTask.id}
              task={childTask}
              disabled={disabled}
              readOnly={readOnly}
              nested
              density={density}
              onToggle={onToggle}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TaskRow({
  task,
  disabled,
  readOnly,
  density,
  nested = false,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: FocusTask;
  disabled: boolean;
  readOnly: boolean;
  density: TaskDensity;
  nested?: boolean;
  onToggle: (task: FocusTask) => void;
  onEdit: (task: FocusTask) => void;
  onDelete: (task: FocusTask) => void;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3",
        density === "compact" ? "p-2" : "p-3",
        nested && (density === "compact" ? "pl-7" : "pl-8"),
      )}
    >
      {readOnly ? (
        task.completed ? <CheckCircle2Icon className="mt-1 h-4 w-4 text-primary" /> : <CircleIcon className="mt-1 h-4 w-4 text-muted-foreground" />
      ) : (
        <Checkbox
          className="mt-1"
          checked={task.completed}
          disabled={disabled}
          onCheckedChange={() => onToggle(task)}
        />
      )}
      <div className="min-w-0 flex-1">
        <div className={cn("break-words text-sm font-medium", task.completed && "text-muted-foreground line-through")}>
          {task.title}
        </div>
        {task.note && (
          <div className={cn("break-words text-muted-foreground", density === "compact" ? "mt-0.5 text-xs" : "mt-1 text-sm")}>
            {task.note}
          </div>
        )}
      </div>
      {!readOnly && (
        <div className="flex shrink-0 gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn(density === "compact" && "h-8 w-8")}
            disabled={disabled}
            onClick={() => onEdit(task)}
          >
            <PencilIcon className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn(density === "compact" && "h-8 w-8")}
            disabled={disabled}
            onClick={() => onDelete(task)}
          >
            <Trash2Icon className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

function shortDid(did: string) {
  if (did.length <= 22) {
    return did;
  }
  return `${did.slice(0, 14)}...${did.slice(-6)}`;
}

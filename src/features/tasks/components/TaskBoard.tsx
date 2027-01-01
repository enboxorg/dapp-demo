import type { Enbox, StoreInstance } from '@enbox/browser';
import { useFeature, useStore } from '@enbox/react';
import { type FormEvent, useEffect, useRef, useState } from 'react';

import { ProfileCard } from '../../../components/ProfileCard.js';
import { TaskBoardStore } from '../store.js';

type TaskFilter = 'all' | 'active' | 'done';
type ActiveTasksState = ReturnType<StoreInstance<typeof TaskBoardStore>['activeTasks']['getSnapshot']>;

export function TaskBoard({
  enbox,
  did,
  identityName,
  disabled = false,
}: {
  enbox: Enbox | undefined;
  did: string;
  identityName?: string | undefined;
  disabled?: boolean;
}) {
  const board = useFeature(TaskBoardStore);
  const lists = useStore(board.lists);
  const listCreate = useStore(board.lists.create);
  const listDelete = useStore(board.removeList);
  const activeTasks = useStore(board.activeTasks);

  const [listName, setListName] = useState('');
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string>();
  const didAutoSelectRef = useRef(false);

  const selectedContextId = activeTasks.selection;
  const selectedList = lists.records.find(({ record }) => record.contextId === selectedContextId);
  const creatingList = listCreate.pendingCount > 0;

  useEffect(() => {
    if (didAutoSelectRef.current || lists.status !== 'ready') return;
    if (selectedContextId !== null) {
      didAutoSelectRef.current = true;
      return;
    }
    const first = lists.records[0];
    if (first !== undefined) {
      didAutoSelectRef.current = true;
      void board.activeTasks.select(first.record.contextId).catch(() => {});
    }
  }, [board.activeTasks, lists.records, lists.status, selectedContextId]);

  async function createList(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const record = await board.createList(trimmed);
      if (board.lists.create.isCurrent()) {
        setListName('');
        didAutoSelectRef.current = true;
        await board.activeTasks.select(record.contextId);
      }
    } catch {
      // Exposed by listCreate.error below.
    }
  }

  async function handleCreateList(event: FormEvent) {
    event.preventDefault();
    await createList(listName);
  }

  async function handleDeleteList(recordId: string, contextId: string) {
    try {
      await board.deleteList(recordId);
      if (board.removeList.isCurrent()) {
        setConfirmDeleteListId((current) => (current === recordId ? undefined : current));
        if (board.activeTasks.getSnapshot().selection === contextId) {
          const nextList = board.lists
            .getSnapshot()
            .records.find(({ record }) => record.id !== recordId);
          await board.activeTasks.select(nextList?.record.contextId ?? null);
        }
      }
    } catch {
      // Exposed by listDelete.error below.
    }
  }

  return (
    <div className="workspace-grid">
      <aside className="workspace-sidebar" aria-label="Identity and task lists">
        <ProfileCard enbox={enbox} did={did} identityName={identityName} />

        <section className="panel lists-panel" aria-labelledby="lists-heading">
          <div className="panel-header">
            <h2 id="lists-heading">Lists</h2>
            <span className="count-pill">
              {lists.records.length}
            </span>
          </div>

          <form className="inline-form" onSubmit={handleCreateList}>
            <label className="sr-only" htmlFor="new-list-name">
              New list name
            </label>
            <input
              id="new-list-name"
              type="text"
              placeholder="New list…"
              value={listName}
              maxLength={60}
              required
              disabled={disabled || creatingList}
              onChange={(event) => setListName(event.target.value)}
            />
            <button
              type="submit"
              className="button button-secondary"
              disabled={disabled || creatingList || !listName.trim()}
            >
              {creatingList ? 'Adding…' : 'Add'}
            </button>
          </form>

          {listCreate.error && (
            <p className="inline-error" role="alert">
              Could not create list: {listCreate.error.message}
            </p>
          )}
          {listDelete.error && (
            <p className="inline-error" role="alert">
              Could not delete list: {listDelete.error.message}
            </p>
          )}
          {lists.status === 'error' && (
            <div className="inline-error" role="alert">
              <span>Could not load lists: {lists.error.message}</span>
              <button
                type="button"
                className="button button-ghost button-compact"
                disabled={disabled}
                onClick={() => {
                  void board.lists.retry().catch(() => {});
                }}
              >
                Retry
              </button>
            </div>
          )}

          {lists.records.length > 0 ? (
            <ul className="list-nav">
              {lists.records.map(({ record, value }) => {
                const isSelected = record.contextId === selectedContextId;
                const deleting = listDelete.pendingInputs.includes(record.id);
                const confirming = confirmDeleteListId === record.id;
                return (
                  <li
                    key={record.id}
                    className="list-nav-item"
                    data-selected={isSelected}
                    data-confirming={confirming}
                  >
                    <div className="list-nav-row">
                      <button
                        type="button"
                        className="list-select-btn"
                        aria-pressed={isSelected}
                        disabled={disabled || deleting}
                        onClick={() => {
                          setConfirmDeleteListId(undefined);
                          void board.activeTasks.select(record.contextId).catch(() => {});
                        }}
                      >
                        <span className="list-name">{value.name}</span>
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Delete list ${value.name}`}
                        aria-expanded={confirming}
                        disabled={disabled || deleting}
                        onClick={() => {
                          setConfirmDeleteListId((current) =>
                            current === record.id ? undefined : record.id,
                          );
                        }}
                      >
                        <span aria-hidden="true">×</span>
                      </button>
                    </div>
                    {confirming && (
                      <div className="list-confirm" role="alert">
                        <p className="list-confirm-text">
                          Delete &ldquo;{value.name}&rdquo; and all of its tasks?
                        </p>
                        <div className="list-confirm-actions">
                          <button
                            type="button"
                            className="button button-danger button-compact"
                            aria-label={`Confirm delete list ${value.name}`}
                            disabled={disabled || deleting}
                            onClick={() => {
                              void handleDeleteList(record.id, record.contextId);
                            }}
                          >
                            {deleting ? 'Deleting…' : 'Delete list'}
                          </button>
                          <button
                            type="button"
                            className="button button-ghost button-compact"
                            aria-label={`Cancel deleting list ${value.name}`}
                            disabled={disabled || deleting}
                            onClick={() => setConfirmDeleteListId(undefined)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted-note" role="status">
              {lists.status === 'loading' ? 'Loading encrypted lists…' : 'No lists yet.'}
            </p>
          )}

          {lists.hasMore && (
            <button
              type="button"
              className="button button-ghost full-width"
              disabled={disabled || lists.isLoadingMore}
              onClick={() => {
                void board.lists.loadMore().catch(() => {});
              }}
            >
              {lists.isLoadingMore ? 'Loading…' : 'Load more lists'}
            </button>
          )}
        </section>
      </aside>

      <section className="panel tasks-panel" aria-labelledby="active-list-heading">
        {selectedContextId !== null && selectedList !== undefined ? (
          <TaskListPanel
            key={selectedContextId}
            within={selectedContextId}
            listName={selectedList.value.name}
            tasks={activeTasks}
            disabled={disabled}
          />
        ) : (
          <div className="empty-workspace">
            <h2 id="active-list-heading">
              {lists.status === 'loading'
                ? 'Loading your workspace…'
                : lists.records.length === 0
                  ? 'Start with a list'
                  : 'Select a list'}
            </h2>
            <p className="muted-note">
              {lists.status === 'loading'
                ? 'Reading encrypted lists from your local DWN.'
                : lists.records.length === 0
                  ? 'Every list and task is encrypted to your DID before leaving this browser.'
                  : 'Choose a list from the sidebar to add or update tasks.'}
            </p>
            {lists.status === 'ready' && lists.records.length === 0 && (
              <button
                type="button"
                className="button button-primary"
                disabled={disabled || creatingList}
                onClick={() => {
                  void createList('Personal');
                }}
              >
                {creatingList ? 'Creating…' : 'Create "Personal" list'}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function TaskListPanel({
  within,
  listName,
  tasks,
  disabled,
}: {
  within: string;
  listName: string;
  tasks: ActiveTasksState;
  disabled: boolean;
}) {
  const board = useFeature(TaskBoardStore);
  const taskCollection = board.tasks.within(within);
  const creation = useStore(taskCollection.create);
  const updates = useStore(taskCollection.patch);
  const deletion = useStore(taskCollection.delete);

  const [title, setTitle] = useState('');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [editing, setEditing] = useState<{ id: string; draft: string }>();

  const records = tasks.records ?? [];
  const completedCount = records.filter(({ value }) => value.completed).length;
  const visibleRecords = records.filter(({ value }) => {
    if (filter === 'active') return !value.completed;
    if (filter === 'done') return value.completed;
    return true;
  });
  const creating = creation.pendingCount > 0;

  async function handleAddTask(event: FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    try {
      await board.createTask({ within, title: trimmed });
      if (taskCollection.create.isCurrent()) {
        setTitle('');
      }
    } catch {
      // Exposed by creation.error below.
    }
  }

  async function handleRenameTask(event: FormEvent) {
    event.preventDefault();
    if (editing === undefined) return;
    const trimmed = editing.draft.trim();
    if (!trimmed) return;
    try {
      await board.renameTask({ within, id: editing.id, title: trimmed });
      if (taskCollection.patch.isCurrent()) {
        setEditing(undefined);
      }
    } catch {
      // Exposed by updates.error below.
    }
  }

  return (
    <div className="tasks-panel-inner">
      <div className="tasks-header">
        <div>
          <p className="eyebrow">Encrypted list</p>
          <h2 id="active-list-heading">{listName}</h2>
          <p className="tasks-summary">
            {records.length === 0
              ? 'No tasks yet'
              : `${completedCount} of ${records.length} completed`}
          </p>
        </div>

        <fieldset className="filter-group">
          <legend className="sr-only">Filter tasks</legend>
          {(['all', 'active', 'done'] as const).map((option) => (
            <button
              key={option}
              type="button"
              className="filter-pill"
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
            >
              {option === 'all' ? 'All' : option === 'active' ? 'Active' : 'Done'}
            </button>
          ))}
        </fieldset>
      </div>

      <form className="inline-form task-add-form" onSubmit={handleAddTask}>
        <label className="sr-only" htmlFor="new-task-title">
          Add a task
        </label>
        <input
          id="new-task-title"
          type="text"
          placeholder="Add a task…"
          value={title}
          maxLength={160}
          required
          disabled={disabled || creating}
          onChange={(event) => setTitle(event.target.value)}
        />
        <button
          type="submit"
          className="button button-primary"
          disabled={disabled || creating || !title.trim()}
        >
          {creating ? 'Adding…' : 'Add task'}
        </button>
      </form>

      {creation.error && (
        <p className="inline-error" role="alert">
          Could not add task: {creation.error.message}
        </p>
      )}
      {updates.error && (
        <p className="inline-error" role="alert">
          Could not update task: {updates.error.message}
        </p>
      )}
      {deletion.error && (
        <p className="inline-error" role="alert">
          Could not delete task: {deletion.error.message}
        </p>
      )}
      {tasks.status === 'error' && (
        <div className="inline-error" role="alert">
          <span>Could not load tasks: {tasks.error.message}</span>
          <button
            type="button"
            className="button button-ghost button-compact"
            disabled={disabled}
            onClick={() => {
              void taskCollection.retry().catch(() => {});
            }}
          >
            Try again
          </button>
        </div>
      )}

      {visibleRecords.length > 0 ? (
        <ul className="task-list">
          {visibleRecords.map(({ record, value }) => {
            const isEditing = editing?.id === record.id;
            const isPending = updates.pendingInputs.some((input) => input.id === record.id)
              || deletion.pendingInputs.includes(record.id);

            return (
              <li key={record.id} className="task-row" data-completed={value.completed}>
                <label className="checkbox-wrap">
                  <input
                    type="checkbox"
                    checked={value.completed}
                    disabled={disabled || isPending}
                    aria-label={`Mark "${value.title}" as ${value.completed ? 'incomplete' : 'complete'}`}
                    onChange={(event) => {
                      void board
                        .toggleTask({
                          within,
                          id: record.id,
                          completed: event.currentTarget.checked,
                        })
                        .catch(() => {});
                    }}
                  />
                  <span className="checkbox-box" aria-hidden="true" />
                </label>

                {isEditing ? (
                  <form className="task-edit-form" onSubmit={handleRenameTask}>
                    <label className="sr-only" htmlFor={`edit-task-${record.id}`}>
                      Edit task title
                    </label>
                    <input
                      id={`edit-task-${record.id}`}
                      type="text"
                      value={editing.draft}
                      maxLength={160}
                      required
                      disabled={disabled || isPending}
                      onChange={(event) =>
                        setEditing({ id: record.id, draft: event.target.value })
                      }
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          setEditing(undefined);
                        }
                      }}
                    />
                    <div className="task-edit-actions">
                      <button
                        type="submit"
                        className="button button-secondary button-compact"
                        disabled={disabled || isPending || !editing.draft.trim()}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="button button-ghost button-compact"
                        disabled={disabled || isPending}
                        onClick={() => setEditing(undefined)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <span className="task-title">{value.title}</span>
                    <div className="task-actions">
                      <button
                        type="button"
                        className="button button-ghost button-compact"
                        aria-label={`Edit task ${value.title}`}
                        disabled={disabled || isPending}
                        onClick={() => setEditing({ id: record.id, draft: value.title })}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="button button-ghost button-compact"
                        aria-label={`Delete task ${value.title}`}
                        disabled={disabled || isPending}
                        onClick={() => {
                          void board.deleteTask({ within, id: record.id }).catch(() => {});
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty-list-note" role="status">
          {tasks.status === 'loading'
            ? 'Loading tasks…'
            : records.length === 0
              ? 'Add your first task above.'
              : filter === 'active'
                ? 'All tasks in this list are completed.'
                : 'No completed tasks yet.'}
        </p>
      )}

      {tasks.hasMore && (
        <button
          type="button"
          className="button button-ghost full-width"
          disabled={disabled || tasks.isLoadingMore}
          onClick={() => {
            void taskCollection.loadMore().catch(() => {});
          }}
        >
          {tasks.isLoadingMore ? 'Loading more…' : 'Load more tasks'}
        </button>
      )}
    </div>
  );
}

import type { EnboxConnection, ProfileResult } from '@enbox/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '../src/app/App.js';
import { applicationOptions } from '../src/app/application.js';
import { SyncBadge } from '../src/components/SyncBadge.js';

type ListRow = {
  record: { id: string; contextId: string };
  value: { name: string };
};

type TaskRow = {
  record: { id: string };
  value: { title: string; completed: boolean };
};

type CommandState<Input> = {
  pendingCount: number;
  pendingInputs: Input[];
  error: Error | undefined;
  isCurrent: () => boolean;
  run: (input: Input) => Promise<unknown>;
};

const listeners = new Set<() => void>();
function notify() {
  for (const listener of listeners) {
    listener();
  }
}

let connectionState: EnboxConnection;
let profileState: ProfileResult;
let listsData: ListRow[] = [];
let tasksByContext = new Map<string, TaskRow[]>();
let selectedContext: string | null = null;
let listCounter = 0;
let taskCounter = 0;

function makeCommand<Input>(
  handler: (input: Input) => Promise<unknown>,
): CommandState<Input> {
  return {
    pendingCount: 0,
    pendingInputs: [],
    error: undefined,
    isCurrent: () => true,
    run: handler,
  };
}

function createFakeBoard() {
  const listsCreate = makeCommand(async (input: { name: string }) => {
    listCounter += 1;
    const id = `list-${listCounter}`;
    const row: ListRow = { record: { id, contextId: id }, value: { name: input.name } };
    listsData = [row, ...listsData];
    notify();
    return row.record;
  });

  const listsDelete = makeCommand(async (id: string) => {
    const target = listsData.find((row) => row.record.id === id);
    listsData = listsData.filter((row) => row.record.id !== id);
    if (target) {
      tasksByContext.delete(target.record.contextId);
    }
    notify();
  });

  const getTaskCollection = (within: string) => {
    const createCmd = makeCommand(async (input: { title: string; completed: boolean }) => {
      taskCounter += 1;
      const id = `task-${taskCounter}`;
      const existing = tasksByContext.get(within) ?? [];
      tasksByContext.set(within, [...existing, { record: { id }, value: input }]);
      notify();
      return { id };
    });

    const patchCmd = makeCommand(
      async ({ id, patch }: { id: string; patch: Partial<{ title: string; completed: boolean }> }) => {
        const existing = tasksByContext.get(within) ?? [];
        tasksByContext.set(
          within,
          existing.map((row) =>
            row.record.id === id ? { ...row, value: { ...row.value, ...patch } } : row,
          ),
        );
        notify();
      },
    );

    const deleteCmd = makeCommand(async (id: string) => {
      const existing = tasksByContext.get(within) ?? [];
      tasksByContext.set(
        within,
        existing.filter((row) => row.record.id !== id),
      );
      notify();
    });

    return {
      __kind: 'taskCollection' as const,
      within,
      create: createCmd,
      patch: patchCmd,
      delete: deleteCmd,
      retry: vi.fn(async () => {}),
      loadMore: vi.fn(async () => {}),
    };
  };

  return {
    lists: {
      __kind: 'lists' as const,
      create: listsCreate,
      delete: listsDelete,
      retry: vi.fn(async () => {}),
      loadMore: vi.fn(async () => {}),
      getSnapshot: () => ({
        status: 'ready' as const,
        records: listsData,
        hasMore: false,
        isLoadingMore: false,
      }),
    },
    removeList: listsDelete,
    tasks: {
      within: getTaskCollection,
    },
    activeTasks: {
      __kind: 'activeTasks' as const,
      select: vi.fn(async (next: string | null) => {
        selectedContext = next;
        notify();
      }),
      getSnapshot: () => ({
        status: selectedContext === null ? ('idle' as const) : ('ready' as const),
        selection: selectedContext,
        records: selectedContext === null ? [] : (tasksByContext.get(selectedContext) ?? []),
        hasMore: false,
        isLoadingMore: false,
      }),
    },
    createList: (name: string) => listsCreate.run({ name: name.trim() }),
    deleteList: (id: string) => listsDelete.run(id),
    createTask: ({ within, title }: { within: string; title: string }) =>
      getTaskCollection(within).create.run({ title: title.trim(), completed: false }),
    toggleTask: ({ within, id, completed }: { within: string; id: string; completed: boolean }) =>
      getTaskCollection(within).patch.run({ id, patch: { completed } }),
    renameTask: ({ within, id, title }: { within: string; id: string; title: string }) =>
      getTaskCollection(within).patch.run({ id, patch: { title: title.trim() } }),
    deleteTask: ({ within, id }: { within: string; id: string }) =>
      getTaskCollection(within).delete.run(id),
  };
}

let fakeBoard = createFakeBoard();

vi.mock('@enbox/react', async () => {
  const react = await import('react');
  return {
    useEnboxConnection: () => connectionState,
    useProfile: () => profileState,
    useFeature: () => fakeBoard,
    useStore: (source: unknown) => {
      const [, setTick] = react.useState(0);
      react.useEffect(() => {
        const update = () => setTick((t) => t + 1);
        listeners.add(update);
        return () => {
          listeners.delete(update);
        };
      }, []);

      if (source !== null && typeof source === 'object' && '__kind' in source) {
        if (source.__kind === 'lists') {
          return {
            status: 'ready',
            records: listsData,
            hasMore: false,
            isLoadingMore: false,
          };
        }
        if (source.__kind === 'activeTasks') {
          return {
            status: selectedContext === null ? 'idle' : 'ready',
            selection: selectedContext,
            records: selectedContext === null ? [] : (tasksByContext.get(selectedContext) ?? []),
            hasMore: false,
            isLoadingMore: false,
          };
        }
      }
      return source;
    },
  };
});

function createDefaultConnection(overrides: Partial<EnboxConnection> = {}): EnboxConnection {
  return {
    enbox: undefined,
    did: undefined,
    identityName: undefined,
    isConnected: false,
    isConnecting: false,
    isDisconnecting: false,
    walletRepair: undefined,
    connectionError: undefined,
    sync: undefined,
    remoteDwn: undefined,
    connect: vi.fn(async () => {}),
    connectVault: vi.fn(async () => {}),
    disconnect: vi.fn(async () => {}),
    refreshDwnEndpoints: vi.fn(async () => undefined),
    retryRemote: vi.fn(async () => {}),
    ...overrides,
  };
}

beforeEach(() => {
  const store = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    },
  });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  document.documentElement.dataset.theme = 'dark';
  listsData = [];
  tasksByContext = new Map();
  selectedContext = null;
  listCounter = 0;
  taskCounter = 0;
  fakeBoard = createFakeBoard();
  connectionState = createDefaultConnection();
  profileState = {
    did: 'did:dht:example1234567890abcdefghijklmnopqrstuvwxyz',
    displayName: 'Alex Rivera',
    tagline: undefined,
    bio: 'Building local-first apps',
    location: 'Seattle',
    website: 'https://enbox.id',
    avatarUrl: undefined,
    heroUrl: undefined,
    fields: {
      profile: { status: 'ready', failure: undefined },
      avatar: { status: 'not-found', failure: undefined },
      hero: { status: 'not-found', failure: undefined },
    },
  } as unknown as ProfileResult;
});

describe('application config', () => {
  it('configures appIcon, autoRefresh, and omits walletUrl so the modal defaults to Enbox Dev while keeping More', () => {
    expect('walletUrl' in applicationOptions.wallet).toBe(false);
    expect(applicationOptions.wallet.preferredMethod).toBe('browser');
    expect(applicationOptions.wallet.appName).toBe('Enbox Tasks');
    expect(applicationOptions.wallet.appIcon).toBe('/favicon.svg');
    expect(applicationOptions.connection).toEqual({ monitor: { autoRefresh: {} } });
  });
});

describe('SyncBadge', () => {
  it('renders caught-up, syncing, offline, and error states cleanly', () => {
    const { rerender } = render(
      <SyncBadge sync={{ connectivity: 'online', state: 'caught-up', remotes: [] }} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Synced');

    rerender(<SyncBadge sync={{ connectivity: 'online', state: 'syncing', remotes: [] }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Syncing…');

    rerender(<SyncBadge sync={{ connectivity: 'offline', state: 'caught-up', remotes: [] }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Offline · local');

    rerender(
      <SyncBadge
        sync={{
          connectivity: 'online',
          state: 'error',
          error: new Error('Remote temporarily unreachable'),
          remotes: [],
        }}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Sync paused');
  });
});

describe('App', () => {
  it('renders the disconnected landing view, dev-DWN notice, theme toggle, and connect CTA', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Encrypted tasks that belong to you.' })).toBeInTheDocument();
    expect(screen.getByText(/dev\.dwn\.enbox\.id/i)).toBeInTheDocument();
    expect(screen.getByText(/ephemeral/i)).toBeInTheDocument();

    const connectButton = screen.getByRole('button', { name: 'Connect wallet' });
    fireEvent.click(connectButton);
    expect(connectionState.connect).toHaveBeenCalledWith({
      wallet: { theme: { appearance: 'dark' } },
    });

    const themeButton = screen.getByRole('button', { name: 'Switch to light theme' });
    fireEvent.click(themeButton);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeInTheDocument();

    fireEvent.click(connectButton);
    expect(connectionState.connect).toHaveBeenLastCalledWith({
      wallet: { theme: { appearance: 'light' } },
    });
  });

  it('defaults initial theme to prefers-color-scheme: light and forwards theme on walletRepair reconnect', () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(prefers-color-scheme: light)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    try {
      connectionState = createDefaultConnection({
        isConnected: true,
        did: 'did:dht:example1234567890abcdefghijklmnopqrstuvwxyz',
        walletRepair: { reason: 'expired', status: 'required' },
      });

      render(<App />);
      expect(document.documentElement.dataset.theme).toBe('light');

      fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
      expect(connectionState.connect).toHaveBeenCalledWith({
        wallet: { theme: { appearance: 'light' } },
      });
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('supports creating lists, adding/completing/editing/filtering/deleting tasks, and disconnecting', async () => {
    connectionState = createDefaultConnection({
      isConnected: true,
      did: 'did:dht:example1234567890abcdefghijklmnopqrstuvwxyz',
      identityName: 'Alex',
      sync: { connectivity: 'online', state: 'caught-up', remotes: [] },
    });

    render(<App />);

    expect(screen.getByRole('heading', { name: 'Alex Rivera' })).toBeInTheDocument();
    expect(screen.getByText('Synced')).toBeInTheDocument();

    // Quick-create starter list from empty state
    fireEvent.click(screen.getByRole('button', { name: 'Create "Personal" list' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Personal' })).toBeInTheDocument();
    });

    // Add two tasks
    const taskInput = screen.getByLabelText('Add a task');
    fireEvent.change(taskInput, { target: { value: 'Draft release notes' } });
    fireEvent.submit(taskInput.closest('form') as HTMLFormElement);

    await waitFor(() => {
      expect(screen.getByText('Draft release notes')).toBeInTheDocument();
    });

    fireEvent.change(taskInput, { target: { value: 'Ship live demo' } });
    fireEvent.submit(taskInput.closest('form') as HTMLFormElement);

    await waitFor(() => {
      expect(screen.getByText('Ship live demo')).toBeInTheDocument();
    });

    // Toggle completion on first task
    fireEvent.click(screen.getByLabelText('Mark "Draft release notes" as complete'));
    await waitFor(() => {
      expect(screen.getByText('1 of 2 completed')).toBeInTheDocument();
    });

    // Filter to Active / Done / All
    fireEvent.click(screen.getByRole('button', { name: 'Active' }));
    expect(screen.queryByText('Draft release notes')).not.toBeInTheDocument();
    expect(screen.getByText('Ship live demo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Draft release notes')).toBeInTheDocument();
    expect(screen.queryByText('Ship live demo')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));

    // Rename second task inline
    fireEvent.click(screen.getByRole('button', { name: 'Edit task Ship live demo' }));
    const editInput = screen.getByLabelText('Edit task title');
    fireEvent.change(editInput, { target: { value: 'Ship demo-dapp.enbox.id' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText('Ship demo-dapp.enbox.id')).toBeInTheDocument();
    });

    // Delete renamed task
    fireEvent.click(screen.getByRole('button', { name: 'Delete task Ship demo-dapp.enbox.id' }));
    await waitFor(() => {
      expect(screen.queryByText('Ship demo-dapp.enbox.id')).not.toBeInTheDocument();
    });

    // Disconnect
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(connectionState.disconnect).toHaveBeenCalledTimes(1);
  });

  it('switches between lists, deletes the active list cleanly, and surfaces connection alerts', async () => {
    connectionState = createDefaultConnection({
      isConnected: true,
      did: 'did:dht:example1234567890abcdefghijklmnopqrstuvwxyz',
      identityName: 'Alex',
      connectionError: new Error('Temporary wallet error'),
      sync: { connectivity: 'online', state: 'caught-up', remotes: [] },
    });

    render(<App />);

    expect(screen.getByRole('alert')).toHaveTextContent('Temporary wallet error');

    const newListInput = screen.getByLabelText('New list name');
    fireEvent.change(newListInput, { target: { value: 'Work' } });
    fireEvent.submit(newListInput.closest('form') as HTMLFormElement);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Work' })).toBeInTheDocument();
    });

    fireEvent.change(newListInput, { target: { value: 'Errands' } });
    fireEvent.submit(newListInput.closest('form') as HTMLFormElement);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Errands' })).toBeInTheDocument();
    });

    // Switch back to Work
    fireEvent.click(screen.getByRole('button', { name: 'Work' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Work' })).toBeInTheDocument();
    });

    // Request delete -> shows inline confirmation naming the consequence; cancel keeps list intact
    fireEvent.click(screen.getByRole('button', { name: 'Delete list Work' }));
    expect(screen.getByText(/Delete “Work” and all of its tasks\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel deleting list Work' }));
    expect(screen.getByRole('heading', { name: 'Work' })).toBeInTheDocument();

    // Confirm delete active list -> falls back to Errands
    fireEvent.click(screen.getByRole('button', { name: 'Delete list Work' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete list Work' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Errands' })).toBeInTheDocument();
    });
  });

  it('auto-selects the first list when remote sync populates an initially empty workspace', async () => {
    connectionState = createDefaultConnection({
      isConnected: true,
      did: 'did:dht:example1234567890abcdefghijklmnopqrstuvwxyz',
      identityName: 'Alex',
      sync: { connectivity: 'online', state: 'syncing', remotes: [] },
    });

    render(<App />);
    expect(screen.getByRole('heading', { name: 'Start with a list' })).toBeInTheDocument();

    // Simulate remote sync delivering an existing encrypted list after initial empty ready state
    listsData = [{ record: { id: 'synced-1', contextId: 'synced-1' }, value: { name: 'Synced Projects' } }];
    notify();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Synced Projects' })).toBeInTheDocument();
    });
  });

  it('does not overwrite a newer selection if the user switches lists while delete is in flight', async () => {
    listsData = [
      { record: { id: 'list-a', contextId: 'list-a' }, value: { name: 'Alpha' } },
      { record: { id: 'list-b', contextId: 'list-b' }, value: { name: 'Beta' } },
      { record: { id: 'list-c', contextId: 'list-c' }, value: { name: 'Gamma' } },
    ];
    selectedContext = 'list-a';
    connectionState = createDefaultConnection({
      isConnected: true,
      did: 'did:dht:example1234567890abcdefghijklmnopqrstuvwxyz',
      identityName: 'Alex',
      sync: { connectivity: 'online', state: 'caught-up', remotes: [] },
    });

    let finishDelete: (() => void) | undefined;
    fakeBoard.deleteList = vi.fn(
      (id: string) =>
        new Promise<void>((resolve) => {
          finishDelete = () => {
            listsData = listsData.filter((row) => row.record.id !== id);
            notify();
            resolve();
          };
        }),
    );

    render(<App />);
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeInTheDocument();

    // Start deleting active list Alpha (confirm inline), then immediately switch to Gamma before delete resolves
    fireEvent.click(screen.getByRole('button', { name: 'Delete list Alpha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete list Alpha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gamma' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Gamma' })).toBeInTheDocument();
    });

    finishDelete?.();

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Alpha' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Gamma' })).toBeInTheDocument();
  });
});

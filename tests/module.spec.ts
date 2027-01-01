// @vitest-environment node
import {
  type ConnectionSnapshot,
  type ConnectionStore,
  createApplication,
  defineApplicationManifest,
} from '@enbox/api';
import { createEnboxTestContext, type EnboxTestContext } from '@enbox/api/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { TasksModule } from '../src/features/tasks/module.js';
import { TaskBoardStore } from '../src/features/tasks/store.js';

const testApplication = defineApplicationManifest({
  modules: [TasksModule],
});

function createConnectedStore(context: EnboxTestContext): ConnectionStore {
  const snapshot: ConnectionSnapshot = Object.freeze({
    phase: 'connected',
    enbox: context.enbox,
    session: context.session,
  });
  return {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    initialize: async () => snapshot,
    connect: async () => snapshot,
    connectVault: async () => snapshot,
    refresh: async () => snapshot,
    refreshDwnEndpoints: async () => snapshot,
    retryRemote: async () => snapshot,
    disconnect: async () => snapshot,
    dispose: async () => {},
  };
}

describe('TasksModule', () => {
  let close: (() => Promise<void>) | undefined;

  afterEach(async () => {
    await close?.();
    close = undefined;
  });

  it('stores encrypted lists and scoped tasks through create, patch, and delete', async () => {
    const context = await createEnboxTestContext({ application: testApplication });
    close = context.close;

    const tasks = context.enbox.using(TasksModule);

    const list = await tasks.records.create('list', { data: { name: 'Launch' } });
    expect(list.encryption?.algorithm).toBe('A256CTR');
    expect(await list.data.json()).toEqual({ name: 'Launch' });

    const task = await tasks.records.create('list/task', {
      parentContextId: list.contextId,
      data: { title: 'Ship demo-dapp.enbox.id', completed: false },
    });
    expect(task.encryption?.algorithm).toBe('A256CTR');
    expect(await task.data.json()).toEqual({
      title: 'Ship demo-dapp.enbox.id',
      completed: false,
    });

    const patched = await tasks.records.patch('list/task', task.id, {
      completed: true,
      title: 'Verify live demo-dapp.enbox.id',
    });
    expect(await patched.data.json()).toEqual({
      title: 'Verify live demo-dapp.enbox.id',
      completed: true,
    });

    const queried = await tasks.records.query('list/task', { within: list.contextId });
    expect(queried.records).toHaveLength(1);
    expect(queried.records[0]?.id).toBe(task.id);

    await tasks.records.delete('list/task', { recordId: task.id, within: list.contextId });
    const afterTaskDelete = await tasks.records.query('list/task', { within: list.contextId });
    expect(afterTaskDelete.records).toHaveLength(0);

    await tasks.records.delete('list', { recordId: list.id });
    const afterListDelete = await tasks.records.query('list');
    expect(afterListDelete.records).toHaveLength(0);
  });

  it('prunes all descendant tasks when TaskBoardStore.deleteList deletes a non-empty list', async () => {
    const context = await createEnboxTestContext({ application: testApplication });
    const application = createApplication({
      stores: { tasks: TaskBoardStore },
      connection: () => createConnectedStore(context),
    });
    close = async () => {
      await application.dispose();
      await context.close();
    };

    const board = application.store(TaskBoardStore);
    const releaseLists = board.lists.retain();
    try {
      const list = await board.createList('Ephemeral');
      await board.createTask({ within: list.contextId, title: 'First nested task' });
      await board.createTask({ within: list.contextId, title: 'Second nested task' });

      const tasks = context.enbox.using(TasksModule);
      expect((await tasks.records.query('list/task', { within: list.contextId })).records).toHaveLength(2);

      await board.deleteList(list.id);

      const remainingLists = await tasks.records.query('list');
      expect(remainingLists.records).toHaveLength(0);

      const remainingTasks = await tasks.records.query('list/task', { within: list.contextId });
      expect(remainingTasks.records).toHaveLength(0);
      expect(board.lists.getSnapshot().records).toHaveLength(0);
    } finally {
      releaseLists();
    }
  });

  it('rejects invalid list and task payloads at the codec boundary', async () => {
    const context = await createEnboxTestContext({ application: testApplication });
    close = context.close;

    const tasks = context.enbox.using(TasksModule);

    await expect(
      tasks.records.create('list', { data: { name: '   ' } }),
    ).rejects.toThrow();

    const list = await tasks.records.create('list', { data: { name: 'Valid' } });

    await expect(
      tasks.records.create('list/task', {
        parentContextId: list.contextId,
        data: { title: '', completed: false },
      }),
    ).rejects.toThrow();
  });
});

import type { Enbox } from '@enbox/browser';

import { ListsProtocol } from '@enbox/protocols';

export interface Task {
  id?: string;
  title: string;
  completed: boolean;
}

export const BLANK_TASK: Task = {
  title     : '',
  completed : false,
};

/**
 * Repository for managing todo items backed by the Lists protocol.
 *
 * Items are nested under a "Todo" list record:
 *   list (listType: 'todo')  ->  list/item
 *
 * A default list is auto-created on first access.
 */
export class TodoDwnRepository {
  private listRecordId: string | undefined;
  private readonly lists;

  constructor(enbox: Enbox) {
    this.lists = enbox.using(ListsProtocol);
  }

  /** Ensure the default "Todo" list record exists. Returns its record ID. */
  private async ensureList(): Promise<string> {
    if (this.listRecordId) {
      return this.listRecordId;
    }

    // Look for an existing todo list
    const { records } = await this.lists.records.query('list', {
      filter : { tags: { listType: 'todo' } },
    });

    if (records && records.length > 0) {
      const id = records[0].id;
      this.listRecordId = id;
      return id;
    }

    // Create the default todo list
    const { status, record } = await this.lists.records.create('list', {
      data : { name: 'Tasks', description: 'Default task list', listType: 'todo' as const },
      tags : { listType: 'todo' },
    });

    if (status.code !== 202 || !record) {
      throw new Error(`Failed to create default list: ${status.detail}`);
    }

    await record.send();
    const id = record.id;
    this.listRecordId = id;
    return id;
  }

  async listTasks(): Promise<Task[]> {
    await this.ensureList();

    const { records } = await this.lists.records.query('list/item');

    if (!records || records.length === 0) {
      return [];
    }

    return Promise.all(
      records.map(async (r) => {
        const { title, completed } = await r.data.json() as { title: string; completed: boolean };
        return { id: r.id, title, completed: completed ?? false };
      })
    );
  }

  async createTask(task: Task): Promise<void> {
    const listId = await this.ensureList();

    const { status, record } = await this.lists.records.create('list/item', {
      data            : { title: task.title, completed: task.completed },
      parentContextId : listId,
    });

    if (status.code !== 202) {
      throw new Error(status.detail);
    }
    if (record) {
      await record.send();
    }
  }

  async updateTask(task: Task): Promise<void> {
    if (!task.id) {
      throw new Error('Task ID is required');
    }

    const record = await this.findTaskRecord(task.id);
    if (!record) {
      throw new Error('Task not found');
    }

    const { status, record: updatedRecord } = await record.update({
      data: { title: task.title, completed: task.completed },
    });
    if (status.code !== 202) {
      throw new Error(status.detail);
    }
    await updatedRecord.send();
  }

  async deleteTask(recordId: string): Promise<void> {
    const record = await this.findTaskRecord(recordId);
    if (!record) {
      throw new Error('Task not found');
    }
    const { record: deletedRecord } = await record.delete();
    await deletedRecord.send();
  }

  private async findTaskRecord(recordId: string) {
    const { record, status } = await this.lists.records.read('list/item', {
      filter: { recordId },
    });

    if (status.code < 200 || status.code >= 300 || !record) {
      return undefined;
    }

    return record;
  }
}

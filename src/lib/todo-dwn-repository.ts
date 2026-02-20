import { ListsDefinition } from "@enbox/protocols";
import { DwnApi } from "@enbox/api";

export interface Task {
  id?: string;
  title: string;
  completed: boolean;
}

export const BLANK_TASK: Task = {
  title: "",
  completed: false,
};

const protocol = ListsDefinition.protocol;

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

  constructor(private readonly dwn: DwnApi) {}

  /** Ensure the default "Todo" list record exists. Returns its record ID. */
  private async ensureList(): Promise<string> {
    if (this.listRecordId) {
      return this.listRecordId;
    }

    // Look for an existing todo list
    const { records } = await this.dwn.records.query({
      message: {
        filter: {
          protocol,
          protocolPath: "list",
          dataFormat: "application/json",
          tags: { listType: 'todo' },
        },
      },
    });

    if (records && records.length > 0) {
      this.listRecordId = records[0].id;
      return this.listRecordId;
    }

    // Create the default todo list
    const { status, record } = await this.dwn.records.create({
      data: { name: "Tasks", description: "Default task list", listType: "todo" as const },
      message: {
        protocol,
        protocolPath: "list",
        schema: ListsDefinition.types.list.schema,
        dataFormat: "application/json",
        tags: { listType: 'todo' },
      },
    });

    if (status.code !== 202 || !record) {
      throw new Error(`Failed to create default list: ${status.detail}`);
    }

    await record.send();
    this.listRecordId = record.id;
    return this.listRecordId;
  }

  async listTasks(): Promise<Task[]> {
    await this.ensureList();

    const { records } = await this.dwn.records.query({
      message: {
        filter: {
          protocol,
          protocolPath: "list/item",
          dataFormat: "application/json",
        },
      },
    });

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

    const { status, record } = await this.dwn.records.create({
      data: { title: task.title, completed: task.completed },
      message: {
        protocol,
        protocolPath: "list/item",
        schema: ListsDefinition.types.item.schema,
        dataFormat: "application/json",
        parentContextId: listId,
      },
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
      throw new Error("Task ID is required");
    }

    const record = await this.findTaskRecord(task.id);
    if (!record) {
      throw new Error("Task not found");
    }

    const { status } = await record.update({
      data: { title: task.title, completed: task.completed },
    });
    if (status.code !== 202) {
      throw new Error(status.detail);
    }
    await record.send();
  }

  async deleteTask(recordId: string): Promise<void> {
    const record = await this.findTaskRecord(recordId);
    if (!record) {
      throw new Error("Task not found");
    }
    await record.delete();
    await record.send();
  }

  private async findTaskRecord(recordId: string) {
    const { record, status } = await this.dwn.records.read({
      message: {
        filter: {
          recordId,
        },
      },
    });

    if (status.code < 200 || status.code >= 300 || !record) {
      return undefined;
    }

    return record;
  }
}

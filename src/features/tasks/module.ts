import { defineModule, recordCodecs } from '@enbox/browser';

export type TaskList = {
  name: string;
};

export type TaskItem = {
  title: string;
  completed: boolean;
};

function isTaskList(value: unknown): value is TaskList {
  return value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && 'name' in value
    && typeof value.name === 'string'
    && value.name.trim().length > 0
    && value.name.length <= 60;
}

function isTaskItem(value: unknown): value is TaskItem {
  return value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && 'title' in value
    && 'completed' in value
    && typeof value.title === 'string'
    && value.title.trim().length > 0
    && value.title.length <= 160
    && typeof value.completed === 'boolean';
}

export const TasksModule = defineModule({
  definition: {
    module: 'https://demo-dapp.enbox.id/modules/tasks/v1',
    published: false,
    types: {
      list: { dataFormats: ['application/json'], encryptionRequired: true },
      task: { dataFormats: ['application/json'], encryptionRequired: true },
    },
    structure: { list: { task: {} } },
  } as const,
  codecs: {
    list: recordCodecs.json<TaskList>({ validator: isTaskList }),
    task: recordCodecs.json<TaskItem>({ validator: isTaskItem }),
  },
});

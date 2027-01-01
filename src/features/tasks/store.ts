import { DateSort, defineStore } from '@enbox/browser';

import { TasksModule } from './module.js';

/** Shared encrypted lists and scoped task observations for the demo app. */
export const TaskBoardStore = defineStore({
  modules: { tasks: TasksModule },
  create({ modules, observe }) {
    const lists = modules.tasks.collection('list', { dateSort: DateSort.CreatedDescending });
    const tasks = modules.tasks.collection('list/task');
    const activeTasks = observe({ source: (parent: string) => tasks.within(parent) });

    return {
      lists,
      tasks,
      activeTasks,
      createList: (name: string) => lists.create.run({ name: name.trim() }),
      deleteList: (id: string) => lists.delete.run(id),
      createTask: ({ within, title }: { within: string; title: string }) =>
        tasks.within(within).create.run({ title: title.trim(), completed: false }),
      toggleTask: ({ within, id, completed }: { within: string; id: string; completed: boolean }) =>
        tasks.within(within).patch.run({ id, patch: { completed } }),
      renameTask: ({ within, id, title }: { within: string; id: string; title: string }) =>
        tasks.within(within).patch.run({ id, patch: { title: title.trim() } }),
      deleteTask: ({ within, id }: { within: string; id: string }) =>
        tasks.within(within).delete.run(id),
    };
  },
});

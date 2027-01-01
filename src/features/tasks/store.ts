import { DateSort, defineStore } from '@enbox/browser';

import { TasksModule } from './module.js';

/** Shared encrypted lists and scoped task observations for the demo app. */
export const TaskBoardStore = defineStore({
  modules: { tasks: TasksModule },
  create({ modules, observe, command }) {
    const lists = modules.tasks.collection('list', { dateSort: DateSort.CreatedDescending });
    const tasks = modules.tasks.collection('list/task');
    const activeTasks = observe({ source: (parent: string) => tasks.within(parent) });

    // Prune deletes the list together with every descendant `list/task` record in the DWN.
    const removeList = command(async (id: string) => {
      const record = await modules.tasks.native().records.read('list', id);
      if (record !== undefined) {
        await modules.tasks.native().records.delete('list', { recordId: id, prune: true });
        const childTasks = tasks.within(record.contextId);
        if (childTasks.getSnapshot().status !== 'idle') {
          await childTasks.refresh().catch(() => {});
        }
      }
      if (lists.getSnapshot().status !== 'idle') {
        await lists.refresh().catch(() => {});
      }
    });

    return {
      lists,
      tasks,
      activeTasks,
      removeList,
      createList: (name: string) => lists.create.run({ name: name.trim() }),
      deleteList: (id: string) => removeList.run(id),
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

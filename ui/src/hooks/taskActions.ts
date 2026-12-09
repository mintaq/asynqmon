// Task actions on the queue page (#24): run, archive, delete and cancel, each
// on one task (single), on the selected tasks (batch) or on every task of a
// state or aggregation group (all). They are TanStack Query mutations with no
// optimistic update: once one succeeds, the table notifies the user and
// invalidateQueue(qname) refetches the list, the tab counts and the banner.
// A mutation stays pending until that refetch ends, so its buttons stay
// disabled until the list shows the result.

import { useMutation } from "@tanstack/react-query";
import { AxiosError } from "axios";
import * as api from "../api";
import { useNotify } from "../notifications";
import { invalidateQueue } from "../queryClient";
import { TaskState } from "../types/taskState";
import { logRequestError, toErrorString } from "../utils";

export type TaskActionKind = "delete" | "archive" | "run" | "cancel";
export type TaskActionForm = "single" | "batch" | "all";

// TaskActionScope is the task list an action works on: a state of a queue,
// and for "aggregating" the selected group (empty for every other state).
export interface TaskActionScope {
  qname: string;
  state: TaskState;
  group: string;
}

interface ActionFns {
  single: (s: TaskActionScope, taskId: string) => Promise<unknown>;
  // Resolves to the number of tasks the action reached.
  batch: (s: TaskActionScope, taskIds: string[]) => Promise<number>;
  all: (s: TaskActionScope) => Promise<unknown>;
}

// The number of tasks a batch response says the action reached.
const deletedCount = (r: api.BatchDeleteTasksResponse) =>
  r.deleted_ids.length;
const archivedCount = (r: api.BatchArchiveTasksResponse) =>
  r.archived_ids.length;
const pendingCount = (r: api.BatchRunTasksResponse) => r.pending_ids.length;
const canceledCount = (r: api.BatchCancelTasksResponse) =>
  r.canceled_ids.length;

// The api.ts functions behind each action a state offers.
const actionFns: Record<
  TaskState,
  Partial<Record<TaskActionKind, ActionFns>>
> = {
  active: {
    cancel: {
      single: (s, id) => api.cancelActiveTask(s.qname, id),
      batch: (s, ids) => api.batchCancelActiveTasks(s.qname, ids).then(canceledCount),
      all: (s) => api.cancelAllActiveTasks(s.qname),
    },
  },
  pending: {
    delete: {
      single: (s, id) => api.deletePendingTask(s.qname, id),
      batch: (s, ids) => api.batchDeletePendingTasks(s.qname, ids).then(deletedCount),
      all: (s) => api.deleteAllPendingTasks(s.qname),
    },
    archive: {
      single: (s, id) => api.archivePendingTask(s.qname, id),
      batch: (s, ids) =>
        api.batchArchivePendingTasks(s.qname, ids).then(archivedCount),
      all: (s) => api.archiveAllPendingTasks(s.qname),
    },
  },
  aggregating: {
    delete: {
      single: (s, id) => api.deleteAggregatingTask(s.qname, s.group, id),
      batch: (s, ids) =>
        api.batchDeleteAggregatingTasks(s.qname, s.group, ids).then(deletedCount),
      all: (s) => api.deleteAllAggregatingTasks(s.qname, s.group),
    },
    archive: {
      single: (s, id) => api.archiveAggregatingTask(s.qname, s.group, id),
      batch: (s, ids) =>
        api.batchArchiveAggregatingTasks(s.qname, s.group, ids).then(archivedCount),
      all: (s) => api.archiveAllAggregatingTasks(s.qname, s.group),
    },
    run: {
      single: (s, id) => api.runAggregatingTask(s.qname, s.group, id),
      batch: (s, ids) =>
        api.batchRunAggregatingTasks(s.qname, s.group, ids).then(pendingCount),
      all: (s) => api.runAllAggregatingTasks(s.qname, s.group),
    },
  },
  scheduled: {
    delete: {
      single: (s, id) => api.deleteScheduledTask(s.qname, id),
      batch: (s, ids) =>
        api.batchDeleteScheduledTasks(s.qname, ids).then(deletedCount),
      all: (s) => api.deleteAllScheduledTasks(s.qname),
    },
    archive: {
      single: (s, id) => api.archiveScheduledTask(s.qname, id),
      batch: (s, ids) =>
        api.batchArchiveScheduledTasks(s.qname, ids).then(archivedCount),
      all: (s) => api.archiveAllScheduledTasks(s.qname),
    },
    run: {
      single: (s, id) => api.runScheduledTask(s.qname, id),
      batch: (s, ids) => api.batchRunScheduledTasks(s.qname, ids).then(pendingCount),
      all: (s) => api.runAllScheduledTasks(s.qname),
    },
  },
  retry: {
    delete: {
      single: (s, id) => api.deleteRetryTask(s.qname, id),
      batch: (s, ids) => api.batchDeleteRetryTasks(s.qname, ids).then(deletedCount),
      all: (s) => api.deleteAllRetryTasks(s.qname),
    },
    archive: {
      single: (s, id) => api.archiveRetryTask(s.qname, id),
      batch: (s, ids) =>
        api.batchArchiveRetryTasks(s.qname, ids).then(archivedCount),
      all: (s) => api.archiveAllRetryTasks(s.qname),
    },
    run: {
      single: (s, id) => api.runRetryTask(s.qname, id),
      batch: (s, ids) => api.batchRunRetryTasks(s.qname, ids).then(pendingCount),
      all: (s) => api.runAllRetryTasks(s.qname),
    },
  },
  archived: {
    delete: {
      single: (s, id) => api.deleteArchivedTask(s.qname, id),
      batch: (s, ids) =>
        api.batchDeleteArchivedTasks(s.qname, ids).then(deletedCount),
      all: (s) => api.deleteAllArchivedTasks(s.qname),
    },
    run: {
      single: (s, id) => api.runArchivedTask(s.qname, id),
      batch: (s, ids) => api.batchRunArchivedTasks(s.qname, ids).then(pendingCount),
      all: (s) => api.runAllArchivedTasks(s.qname),
    },
  },
  completed: {
    delete: {
      single: (s, id) => api.deleteCompletedTask(s.qname, id),
      batch: (s, ids) =>
        api.batchDeleteCompletedTasks(s.qname, ids).then(deletedCount),
      all: (s) => api.deleteAllCompletedTasks(s.qname),
    },
  },
};

// taskActionKinds returns the actions a state offers, in the order every
// place shows them: run, archive, then the destructive ones on the right
// (delete, or cancel for an active task). Each one has all three forms.
export function taskActionKinds(state: TaskState): TaskActionKind[] {
  const kinds: TaskActionKind[] = ["run", "archive", "delete", "cancel"];
  return kinds.filter((k) => actionFns[state][k] !== undefined);
}

function fnsOf(scope: TaskActionScope, kind: TaskActionKind): ActionFns {
  const fns = actionFns[scope.state][kind];
  if (fns === undefined) {
    throw new Error(`${scope.state} tasks have no ${kind} action`);
  }
  return fns;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// What each action makes of a task, in the success messages.
const outcome: Record<Exclude<TaskActionKind, "cancel">, string> = {
  run: "now pending",
  archive: "now archived",
  delete: "deleted",
};

// taskActionMessage is the notification shown once an action succeeds, the
// exact text v0.7.2 showed (count is the number of
// tasks a batch action reached). Cancelling a single task had no message:
// the row's status turns to "Canceling" instead.
export function taskActionMessage(
  scope: TaskActionScope,
  kind: TaskActionKind,
  form: TaskActionForm,
  count = 0
): string | undefined {
  const { state } = scope;
  if (kind === "cancel") {
    switch (form) {
      case "single":
        return undefined;
      case "batch":
        return `Cancelation signal sent to ${count} ${
          count === 1 ? "task" : "tasks"
        }`;
      case "all":
        return `Cancelation signal sent to all tasks in ${scope.qname} queue`;
    }
  }
  // "Retry task deleted", but "Retry task is now pending".
  const deleting = kind === "delete";
  const one = deleting ? "task" : "task is";
  const many = deleting ? "tasks" : "tasks are";
  switch (form) {
    case "single":
      return `${capitalize(state)} ${one} ${outcome[kind]}`;
    case "batch":
      return `${count} ${state} ${count === 1 ? one : many} ${outcome[kind]}`;
    case "all": {
      const are = deleting ? "" : " are";
      if (state === "aggregating") {
        // The double space before "are" is v0.7.2's text, kept as it was.
        const gap = kind === "run" ? " " : "";
        return `All tasks in group ${scope.group}${gap}${are} ${outcome[kind]}`;
      }
      return `All ${state} tasks${are} ${outcome[kind]}`;
    }
  }
}

// taskActionErrorMessage is the notification shown when an action fails,
// with the server's message.
export function taskActionErrorMessage(
  scope: TaskActionScope,
  kind: TaskActionKind,
  form: TaskActionForm,
  error: AxiosError<string>,
  count = 0
): string {
  const { state } = scope;
  const what =
    form === "single"
      ? `${state} task`
      : form === "batch"
      ? `${count} ${state} ${count === 1 ? "task" : "tasks"}`
      : state === "aggregating"
      ? `all tasks in group ${scope.group}`
      : `all ${state} tasks`;
  return `Could not ${kind} ${what}: ${toErrorString(error)}`;
}

// useTaskActionMutation is the mutation of one action form on scope. A
// successful action shows its message and refetches the queue's queries
// before the mutation settles; a failed one shows the server's error and
// leaves the queries alone.
function useTaskActionMutation<V extends { kind: TaskActionKind }, R>(
  scope: TaskActionScope,
  form: TaskActionForm,
  run: (fns: ActionFns, vars: V) => Promise<R>,
  count: (vars: V, result?: R) => number
) {
  const notify = useNotify();
  return useMutation<R, AxiosError<string>, V>({
    mutationFn: (vars) => run(fnsOf(scope, vars.kind), vars),
    onSuccess: (result, vars) => {
      const message = taskActionMessage(
        scope,
        vars.kind,
        form,
        count(vars, result)
      );
      if (message !== undefined) {
        notify(message);
      }
      return invalidateQueue(scope.qname);
    },
    onError: (error, vars) => {
      const message = taskActionErrorMessage(
        scope,
        vars.kind,
        form,
        error,
        count(vars)
      );
      logRequestError(message, error);
      notify(message, { error: true });
    },
  });
}

// useTaskAction acts on one task: mutate({ kind: "delete" }).
export function useTaskAction(scope: TaskActionScope, taskId: string) {
  return useTaskActionMutation<{ kind: TaskActionKind }, unknown>(
    scope,
    "single",
    (fns) => fns.single(scope, taskId),
    () => 1
  );
}

// useBatchTaskAction acts on the given tasks: mutate({ kind, taskIds }).
export function useBatchTaskAction(scope: TaskActionScope) {
  return useTaskActionMutation<
    { kind: TaskActionKind; taskIds: string[] },
    number
  >(
    scope,
    "batch",
    (fns, vars) => fns.batch(scope, vars.taskIds),
    (vars, reached) => reached ?? vars.taskIds.length
  );
}

// useAllTasksAction acts on every task in scope: mutate({ kind }).
export function useAllTasksAction(scope: TaskActionScope) {
  return useTaskActionMutation<{ kind: TaskActionKind }, unknown>(
    scope,
    "all",
    (fns) => fns.all(scope),
    () => 0
  );
}

import { useEffect } from "react";
import { UnknownAction } from "@reduxjs/toolkit";
import {
  BATCH_CANCEL_ACTIVE_TASKS_SUCCESS,
  BATCH_DELETE_ARCHIVED_TASKS_SUCCESS,
  BATCH_DELETE_RETRY_TASKS_SUCCESS,
  BATCH_DELETE_SCHEDULED_TASKS_SUCCESS,
  BATCH_ARCHIVE_RETRY_TASKS_SUCCESS,
  BATCH_ARCHIVE_SCHEDULED_TASKS_SUCCESS,
  BATCH_RUN_ARCHIVED_TASKS_SUCCESS,
  BATCH_RUN_RETRY_TASKS_SUCCESS,
  BATCH_RUN_SCHEDULED_TASKS_SUCCESS,
  CANCEL_ALL_ACTIVE_TASKS_SUCCESS,
  DELETE_ALL_ARCHIVED_TASKS_SUCCESS,
  DELETE_ALL_RETRY_TASKS_SUCCESS,
  DELETE_ALL_SCHEDULED_TASKS_SUCCESS,
  DELETE_ARCHIVED_TASK_SUCCESS,
  DELETE_RETRY_TASK_SUCCESS,
  DELETE_SCHEDULED_TASK_SUCCESS,
  ARCHIVE_ALL_RETRY_TASKS_SUCCESS,
  ARCHIVE_ALL_SCHEDULED_TASKS_SUCCESS,
  ARCHIVE_RETRY_TASK_SUCCESS,
  ARCHIVE_SCHEDULED_TASK_SUCCESS,
  RUN_ALL_ARCHIVED_TASKS_SUCCESS,
  RUN_ALL_RETRY_TASKS_SUCCESS,
  RUN_ALL_SCHEDULED_TASKS_SUCCESS,
  RUN_ARCHIVED_TASK_SUCCESS,
  RUN_RETRY_TASK_SUCCESS,
  RUN_SCHEDULED_TASK_SUCCESS,
  TasksActionTypes,
  ARCHIVE_PENDING_TASK_SUCCESS,
  DELETE_PENDING_TASK_SUCCESS,
  BATCH_ARCHIVE_PENDING_TASKS_SUCCESS,
  BATCH_DELETE_PENDING_TASKS_SUCCESS,
  ARCHIVE_ALL_PENDING_TASKS_SUCCESS,
  DELETE_ALL_PENDING_TASKS_SUCCESS,
  DELETE_COMPLETED_TASK_SUCCESS,
  DELETE_ALL_COMPLETED_TASKS_SUCCESS,
  BATCH_DELETE_COMPLETED_TASKS_SUCCESS,
  RUN_AGGREGATING_TASK_SUCCESS,
  ARCHIVE_AGGREGATING_TASK_SUCCESS,
  DELETE_AGGREGATING_TASK_SUCCESS,
  BATCH_RUN_AGGREGATING_TASKS_SUCCESS,
  BATCH_ARCHIVE_AGGREGATING_TASKS_SUCCESS,
  BATCH_DELETE_AGGREGATING_TASKS_SUCCESS,
  RUN_ALL_AGGREGATING_TASKS_SUCCESS,
  ARCHIVE_ALL_AGGREGATING_TASKS_SUCCESS,
  DELETE_ALL_AGGREGATING_TASKS_SUCCESS,
} from "./actions/tasksActions";
import { listenerMiddleware } from "./store";
import { useNotify } from "./notifications";

// taskActionNotification returns the message for a task action's Redux
// *_SUCCESS action, the text the snackbar reducer used to show, or undefined
// for any other action. It goes away with the task thunks (#24): mutations
// call useNotify() themselves.
export function taskActionNotification(
  action: UnknownAction
): string | undefined {
  // The listener sees every action; the switch reads fields only after
  // matching a task action's type.
  const a = action as unknown as TasksActionTypes;
  switch (a.type) {
    case BATCH_CANCEL_ACTIVE_TASKS_SUCCESS: {
      const n = a.payload.canceled_ids.length;
      return `Cancelation signal sent to ${n} ${n === 1 ? "task" : "tasks"}`;
    }

    case CANCEL_ALL_ACTIVE_TASKS_SUCCESS:
      return `Cancelation signal sent to all tasks in ${a.queue} queue`;

    case RUN_SCHEDULED_TASK_SUCCESS:
      return `Scheduled task is now pending`;

    case RUN_RETRY_TASK_SUCCESS:
      return `Retry task is now pending`;

    case RUN_ARCHIVED_TASK_SUCCESS:
      return `Archived task is now pending`;

    case RUN_AGGREGATING_TASK_SUCCESS:
      return `Aggregating task is now pending`;

    case ARCHIVE_PENDING_TASK_SUCCESS:
      return `Pending task is now archived`;

    case ARCHIVE_SCHEDULED_TASK_SUCCESS:
      return `Scheduled task is now archived`;

    case ARCHIVE_RETRY_TASK_SUCCESS:
      return `Retry task is now archived`;

    case ARCHIVE_AGGREGATING_TASK_SUCCESS:
      return `Aggregating task is now archived`;

    case DELETE_PENDING_TASK_SUCCESS:
      return `Pending task deleted`;

    case DELETE_SCHEDULED_TASK_SUCCESS:
      return `Scheduled task deleted`;

    case DELETE_AGGREGATING_TASK_SUCCESS:
      return `Aggregating task deleted`;

    case BATCH_RUN_SCHEDULED_TASKS_SUCCESS: {
      const n = a.payload.pending_ids.length;
      return `${n} scheduled ${n === 1 ? "task is" : "tasks are"} now pending`;
    }

    case BATCH_RUN_AGGREGATING_TASKS_SUCCESS: {
      const n = a.payload.pending_ids.length;
      return `${n} aggregating ${
        n === 1 ? "task is" : "tasks are"
      } now pending`;
    }

    case BATCH_ARCHIVE_AGGREGATING_TASKS_SUCCESS: {
      const n = a.payload.archived_ids.length;
      return `${n} aggregating ${
        n === 1 ? "task is" : "tasks are"
      } now archived`;
    }

    case BATCH_DELETE_AGGREGATING_TASKS_SUCCESS: {
      const n = a.payload.deleted_ids.length;
      return `${n} aggregating ${n === 1 ? "task" : "tasks"} deleted`;
    }

    case BATCH_ARCHIVE_PENDING_TASKS_SUCCESS: {
      const n = a.payload.archived_ids.length;
      return `${n} pending ${n === 1 ? "task is" : "tasks are"} now archived`;
    }

    case BATCH_DELETE_PENDING_TASKS_SUCCESS: {
      const n = a.payload.deleted_ids.length;
      return `${n} pending ${n === 1 ? "task" : "tasks"} deleted`;
    }

    case BATCH_ARCHIVE_SCHEDULED_TASKS_SUCCESS: {
      const n = a.payload.archived_ids.length;
      return `${n} scheduled ${n === 1 ? "task is" : "tasks are"} now archived`;
    }

    case BATCH_DELETE_SCHEDULED_TASKS_SUCCESS: {
      const n = a.payload.deleted_ids.length;
      return `${n} scheduled ${n === 1 ? "task" : "tasks"} deleted`;
    }

    case ARCHIVE_ALL_PENDING_TASKS_SUCCESS:
      return "All pending tasks are now archived";

    case DELETE_ALL_PENDING_TASKS_SUCCESS:
      return "All pending tasks deleted";

    case RUN_ALL_AGGREGATING_TASKS_SUCCESS:
      return `All tasks in group ${a.group}  are now pending`;

    case ARCHIVE_ALL_AGGREGATING_TASKS_SUCCESS:
      return `All tasks in group ${a.group} are now archived`;

    case DELETE_ALL_AGGREGATING_TASKS_SUCCESS:
      return `All tasks in group ${a.group} deleted`;

    case RUN_ALL_SCHEDULED_TASKS_SUCCESS:
      return "All scheduled tasks are now pending";

    case ARCHIVE_ALL_SCHEDULED_TASKS_SUCCESS:
      return "All scheduled tasks are now archived";

    case DELETE_ALL_SCHEDULED_TASKS_SUCCESS:
      return "All scheduled tasks deleted";

    case DELETE_RETRY_TASK_SUCCESS:
      return `Retry task deleted`;

    case BATCH_RUN_RETRY_TASKS_SUCCESS: {
      const n = a.payload.pending_ids.length;
      return `${n} retry ${n === 1 ? "task is" : "tasks are"} now pending`;
    }

    case BATCH_ARCHIVE_RETRY_TASKS_SUCCESS: {
      const n = a.payload.archived_ids.length;
      return `${n} retry ${n === 1 ? "task is" : "tasks are"} now archived`;
    }

    case BATCH_DELETE_RETRY_TASKS_SUCCESS: {
      const n = a.payload.deleted_ids.length;
      return `${n} retry ${n === 1 ? "task" : "tasks"} deleted`;
    }

    case RUN_ALL_RETRY_TASKS_SUCCESS:
      return "All retry tasks are now pending";

    case ARCHIVE_ALL_RETRY_TASKS_SUCCESS:
      return "All retry tasks are now archived";

    case DELETE_ALL_RETRY_TASKS_SUCCESS:
      return "All retry tasks deleted";

    case DELETE_ARCHIVED_TASK_SUCCESS:
      return `Archived task deleted`;

    case BATCH_RUN_ARCHIVED_TASKS_SUCCESS: {
      const n = a.payload.pending_ids.length;
      return `${n} archived ${n === 1 ? "task is" : "tasks are"} now pending`;
    }

    case BATCH_DELETE_ARCHIVED_TASKS_SUCCESS: {
      const n = a.payload.deleted_ids.length;
      return `${n} archived ${n === 1 ? "task" : "tasks"} deleted`;
    }

    case RUN_ALL_ARCHIVED_TASKS_SUCCESS:
      return "All archived tasks are now pending";

    case DELETE_ALL_ARCHIVED_TASKS_SUCCESS:
      return "All archived tasks deleted";

    case DELETE_COMPLETED_TASK_SUCCESS:
      return `Completed task deleted`;

    case DELETE_ALL_COMPLETED_TASKS_SUCCESS:
      return "All completed tasks deleted";

    case BATCH_DELETE_COMPLETED_TASKS_SUCCESS: {
      const n = a.payload.deleted_ids.length;
      return `${n} completed ${n === 1 ? "task" : "tasks"} deleted`;
    }

    default:
      return undefined;
  }
}

// ReduxNotifications shows the message of every task action that a Redux
// thunk dispatches through NotificationsProvider. It renders nothing; App
// mounts it once, inside NotificationsProvider.
export function ReduxNotifications() {
  const notify = useNotify();
  useEffect(
    () =>
      listenerMiddleware.startListening({
        predicate: () => true,
        effect: (action) => {
          const message = taskActionNotification(action);
          if (message !== undefined) {
            notify(message);
          }
        },
      }),
    [notify]
  );
  return null;
}

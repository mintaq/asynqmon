import { act, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { describe, expect, it } from "vitest";
import * as t from "./actions/tasksActions";
import store from "./store";
import { NotificationsProvider } from "./notifications";
import {
  ReduxNotifications,
  taskActionNotification,
} from "./reduxNotifications";

const q = "default";
const ids = (n: number) => Array.from({ length: n }, (_, i) => `id${i}`);
const deleted = (n: number) => ({ deleted_ids: ids(n), failed_ids: [] });
const pending = (n: number) => ({ pending_ids: ids(n), error_ids: [] });
const archived = (n: number) => ({ archived_ids: ids(n), error_ids: [] });

// Every message the Redux snackbar reducer showed before #21, copied from
// reducers/snackbarReducer.ts as the expected text.
const cases: [string, object, string][] = [
  [t.BATCH_CANCEL_ACTIVE_TASKS_SUCCESS, { payload: { canceled_ids: ids(1), error_ids: [] } }, "Cancelation signal sent to 1 task"],
  [t.BATCH_CANCEL_ACTIVE_TASKS_SUCCESS, { payload: { canceled_ids: ids(3), error_ids: [] } }, "Cancelation signal sent to 3 tasks"],
  [t.CANCEL_ALL_ACTIVE_TASKS_SUCCESS, {}, "Cancelation signal sent to all tasks in default queue"],
  [t.RUN_SCHEDULED_TASK_SUCCESS, {}, "Scheduled task is now pending"],
  [t.RUN_RETRY_TASK_SUCCESS, {}, "Retry task is now pending"],
  [t.RUN_ARCHIVED_TASK_SUCCESS, {}, "Archived task is now pending"],
  [t.RUN_AGGREGATING_TASK_SUCCESS, {}, "Aggregating task is now pending"],
  [t.ARCHIVE_PENDING_TASK_SUCCESS, {}, "Pending task is now archived"],
  [t.ARCHIVE_SCHEDULED_TASK_SUCCESS, {}, "Scheduled task is now archived"],
  [t.ARCHIVE_RETRY_TASK_SUCCESS, {}, "Retry task is now archived"],
  [t.ARCHIVE_AGGREGATING_TASK_SUCCESS, {}, "Aggregating task is now archived"],
  [t.DELETE_PENDING_TASK_SUCCESS, {}, "Pending task deleted"],
  [t.DELETE_SCHEDULED_TASK_SUCCESS, {}, "Scheduled task deleted"],
  [t.DELETE_AGGREGATING_TASK_SUCCESS, {}, "Aggregating task deleted"],
  [t.DELETE_RETRY_TASK_SUCCESS, {}, "Retry task deleted"],
  [t.DELETE_ARCHIVED_TASK_SUCCESS, {}, "Archived task deleted"],
  [t.DELETE_COMPLETED_TASK_SUCCESS, {}, "Completed task deleted"],
  [t.BATCH_RUN_SCHEDULED_TASKS_SUCCESS, { payload: pending(1) }, "1 scheduled task is now pending"],
  [t.BATCH_RUN_SCHEDULED_TASKS_SUCCESS, { payload: pending(2) }, "2 scheduled tasks are now pending"],
  [t.BATCH_RUN_AGGREGATING_TASKS_SUCCESS, { payload: pending(2) }, "2 aggregating tasks are now pending"],
  [t.BATCH_RUN_RETRY_TASKS_SUCCESS, { payload: pending(1) }, "1 retry task is now pending"],
  [t.BATCH_RUN_ARCHIVED_TASKS_SUCCESS, { payload: pending(4) }, "4 archived tasks are now pending"],
  [t.BATCH_ARCHIVE_AGGREGATING_TASKS_SUCCESS, { payload: archived(1) }, "1 aggregating task is now archived"],
  [t.BATCH_ARCHIVE_PENDING_TASKS_SUCCESS, { payload: archived(2) }, "2 pending tasks are now archived"],
  [t.BATCH_ARCHIVE_SCHEDULED_TASKS_SUCCESS, { payload: archived(1) }, "1 scheduled task is now archived"],
  [t.BATCH_ARCHIVE_RETRY_TASKS_SUCCESS, { payload: archived(3) }, "3 retry tasks are now archived"],
  [t.BATCH_DELETE_AGGREGATING_TASKS_SUCCESS, { payload: deleted(1) }, "1 aggregating task deleted"],
  [t.BATCH_DELETE_PENDING_TASKS_SUCCESS, { payload: deleted(2) }, "2 pending tasks deleted"],
  [t.BATCH_DELETE_SCHEDULED_TASKS_SUCCESS, { payload: deleted(1) }, "1 scheduled task deleted"],
  [t.BATCH_DELETE_RETRY_TASKS_SUCCESS, { payload: deleted(5) }, "5 retry tasks deleted"],
  [t.BATCH_DELETE_ARCHIVED_TASKS_SUCCESS, { payload: deleted(1) }, "1 archived task deleted"],
  [t.BATCH_DELETE_COMPLETED_TASKS_SUCCESS, { payload: deleted(2) }, "2 completed tasks deleted"],
  [t.ARCHIVE_ALL_PENDING_TASKS_SUCCESS, {}, "All pending tasks are now archived"],
  [t.DELETE_ALL_PENDING_TASKS_SUCCESS, {}, "All pending tasks deleted"],
  // The double space is upstream v0.7.2's text, kept as it was.
  [t.RUN_ALL_AGGREGATING_TASKS_SUCCESS, { group: "g1" }, "All tasks in group g1  are now pending"],
  [t.ARCHIVE_ALL_AGGREGATING_TASKS_SUCCESS, { group: "g1" }, "All tasks in group g1 are now archived"],
  [t.DELETE_ALL_AGGREGATING_TASKS_SUCCESS, { group: "g1" }, "All tasks in group g1 deleted"],
  [t.RUN_ALL_SCHEDULED_TASKS_SUCCESS, {}, "All scheduled tasks are now pending"],
  [t.ARCHIVE_ALL_SCHEDULED_TASKS_SUCCESS, {}, "All scheduled tasks are now archived"],
  [t.DELETE_ALL_SCHEDULED_TASKS_SUCCESS, {}, "All scheduled tasks deleted"],
  [t.RUN_ALL_RETRY_TASKS_SUCCESS, {}, "All retry tasks are now pending"],
  [t.ARCHIVE_ALL_RETRY_TASKS_SUCCESS, {}, "All retry tasks are now archived"],
  [t.DELETE_ALL_RETRY_TASKS_SUCCESS, {}, "All retry tasks deleted"],
  [t.RUN_ALL_ARCHIVED_TASKS_SUCCESS, {}, "All archived tasks are now pending"],
  [t.DELETE_ALL_ARCHIVED_TASKS_SUCCESS, {}, "All archived tasks deleted"],
  [t.DELETE_ALL_COMPLETED_TASKS_SUCCESS, {}, "All completed tasks deleted"],
];

describe("taskActionNotification", () => {
  it.each(cases)("%s %j -> %s", (type, rest, message) => {
    expect(taskActionNotification({ type, queue: q, ...rest })).toBe(message);
  });

  it("has no message for other actions", () => {
    expect(taskActionNotification({ type: t.LIST_PENDING_TASKS_SUCCESS })).toBeUndefined();
    expect(taskActionNotification({ type: t.DELETE_PENDING_TASK_ERROR })).toBeUndefined();
  });
});

describe("ReduxNotifications", () => {
  it("shows the message of a task action dispatched to the store", () => {
    render(
      <Provider store={store}>
        <NotificationsProvider>
          <ReduxNotifications />
        </NotificationsProvider>
      </Provider>
    );
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => {
      store.dispatch({
        type: t.DELETE_ALL_RETRY_TASKS_SUCCESS,
        queue: q,
        deleted: 3,
      });
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "All retry tasks deleted"
    );
  });
});

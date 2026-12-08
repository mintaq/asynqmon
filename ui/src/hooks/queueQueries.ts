// Queries of the queue list (every screen that reads it) and of the queue page
// (#23): one page of a state's task list, and the aggregation groups. The
// queue page's queries poll at the Settings interval.
//
// Task actions refresh these through invalidateQueue(qname) (queryClient.ts),
// which reaches every key here: the task pages and groups sit under
// ["queues", qname], and the queue list is ["queues"].

import { useQuery } from "@tanstack/react-query";
import {
  listActiveTasks,
  listAggregatingTasks,
  listArchivedTasks,
  listCompletedTasks,
  listGroups,
  listPendingTasks,
  listQueues,
  ListQueuesResponse,
  listRetryTasks,
  listScheduledTasks,
  ListTasksResponse,
  PaginationOptions,
} from "../api";
import { queryKeys } from "../queryKeys";
import { TaskState } from "../types/taskState";
import { usePollIntervalMs } from ".";

// useQueueList is the one query of the queue list; the hooks below only
// reshape it with select. Every screen shares the cache entry (one request
// per poll, however many read it), and invalidateQueue refetches it after
// every task and queue action, so the counts follow.
function useQueueList<T>(
  poll: boolean,
  select: (data: ListQueuesResponse) => T
) {
  const pollIntervalMs = usePollIntervalMs();
  return useQuery({
    queryKey: queryKeys.queues(),
    queryFn: listQueues,
    refetchInterval: poll ? pollIntervalMs : false,
    select,
  });
}

const whole = (data: ListQueuesResponse) => data;
const names = (data: ListQueuesResponse) => data.queues.map((q) => q.queue);

// useQueues is the polled queue list: the Dashboard's table and charts.
export function useQueues() {
  return useQueueList(true, whole);
}

// useQueueInfo is one queue's current stats from the polled queue list (the
// queue page's banner and tab counts), or undefined until the list arrives
// (or if the queue is not in it).
export function useQueueInfo(qname: string) {
  return useQueueList(true, (data) =>
    data.queues.find((q) => q.queue === qname)
  );
}

// useQueueNames is the queue names, for a breadcrumb menu or a queue filter.
// With poll false it is fetched once on mount, as v0.7.2 did for the queue
// page and task page breadcrumbs and the metrics filter; it still follows
// any refetch of the list made elsewhere (another observer's poll, an
// invalidateQueue).
export function useQueueNames({ poll }: { poll: boolean }) {
  return useQueueList(poll, names);
}

const listFns: Record<
  Exclude<TaskState, "aggregating">,
  (qname: string, pageOpts: PaginationOptions) => Promise<ListTasksResponse>
> = {
  active: listActiveTasks,
  pending: listPendingTasks,
  scheduled: listScheduledTasks,
  retry: listRetryTasks,
  archived: listArchivedTasks,
  completed: listCompletedTasks,
};

// useTasksPage is one page of a state's task list; for "aggregating", of the
// given group's. While another page (or page size) of the same list loads, it
// keeps returning the previous one, so the table never flashes empty. A
// different list (another queue, state or group) starts with no data: its
// rows must never show under the new list's count, nor be acted on there.
export function useTasksPage(
  qname: string,
  state: TaskState,
  pageOpts: PaginationOptions,
  group = ""
) {
  const pollIntervalMs = usePollIntervalMs();
  const queryKey =
    state === "aggregating"
      ? queryKeys.aggregatingTasksPage(qname, group, pageOpts)
      : queryKeys.tasksPage(qname, state, pageOpts);
  return useQuery<ListTasksResponse>({
    queryKey,
    queryFn: () =>
      state === "aggregating"
        ? listAggregatingTasks(qname, group, pageOpts)
        : listFns[state](qname, pageOpts),
    refetchInterval: pollIntervalMs,
    placeholderData: (previousData, previousQuery) =>
      previousQuery && sameList(previousQuery.queryKey, queryKey)
        ? previousData
        : undefined,
  });
}

// sameList tells whether two task page keys belong to the same list, that is
// differ only in their last element, the page options (queryKeys.ts).
function sameList(a: readonly unknown[], b: readonly unknown[]): boolean {
  return JSON.stringify(a.slice(0, -1)) === JSON.stringify(b.slice(0, -1));
}

// useGroups is the queue's aggregation groups, for the aggregating tab.
export function useGroups(qname: string) {
  const pollIntervalMs = usePollIntervalMs();
  return useQuery({
    queryKey: queryKeys.groups(qname),
    queryFn: () => listGroups(qname),
    refetchInterval: pollIntervalMs,
  });
}

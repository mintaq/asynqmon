// Queries of the queue page (#23): the queue list (banner, tab counts,
// breadcrumb), one page of a state's task list, and the aggregation groups.
// Every one polls at the Settings interval.
//
// Task actions refresh these through invalidateQueue(qname) (queryClient.ts),
// which reaches every key here: the task pages and groups sit under
// ["queues", qname], and the queue list is ["queues"].

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  listActiveTasks,
  listAggregatingTasks,
  listArchivedTasks,
  listCompletedTasks,
  listGroups,
  listPendingTasks,
  listQueues,
  listRetryTasks,
  listScheduledTasks,
  ListTasksResponse,
  PaginationOptions,
} from "../api";
import { queryKeys } from "../queryKeys";
import { TaskState } from "../types/taskState";
import { usePollIntervalMs } from ".";

// useQueues is the queue list. The banner, the tab counts and the breadcrumb
// share it (one request per poll), and invalidateQueue refetches it after
// every task action, so the counts follow the list.
export function useQueues() {
  const pollIntervalMs = usePollIntervalMs();
  return useQuery({
    queryKey: queryKeys.queues(),
    queryFn: listQueues,
    refetchInterval: pollIntervalMs,
  });
}

// useQueueInfo is one queue's current stats from the queue list, or
// undefined until the list arrives (or if the queue is not in it).
export function useQueueInfo(qname: string) {
  const pollIntervalMs = usePollIntervalMs();
  return useQuery({
    queryKey: queryKeys.queues(),
    queryFn: listQueues,
    refetchInterval: pollIntervalMs,
    select: (data) => data.queues.find((q) => q.queue === qname),
  });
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
// given group's. While another page (or page size, or group) loads, it keeps
// returning the previous one, so the table never flashes empty.
export function useTasksPage(
  qname: string,
  state: TaskState,
  pageOpts: PaginationOptions,
  group = ""
) {
  const pollIntervalMs = usePollIntervalMs();
  return useQuery<ListTasksResponse>({
    queryKey:
      state === "aggregating"
        ? queryKeys.aggregatingTasksPage(qname, group, pageOpts)
        : queryKeys.tasksPage(qname, state, pageOpts),
    queryFn: () =>
      state === "aggregating"
        ? listAggregatingTasks(qname, group, pageOpts)
        : listFns[state](qname, pageOpts),
    refetchInterval: pollIntervalMs,
    placeholderData: keepPreviousData,
  });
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

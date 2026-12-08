// Query key factory (#5, #20).
//
// Every useQuery, and every invalidateQueries after a mutation, builds its key
// here. No key is written inline in a view, so the hierarchy below is the only
// place that decides what a prefix invalidation reaches.
//
// Hierarchy agreed in #5, outermost first:
//
//   queues                     the queue list (dashboard)
//   └─ queue (qname)           one queue; a mutation on it invalidates this
//      │                       prefix, ["queues", qname], and nothing wider
//      ├─ tasks (state, page)  one page of one state's task list
//      │                       (pending, active, scheduled, retry, archived,
//      │                       completed, aggregating)
//      ├─ task (taskId)        task details
//      └─ groups               aggregation groups of the queue
//   servers
//   schedulers                 scheduler entries (and their enqueue events)
//   redis                      redis_info
//   metrics                    Prometheus metrics for a time window and queues
//
// Rules a key must follow for prefix matching to work:
// - A child key starts with its parent's key: queue(q) = [...queues(), q].
// - Keys are arrays ending `as const`, so useQuery infers a literal tuple.
// - Variable parts that are not part of the hierarchy (page, pageSize, the
//   metrics window) go last, as one object, so they never split a prefix.
//
// - Nothing but a queue name follows "queues" directly, or a queue with that
//   name would share its prefix. That is why the daily stats are queueStats,
//   not ["queues", "stats"].

import { PaginationOptions } from "./api";

export type TaskState =
  | "active"
  | "pending"
  | "scheduled"
  | "retry"
  | "archived"
  | "completed"
  | "aggregating";

const queues = () => ["queues"] as const;
const queue = (qname: string) => [...queues(), qname] as const;
const tasks = (qname: string, state: TaskState) =>
  [...queue(qname), "tasks", state] as const;
const schedulers = () => ["schedulers"] as const;

export const queryKeys = {
  // The queue list; also the prefix of every per-queue key.
  queues,
  // Prefix only: a mutation on qname invalidates this.
  queue,
  // Prefix only: every page of one state's list.
  tasks,
  tasksPage: (qname: string, state: TaskState, pageOpts: PaginationOptions) =>
    [...tasks(qname, state), pageOpts] as const,
  aggregatingTasksPage: (
    qname: string,
    gname: string,
    pageOpts: PaginationOptions
  ) => [...tasks(qname, "aggregating"), gname, pageOpts] as const,
  task: (qname: string, taskId: string) =>
    [...queue(qname), "task", taskId] as const,
  groups: (qname: string) => [...queue(qname), "groups"] as const,
  // Daily processed/failed counts for every queue (/queue_stats).
  queueStats: () => ["queueStats"] as const,
  servers: () => ["servers"] as const,
  schedulers,
  schedulerEnqueueEvents: (entryId: string) =>
    [...schedulers(), entryId, "events"] as const,
  redis: () => ["redis"] as const,
  metrics: (endTime: number, duration: number, queueNames: string[]) =>
    ["metrics", { endTime, duration, queueNames }] as const,
};

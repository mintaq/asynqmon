export type TaskState =
  | "active"
  | "pending"
  | "aggregating"
  | "scheduled"
  | "retry"
  | "archived"
  | "completed";

// Every task state, in the order the UI lists them (tabs, distribution
// bars, legends).
export const taskStates: TaskState[] = [
  "active",
  "pending",
  "aggregating",
  "scheduled",
  "retry",
  "archived",
  "completed",
];

export const taskStateLabel: Record<TaskState, string> = {
  active: "Active",
  pending: "Pending",
  aggregating: "Aggregating",
  scheduled: "Scheduled",
  retry: "Retry",
  archived: "Archived",
  completed: "Completed",
};

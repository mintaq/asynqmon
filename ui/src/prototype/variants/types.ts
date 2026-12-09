// PROTOTYPE (#29), throwaway: what each variant exports.
import { FC, ReactNode } from "react";

export interface Variant {
  name: string;
  // The variant's own app frame (navigation, header). Each variant owns its
  // layout: no shared shell.
  Shell: FC<{ children: ReactNode }>;
  Dashboard: FC; // route "/"
  Tasks: FC; // route "/queues/:qname" (?status=)
  TaskDetails: FC; // route "/queues/:qname/tasks/:taskId"
}

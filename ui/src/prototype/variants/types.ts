// PROTOTYPE (#29), throwaway: what each variant exports. Scope: the whole UI
// (#29, updated): shell, snackbar, confirm dialog, and every route.
import { FC, ReactNode } from "react";

export interface ToastProps {
  message: string;
  onClose: () => void;
}

export interface ConfirmProps {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string; // e.g. "Delete"
  destructive: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export interface Variant {
  name: string;
  // The variant's own app frame (navigation, header). Each variant owns its
  // layout: no shared shell.
  Shell: FC<{ children: ReactNode }>;
  // The snackbar (shown by useStubAction / useToast; one at a time, auto-hides
  // after 6s; the variant positions it) and the confirmation dialog (opened by
  // useConfirm()). Both are rendered by PrototypeApp around the Shell.
  Toast: FC<ToastProps>;
  ConfirmDialog: FC<ConfirmProps>;
  Dashboard: FC; // "/"
  Tasks: FC; // "/queues/:qname" (?status=)
  TaskDetails: FC; // "/queues/:qname/tasks/:taskId"
  Servers: FC; // "/servers"
  Schedulers: FC; // "/schedulers", with each entry's enqueue history
  Redis: FC; // "/redis"
  Metrics: FC; // "/q/metrics" (?end=&duration=)
  Settings: FC; // "/settings"
  NotFound: FC; // any other path
}

// Queue actions: pause, resume and delete, from the Dashboard's queue table
// and the queue page's header. One TanStack Query mutation with no
// optimistic update: once a request succeeds it notifies (`Queue "x"
// paused`) and invalidateQueue(qname) refetches the queue list; a failure
// notifies `Could not pause queue "x": <server message>` as an error.

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { deleteQueue, pauseQueue, resumeQueue } from "../api";
import { useNotify } from "../notifications";
import { invalidateQueue } from "../queryClient";
import { logRequestError, toErrorString } from "../utils";

type QueueAction = "pause" | "resume" | "delete";

const queueActions: Record<
  QueueAction,
  { run: (qname: string) => Promise<void>; done: string }
> = {
  pause: { run: pauseQueue, done: "paused" },
  resume: { run: resumeQueue, done: "resumed" },
  delete: { run: deleteQueue, done: "deleted" },
};

// useQueueActions runs pause, resume and delete on a queue. pendingQueues
// lists the queues with a request in flight, from the click until the queue
// list has been refetched, so their buttons can't fire twice and never show
// the old state as clickable.
export function useQueueActions() {
  const notify = useNotify();
  const [pendingQueues, setPendingQueues] = useState<string[]>([]);
  const mutation = useMutation({
    mutationFn: ({ action, qname }: { action: QueueAction; qname: string }) =>
      queueActions[action].run(qname),
    onMutate: ({ qname }) => {
      setPendingQueues((qs) => [...qs, qname]);
    },
    onSuccess: (_data, { action, qname }) => {
      notify(`Queue "${qname}" ${queueActions[action].done}`);
      // Returned, so the queue stays pending until the list shows the change.
      return invalidateQueue(qname);
    },
    onError: (error, { action, qname }) => {
      logRequestError(`${action} queue ${qname}`, error);
      notify(`Could not ${action} queue "${qname}": ${toErrorString(error)}`, {
        error: true,
      });
    },
    onSettled: (_data, _error, { qname }) => {
      setPendingQueues((qs) => qs.filter((q) => q !== qname));
    },
  });
  const run = (action: QueueAction) => (qname: string) => {
    if (pendingQueues.includes(qname)) return;
    mutation.mutate({ action, qname });
  };
  return {
    pendingQueues,
    pause: run("pause"),
    resume: run("resume"),
    remove: run("delete"),
  };
}

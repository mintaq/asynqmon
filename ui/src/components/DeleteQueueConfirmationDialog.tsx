import { useState } from "react";
import { Queue } from "../api";
import ConfirmDialog from "./shared/ConfirmDialog";
import Mono from "./shared/Mono";

interface Props {
  queue: Queue | null; // queue to delete
  // A pause, resume or delete request on the queue is in flight.
  requestPending: boolean;
  onClose: () => void;
  onDeleteClick: (qname: string) => void;
}

// A queue can be deleted only when empty: for a non-empty one the dialog
// only says so.
export default function DeleteQueueConfirmationDialog(props: Props) {
  const open = props.queue !== null;
  // The last queue asked about stays on screen while the dialog closes.
  const [lastQueue, setLastQueue] = useState(props.queue);
  if (props.queue !== null && props.queue !== lastQueue) {
    setLastQueue(props.queue);
  }
  const queue = props.queue ?? lastQueue;
  if (queue !== null && queue.size > 0) {
    return (
      <ConfirmDialog
        open={open}
        title={
          <>
            Queue <Mono>{queue.queue}</Mono> is not empty
          </>
        }
        confirmLabel="OK"
        cancelLabel={null}
        onConfirm={props.onClose}
        onCancel={props.onClose}
      >
        Empty the queue before deleting it.
      </ConfirmDialog>
    );
  }
  return (
    <ConfirmDialog
      open={open}
      title={
        <>
          Delete queue <Mono>{queue?.queue}</Mono>?
        </>
      }
      confirmLabel="Delete queue"
      destructive
      pending={props.requestPending}
      onConfirm={() => {
        if (!props.queue) return;
        props.onDeleteClick(props.queue.queue);
        props.onClose();
      }}
      onCancel={props.onClose}
    >
      The queue and its statistics are removed from Redis. This can't be
      undone.
    </ConfirmDialog>
  );
}

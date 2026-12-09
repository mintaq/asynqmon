// TaskActionButtons are the actions the task's state offers, in the task
// details header, in taskActionKinds' order. Delete asks through
// ConfirmDialog first; the others run at once, as on the queue page. The
// page hides them in read-only mode.
import { useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import ConfirmDialog from "../shared/ConfirmDialog";
import Mono from "../shared/Mono";
import { taskActionMeta } from "../taskActionMeta";
import { TaskActionKind, taskActionKinds } from "../../hooks/taskActions";
import { TaskState } from "../../types/taskState";

export default function TaskActionButtons({
  taskId,
  state,
  pendingKind,
  onAction,
}: {
  taskId: string;
  state: TaskState;
  // The action in flight, if any: it shows a spinner, and every button is
  // disabled until it ends.
  pendingKind?: TaskActionKind;
  onAction: (kind: TaskActionKind) => void;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const kinds = taskActionKinds(state);
  return (
    <Box sx={{ display: "flex", gap: 1 }}>
      {kinds.map((kind) => {
        const { label, Icon, destructive } = taskActionMeta[kind];
        return (
          <Button
            key={kind}
            variant="outlined"
            size="small"
            color={destructive ? "error" : "inherit"}
            disabled={pendingKind !== undefined}
            startIcon={
              pendingKind === kind ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <Icon />
              )
            }
            onClick={() =>
              kind === "delete" ? setConfirmingDelete(true) : onAction(kind)
            }
            sx={destructive ? undefined : { borderColor: "divider" }}
          >
            {label}
          </Button>
        );
      })}
      <ConfirmDialog
        open={confirmingDelete}
        destructive
        title={
          <>
            Delete task <Mono>{taskId}</Mono>?
          </>
        }
        confirmLabel="Delete"
        onConfirm={() => {
          setConfirmingDelete(false);
          onAction("delete");
        }}
        onCancel={() => setConfirmingDelete(false)}
      >
        The task is removed from the queue. This can't be undone.
      </ConfirmDialog>
    </Box>
  );
}

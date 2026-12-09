// TaskActionButtons are the actions the task's state offers, in the task
// details header: Run, Archive, Cancel, Delete. Delete asks through
// ConfirmDialog first; the others run at once, as on the queue page. The
// page hides them in read-only mode.
import { useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";
import ConfirmDialog from "../shared/ConfirmDialog";
import Mono from "../shared/Mono";
import { TaskActionKind, taskActionKinds } from "../../hooks/taskActions";
import { TaskState } from "../../types/taskState";

// The header's order: the destructive actions last, on the right.
const order: TaskActionKind[] = ["run", "archive", "cancel", "delete"];

const meta: Record<
  TaskActionKind,
  { label: string; Icon: typeof DeleteOutlinedIcon; destructive: boolean }
> = {
  run: { label: "Run", Icon: PlayArrowOutlinedIcon, destructive: false },
  archive: { label: "Archive", Icon: ArchiveOutlinedIcon, destructive: false },
  cancel: { label: "Cancel", Icon: StopCircleOutlinedIcon, destructive: true },
  delete: { label: "Delete", Icon: DeleteOutlinedIcon, destructive: true },
};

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
  const kinds = order.filter((k) => taskActionKinds(state).includes(k));
  return (
    <Box sx={{ display: "flex", gap: 1 }}>
      {kinds.map((kind) => {
        const { label, Icon, destructive } = meta[kind];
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

// TaskActionButtons are the actions the task's state offers, in the task
// details header: Run, Archive, Cancel, Delete. Delete and Cancel ask
// through ConfirmDialog first. The page hides them in read-only mode.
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

// What the confirmation of each destructive action says.
interface Confirmation {
  verb: string;
  body: string;
  confirm: string; // the confirm button
  keep: string; // the button that leaves the task alone
}
const confirmation: Partial<Record<TaskActionKind, Confirmation>> = {
  delete: {
    verb: "Delete",
    body: "The task is removed from the queue. This can't be undone.",
    confirm: "Delete",
    keep: "Cancel",
  },
  cancel: {
    verb: "Cancel",
    body: "A cancelation signal is sent to the worker processing the task.",
    confirm: "Cancel task",
    keep: "Keep running",
  },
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
  const [confirming, setConfirming] = useState<TaskActionKind | null>(null);
  const kinds = order.filter((k) => taskActionKinds(state).includes(k));
  const asked = confirming && confirmation[confirming];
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
              confirmation[kind] ? setConfirming(kind) : onAction(kind)
            }
            sx={destructive ? undefined : { borderColor: "divider" }}
          >
            {label}
          </Button>
        );
      })}
      {asked && confirming && (
        <ConfirmDialog
          open
          destructive
          title={
            <>
              {asked.verb} task <Mono>{taskId}</Mono>?
            </>
          }
          confirmLabel={asked.confirm}
          cancelLabel={asked.keep}
          onConfirm={() => {
            setConfirming(null);
            onAction(confirming);
          }}
          onCancel={() => setConfirming(null)}
        >
          {asked.body}
        </ConfirmDialog>
      )}
    </Box>
  );
}

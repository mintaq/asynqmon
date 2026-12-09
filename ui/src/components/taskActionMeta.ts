// How each task action looks wherever it is offered: the queue page's row
// buttons, selection bar and ⋯ menu (TasksTable), and the Task details
// header (TaskActionButtons).
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";
import { TaskActionKind } from "../hooks/taskActions";

// destructive actions are red (the row icons turn red on hover). Only a
// delete asks first, through ConfirmDialog.
export const taskActionMeta: Record<
  TaskActionKind,
  { label: string; Icon: typeof DeleteOutlineIcon; destructive: boolean }
> = {
  run: { label: "Run", Icon: PlayArrowOutlinedIcon, destructive: false },
  archive: { label: "Archive", Icon: ArchiveOutlinedIcon, destructive: false },
  delete: { label: "Delete", Icon: DeleteOutlineIcon, destructive: true },
  cancel: { label: "Cancel", Icon: StopCircleOutlinedIcon, destructive: true },
};

// ConfirmDialog asks before an action runs. Every delete (a task, the
// selected tasks, all tasks of a list, a queue) goes through it with
// destructive: it then focuses Cancel, so Enter never destroys, and its
// confirm button is red. Cancel, run and archive never ask. Put the queue or
// task name in the title in <Mono>.
import { ReactNode, useId } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import { iconSize } from "../../theme";

interface Props {
  open: boolean;
  title: ReactNode;
  children?: ReactNode; // the body
  confirmLabel: string;
  // null leaves only the confirm button: a notice ("Queue is not empty").
  cancelLabel?: string | null;
  destructive?: boolean;
  // The action is in flight: both buttons are disabled.
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  pending = false,
  onConfirm,
  onCancel,
}: Props) {
  const id = useId();
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      aria-labelledby={`${id}-title`}
      aria-describedby={children ? `${id}-body` : undefined}
      slotProps={{ paper: { sx: { width: 440, m: 2 } } }}
    >
      <Box sx={{ display: "flex", gap: 1.5, px: 2.5, pt: 2.25, pb: 2 }}>
        {destructive && (
          <Box
            aria-hidden="true"
            sx={{
              display: "grid",
              placeItems: "center",
              width: 30,
              height: 30,
              flexShrink: 0,
              borderRadius: 1,
              border: 1,
              borderColor: "error.main",
              color: "error.main",
            }}
          >
            <WarningAmberOutlinedIcon sx={{ fontSize: iconSize("md") }} />
          </Box>
        )}
        <Box sx={{ minWidth: 0 }}>
          <Box
            component="h2"
            id={`${id}-title`}
            sx={{ typography: "h3", m: 0, lineHeight: "30px" }}
          >
            {title}
          </Box>
          {children && (
            <Box
              id={`${id}-body`}
              sx={{ color: "text.secondary", mt: 0.25, lineHeight: 1.55 }}
            >
              {children}
            </Box>
          )}
        </Box>
      </Box>
      <Box
        sx={{
          display: "flex",
          justifyContent: "flex-end",
          gap: 1,
          px: 2.5,
          py: 1.5,
          borderTop: 1,
          borderColor: "divider",
          bgcolor: "background.sunken",
        }}
      >
        {cancelLabel !== null && (
          <Button
            variant="outlined"
            color="inherit"
            onClick={onCancel}
            disabled={pending}
            autoFocus={destructive}
            sx={{ borderColor: "divider", bgcolor: "background.paper" }}
          >
            {cancelLabel}
          </Button>
        )}
        <Button
          variant="contained"
          color={destructive ? "error" : "primary"}
          onClick={onConfirm}
          disabled={pending}
          autoFocus={!destructive || cancelLabel === null}
        >
          {confirmLabel}
        </Button>
      </Box>
    </Dialog>
  );
}

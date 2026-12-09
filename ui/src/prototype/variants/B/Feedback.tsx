// PROTOTYPE (#29), throwaway: variant B's snackbar and confirmation dialog.
// The toast sits bottom-right, over the end of the inspector pane and clear
// of the switcher bar; the dialog is a bordered sheet, no shadow, with the
// destructive button on the right.
import { ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import CloseIcon from "@mui/icons-material/Close";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { ConfirmProps, ToastProps } from "../types";
import { useConfirm, useProto, useStubAction } from "../../shared";

export function Toast({ message, onClose }: ToastProps) {
  const { tokens } = useProto();
  return (
    <Box
      role="status"
      sx={{
        position: "fixed",
        right: 16,
        bottom: 16,
        zIndex: 1400,
        maxWidth: 420,
        display: "flex",
        alignItems: "center",
        gap: 1,
        pl: 1.5,
        pr: 0.5,
        py: 0.75,
        fontSize: 13,
        // inverted, so it reads as transient against either mode's panes
        bgcolor: tokens.text,
        color: tokens.canvas,
        border: `1px solid ${tokens.text}`,
        borderRadius: "6px",
      }}
    >
      <Box sx={{ flex: 1 }}>{message}</Box>
      <IconButton size="small" onClick={onClose} sx={{ color: "inherit", opacity: 0.7 }}>
        <CloseIcon sx={{ fontSize: 16 }} />
      </IconButton>
    </Box>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  destructive,
  onConfirm,
  onCancel,
}: ConfirmProps) {
  const { tokens } = useProto();
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      slotProps={{
        paper: {
          elevation: 0,
          sx: {
            width: 440,
            border: `1px solid ${tokens.borderStrong}`,
            borderRadius: "8px",
            bgcolor: tokens.surface,
          },
        },
      }}
    >
      <Box sx={{ p: 2.5, display: "flex", gap: 1.5 }}>
        {destructive && (
          <WarningAmberIcon sx={{ color: "error.main", fontSize: 20, mt: "1px" }} />
        )}
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ fontSize: 15, fontWeight: 600, mb: 0.75 }}>{title}</Box>
          <Box sx={{ fontSize: 13, color: tokens.textMuted, lineHeight: 1.55 }}>{body}</Box>
        </Box>
      </Box>
      <Box
        sx={{
          px: 2.5,
          py: 1.5,
          display: "flex",
          justifyContent: "flex-end",
          gap: 1,
          bgcolor: tokens.sunken,
          borderTop: `1px solid ${tokens.border}`,
        }}
      >
        <Button
          variant="outlined"
          color="inherit"
          onClick={onCancel}
          // destructive: Enter cancels, the safe default
          autoFocus={destructive}
          disableFocusRipple
          sx={{ borderColor: tokens.border, bgcolor: tokens.surface }}
        >
          Cancel
        </Button>
        <Button
          variant="contained"
          color={destructive ? "error" : "primary"}
          onClick={onConfirm}
          autoFocus={!destructive}
          disableFocusRipple
        >
          {confirmLabel}
        </Button>
      </Box>
    </Dialog>
  );
}

export interface Ask {
  title: string;
  body: ReactNode;
  confirmLabel: string;
}

// useGuarded returns stub handlers; with an `ask`, the stub runs only after
// the confirmation dialog says yes (every destructive action).
export function useGuarded() {
  const stub = useStubAction();
  const confirm = useConfirm();
  return (label: string, ask?: Ask) => () => {
    if (!ask) {
      stub(label)();
      return;
    }
    void confirm({ ...ask, destructive: true }).then((ok) => {
      if (ok) stub(label)();
    });
  };
}

// deleteQueueAsk: v0.7.2 refuses to delete a queue that still holds tasks.
export function deleteQueueAsk(qname: string, size: number): Ask {
  return {
    title: `Delete queue "${qname}"?`,
    body:
      size > 0
        ? `It still holds ${size.toLocaleString()} tasks. The server only deletes an empty queue, so empty it first; this can't be undone.`
        : "The queue is empty. Deleting it can't be undone.",
    confirmLabel: "Delete queue",
  };
}

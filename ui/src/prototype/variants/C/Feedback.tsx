// PROTOTYPE (#29), throwaway: variant C's snackbar and confirmation dialog.
// The toast is the same inverted bar as the batch-action bar, bottom-left so
// it never sits on the centred column's sticky bar (or the prototype switcher).
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import { keyframes } from "@mui/material/styles";
import CloseIcon from "@mui/icons-material/Close";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { ConfirmProps, ToastProps } from "../types";
import { useProto } from "../../shared";

const rise = keyframes`
  from { transform: translateY(16px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
`;

const focusRing = (c: string) => ({
  "&.Mui-focusVisible": { outline: `2px solid ${c}`, outlineOffset: "2px" },
});

export function Toast({ message, onClose }: ToastProps) {
  const { tokens } = useProto();
  return (
    <Box
      role="status"
      sx={{
        position: "fixed",
        left: 24,
        bottom: 24,
        zIndex: 1400,
        maxWidth: 420,
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        pl: 1.75,
        pr: 0.75,
        py: 0.75,
        minHeight: 40,
        borderRadius: "8px",
        border: 1,
        borderColor: tokens.borderStrong,
        bgcolor: "text.primary",
        color: "background.paper",
        fontSize: 13,
        animation: `${rise} 160ms ease-out`,
      }}
    >
      <Box sx={{ flex: 1 }}>{message}</Box>
      <IconButton size="small" onClick={onClose} sx={{ color: "inherit" }} aria-label="Dismiss">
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
      maxWidth={false}
      slotProps={{
        paper: {
          sx: {
            width: 440,
            borderRadius: "10px",
            border: 1,
            borderColor: tokens.borderStrong,
            boxShadow: "none",
            backgroundImage: "none",
          },
        },
      }}
    >
      <Box sx={{ p: 2.5, display: "flex", gap: 1.75 }}>
        {destructive && (
          <Box
            sx={{
              flexShrink: 0,
              width: 32,
              height: 32,
              borderRadius: "50%",
              display: "grid",
              placeItems: "center",
              color: "error.main",
              border: 1,
              borderColor: "error.main",
            }}
          >
            <WarningAmberIcon sx={{ fontSize: 18 }} />
          </Box>
        )}
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ fontSize: 15, fontWeight: 600, mb: 0.75 }}>{title}</Box>
          <Box sx={{ fontSize: 13, color: "text.secondary", lineHeight: 1.6 }}>{body}</Box>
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
          bgcolor: tokens.sunken,
        }}
      >
        <Button
          variant="outlined"
          color="inherit"
          sx={{ borderColor: "divider", ...focusRing(tokens.accent) }}
          onClick={onCancel}
          disableFocusRipple
          autoFocus={destructive}
        >
          Cancel
        </Button>
        <Button
          variant="contained"
          color={destructive ? "error" : "primary"}
          onClick={onConfirm}
          disableFocusRipple
          autoFocus={!destructive}
          sx={focusRing(tokens.accent)}
        >
          {confirmLabel}
        </Button>
      </Box>
    </Dialog>
  );
}

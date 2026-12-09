// PROTOTYPE (#29), throwaway: variant A's snackbar and confirm dialog, and
// useAct, the one way a variant A button runs a (stubbed) action.
import { ReactNode, useEffect, useId, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import CloseIcon from "@mui/icons-material/Close";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { ConfirmProps, ToastProps } from "../types";
import { monoFont, useConfirm, useProto, useStubAction, useToastMeta } from "../../shared";
import { protoTokens } from "../../theme";

// Toast: bottom-right of the content, clear of the switcher bar at the
// bottom centre. Inverted (text colour as background) so it reads as
// transient in both modes without a shadow. A success auto-hides after 4s
// (paused while hovered or focused); an error stays until dismissed and is
// announced as an alert.
export function Toast({ message, onClose }: ToastProps) {
  const { tokens, mode } = useProto();
  const { error, pause, resume } = useToastMeta();
  // The toast is inverted, so its red is the other mode's error colour.
  const errorOnToast = protoTokens(mode === "dark" ? "light" : "dark").error;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <Box
      role={error ? "alert" : "status"}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
      sx={{
        position: "fixed",
        right: 24,
        bottom: 24,
        zIndex: 1400,
        display: "flex",
        alignItems: "center",
        gap: 1.25,
        maxWidth: 440,
        minHeight: 40,
        pl: error ? 1.25 : 1.75,
        pr: 0.75,
        py: 0.75,
        borderRadius: "6px",
        bgcolor: tokens.text,
        color: tokens.surface,
        fontSize: 13,
        boxShadow: error ? `inset 3px 0 0 ${errorOnToast}` : "none",
        transform: shown ? "none" : "translateY(8px)",
        opacity: shown ? 1 : 0,
        transition: "opacity 120ms, transform 120ms",
      }}
    >
      {error && <ErrorOutlineIcon sx={{ fontSize: 17, color: errorOnToast, ml: 0.5, flexShrink: 0 }} />}
      <Box sx={{ flex: 1, lineHeight: 1.45 }}>{message}</Box>
      <IconButton
        size="small"
        onClick={onClose}
        aria-label="Dismiss"
        sx={{ color: "inherit", opacity: 0.75, p: 0.5, "&:hover": { opacity: 1 }, "&.Mui-focusVisible": { outline: `2px solid ${tokens.accent}` } }}
      >
        <CloseIcon sx={{ fontSize: 16 }} />
      </IconButton>
    </Box>
  );
}

// Backticked parts of a title are names (task IDs, queues): set in mono.
function withMono(title: string): ReactNode {
  return title.split("`").map((part, i) =>
    i % 2 ? (
      <Box key={i} component="span" sx={{ fontFamily: monoFont, fontSize: "0.93em" }}>
        {part}
      </Box>
    ) : (
      part
    )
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
  const id = useId();
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      slotProps={{
        paper: { variant: "outlined", sx: { width: 440, borderRadius: "8px", m: 2 } },
      }}
    >
      <Box sx={{ display: "flex", gap: 1.5, px: 2.5, pt: 2.25, pb: 2 }}>
        {destructive && (
          <Box
            aria-hidden
            sx={{
              display: "grid",
              placeItems: "center",
              width: 30,
              height: 30,
              flexShrink: 0,
              borderRadius: "6px",
              border: 1,
              borderColor: "error.main",
              color: "error.main",
            }}
          >
            <WarningAmberOutlinedIcon sx={{ fontSize: 17 }} />
          </Box>
        )}
        <Box sx={{ minWidth: 0 }}>
          <Box id={`${id}-title`} component="h2" sx={{ m: 0, fontSize: 15, fontWeight: 600, lineHeight: "30px" }}>
            {withMono(title)}
          </Box>
          <Box id={`${id}-body`} sx={{ fontSize: 13, color: "text.secondary", mt: 0.25, lineHeight: 1.55 }}>
            {body}
          </Box>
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
        {/* A destructive dialog focuses Cancel, so Enter never destroys. */}
        <Button
          variant="outlined"
          color="inherit"
          onClick={onCancel}
          autoFocus={destructive}
          disableRipple
          sx={{ borderColor: tokens.border, bgcolor: "background.paper" }}
        >
          Cancel
        </Button>
        <Button variant="contained" color={destructive ? "error" : "primary"} onClick={onConfirm} autoFocus={!destructive} disableRipple>
          {confirmLabel}
        </Button>
      </Box>
    </Dialog>
  );
}

// useAct returns act(label, confirm?): an onClick that, when confirm is given,
// asks first (destructive), then runs the stub.
export function useAct() {
  const stub = useStubAction();
  const ask = useConfirm();
  return (
    label: string,
    confirm?: { title: string; body: ReactNode; confirmLabel?: string }
  ) =>
    async () => {
      if (
        confirm &&
        !(await ask({
          title: confirm.title,
          body: confirm.body,
          confirmLabel: confirm.confirmLabel ?? "Delete",
          destructive: true,
        }))
      )
        return;
      stub(label)();
    };
}

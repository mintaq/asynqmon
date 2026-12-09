import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import Box from "@mui/material/Box";
import Snackbar, { SnackbarCloseReason } from "@mui/material/Snackbar";
import IconButton from "@mui/material/IconButton";
import CloseIcon from "@mui/icons-material/Close";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { iconSize } from "./theme";

export interface NotifyOptions {
  // An error stays until dismissed and is announced as an alert.
  error?: boolean;
}

type Notify = (message: string, options?: NotifyOptions) => void;

const NotifyContext = createContext<Notify | null>(null);

// How long a success stays on screen, counted while the pointer and the
// focus are elsewhere.
export const SUCCESS_HIDE_MS = 4000;

interface Notification {
  id: number;
  message: string;
  error: boolean;
}

// NotificationsProvider shows one message at a time in a snackbar at the
// bottom right: a new message replaces the one shown. A success hides after
// 4s, the count paused while it is hovered or focused (and restarted in
// full after). An error stays until dismissed.
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Notification | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const notify: Notify = useCallback((message, options) => {
    setShown((prev) => ({
      id: (prev?.id ?? 0) + 1,
      message,
      error: !!options?.error,
    }));
    setIsOpen(true);
  }, []);
  // The message stays set while closed, for a smooth exit transition.
  const close = () => setIsOpen(false);

  const hideAfterTimeout = isOpen && !!shown && !shown.error && !isPaused;
  const shownId = shown?.id;
  useEffect(() => {
    if (!hideAfterTimeout) return;
    const timer = setTimeout(() => setIsOpen(false), SUCCESS_HIDE_MS);
    return () => clearTimeout(timer);
  }, [hideAfterTimeout, shownId]);

  // Escape closes; a click elsewhere does not, or an error could be lost
  // unread.
  const handleClose = (_: unknown, reason: SnackbarCloseReason) => {
    if (reason === "escapeKeyDown") close();
  };

  const pause = () => setIsPaused(true);
  const resume = () => setIsPaused(false);
  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <Snackbar
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        open={isOpen}
        onClose={handleClose}
        slotProps={{ transition: { onExited: resume } }}
      >
        <Box
          role={shown?.error ? "alert" : "status"}
          onMouseEnter={pause}
          onMouseLeave={resume}
          onFocus={pause}
          onBlur={resume}
          sx={(theme) => ({
            display: "flex",
            alignItems: "center",
            gap: 1.25,
            maxWidth: 440,
            minHeight: 40,
            pl: shown?.error ? 1.25 : 1.75,
            pr: 0.75,
            py: 0.75,
            borderRadius: 1,
            bgcolor: theme.palette.inverse.background,
            color: theme.palette.inverse.text,
            boxShadow: shown?.error
              ? `inset 3px 0 0 ${theme.palette.inverse.error}`
              : "none",
          })}
        >
          {shown?.error && (
            <ErrorOutlineIcon
              sx={{
                fontSize: iconSize("md"),
                ml: 0.5,
                flexShrink: 0,
                color: (theme) => theme.palette.inverse.error,
              }}
            />
          )}
          <Box sx={{ flex: 1, lineHeight: 1.45 }}>{shown?.message}</Box>
          <IconButton
            size="small"
            aria-label="Dismiss"
            onClick={close}
            sx={{
              color: "inherit",
              opacity: 0.75,
              p: 0.5,
              "&:hover": { opacity: 1 },
            }}
          >
            <CloseIcon sx={{ fontSize: iconSize("sm") }} />
          </IconButton>
        </Box>
      </Snackbar>
    </NotifyContext.Provider>
  );
}

// useNotify returns the function that shows a message to the user, e.g. the
// result of a mutation: notify("Pending task deleted"), or for a failure
// notify("Could not delete pending task: ...", { error: true }).
export function useNotify(): Notify {
  const notify = useContext(NotifyContext);
  if (notify === null) {
    throw new Error("useNotify must be used inside <NotificationsProvider>");
  }
  return notify;
}

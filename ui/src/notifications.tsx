import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useState,
} from "react";
import Snackbar from "@mui/material/Snackbar";
import SnackbarContent from "@mui/material/SnackbarContent";
import IconButton from "@mui/material/IconButton";
import Slide, { SlideProps } from "@mui/material/Slide";
import CloseIcon from "@mui/icons-material/Close";

type Notify = (message: string) => void;

const NotifyContext = createContext<Notify | null>(null);

function SlideUpTransition(props: SlideProps) {
  return <Slide {...props} direction="up" />;
}

// NotificationsProvider shows one message at a time in a snackbar at the
// bottom left, the way the Redux snackbar slice did: a new message replaces
// the one shown, and it hides after six seconds or on close.
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const notify: Notify = useCallback((message) => {
    setMessage(message);
    setIsOpen(true);
  }, []);
  // The message stays set while closed, for a smooth exit transition.
  const close = () => setIsOpen(false);
  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <Snackbar
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        open={isOpen}
        autoHideDuration={6000}
        onClose={close}
        slots={{ transition: SlideUpTransition }}
      >
        <SnackbarContent
          message={message}
          sx={{ bgcolor: "grey.A400", color: "common.white" }}
          action={
            <IconButton
              size="small"
              aria-label="close"
              color="inherit"
              onClick={close}
            >
              <CloseIcon fontSize="small" sx={{ color: "grey.400" }} />
            </IconButton>
          }
        />
      </Snackbar>
    </NotifyContext.Provider>
  );
}

// useNotify returns the function that shows a message to the user, e.g. the
// result of a mutation: notify("Pending task deleted").
export function useNotify(): Notify {
  const notify = useContext(NotifyContext);
  if (notify === null) {
    throw new Error("useNotify must be used inside <NotificationsProvider>");
  }
  return notify;
}

import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { Queue } from "../api";

interface Props {
  queue: Queue | null; // queue to delete
  // A pause, resume or delete request on the queue is in flight.
  requestPending: boolean;
  onClose: () => void;
  onDeleteClick: (qname: string) => void;
}

// MUI v4 kept 8px between the title and the content; the new DialogContent
// removes its top padding after a title. The doubled class beats that rule.
const contentSx = { "&&": { pt: 1 } };

export default function DeleteQueueConfirmationDialog(props: Props) {
  const handleDeleteClick = () => {
    if (!props.queue) {
      return;
    }
    props.onDeleteClick(props.queue.queue);
    props.onClose();
  };
  return (
    <Dialog
      open={props.queue !== null}
      onClose={props.onClose}
      aria-labelledby="alert-dialog-title"
      aria-describedby="alert-dialog-description"
    >
      {props.queue !== null &&
        (props.queue.size > 0 ? (
          <>
            <DialogTitle id="alert-dialog-title">
              Queue is not empty
            </DialogTitle>
            <DialogContent sx={contentSx}>
              <DialogContentText id="alert-dialog-description">
                You are trying to delete a non-emtpy queue "{props.queue.queue}
                ". Please empty the queue first before deleting.
              </DialogContentText>
            </DialogContent>
            <DialogActions>
              <Button onClick={props.onClose} color="primary">
                OK
              </Button>
            </DialogActions>
          </>
        ) : (
          <>
            <DialogTitle id="alert-dialog-title">
              Are you sure you want to delete "{props.queue.queue}"?
            </DialogTitle>
            <DialogContent sx={contentSx}>
              <DialogContentText id="alert-dialog-description">
                You can't undo this action.
              </DialogContentText>
            </DialogContent>
            <DialogActions>
              <Button
                onClick={props.onClose}
                disabled={props.requestPending}
                color="primary"
              >
                Cancel
              </Button>
              <Button
                onClick={handleDeleteClick}
                disabled={props.requestPending}
                color="primary"
                autoFocus
              >
                Delete
              </Button>
            </DialogActions>
          </>
        ))}
    </Dialog>
  );
}

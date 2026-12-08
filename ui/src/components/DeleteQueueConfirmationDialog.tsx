import React from "react";
import { connect, ConnectedProps } from "react-redux";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { Queue } from "../api";
import { AppState } from "../store";
import { deleteQueueAsync } from "../actions/queuesActions";

interface Props {
  queue: Queue | null; // queue to delete
  onClose: () => void;
}

function mapStateToProps(state: AppState, ownProps: Props) {
  let requestPending = false;
  if (ownProps.queue !== null) {
    const q = state.queues.data.find((q) => q.name === ownProps.queue?.queue);
    if (q !== undefined) {
      requestPending = q.requestPending;
    }
  }
  return {
    requestPending,
  };
}

const connector = connect(mapStateToProps, { deleteQueueAsync });

type ReduxProps = ConnectedProps<typeof connector>;

// MUI v4 kept 8px between the title and the content; the new DialogContent
// removes its top padding after a title. The doubled class beats that rule.
const contentSx = { "&&": { pt: 1 } };

function DeleteQueueConfirmationDialog(props: Props & ReduxProps) {
  const handleDeleteClick = () => {
    if (!props.queue) {
      return;
    }
    props.deleteQueueAsync(props.queue.queue);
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

export default connector(DeleteQueueConfirmationDialog);

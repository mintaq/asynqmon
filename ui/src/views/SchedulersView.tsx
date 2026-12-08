import React from "react";
import { connect, ConnectedProps } from "react-redux";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import SchedulerEntriesTable from "../components/SchedulerEntriesTable";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import { AppState } from "../store";
import { listSchedulerEntriesAsync } from "../actions/schedulerEntriesActions";
import { usePolling } from "../hooks";

const paperSx = {
  p: 2,
  display: "flex",
  overflow: "auto",
  flexDirection: "column",
} as const;

function mapStateToProps(state: AppState) {
  return {
    loading: state.schedulerEntries.loading,
    error: state.schedulerEntries.error,
    entries: state.schedulerEntries.data,
    pollInterval: state.settings.pollInterval,
  };
}

const connector = connect(mapStateToProps, { listSchedulerEntriesAsync });

type Props = ConnectedProps<typeof connector>;

function SchedulersView(props: Props) {
  const { pollInterval, listSchedulerEntriesAsync } = props;

  usePolling(listSchedulerEntriesAsync, pollInterval);

  return (
    <Container maxWidth="lg" sx={{ pt: 4, pb: 4 }}>
      <Grid container spacing={3}>
        {props.error === "" ? (
          <Grid size={12}>
            <Paper sx={paperSx} variant="outlined">
              <Typography variant="h6" sx={{ pl: 2, mb: 1 }}>
                Scheduler Entries
              </Typography>
              <SchedulerEntriesTable entries={props.entries} />
            </Paper>
          </Grid>
        ) : (
          <Grid size={12}>
            <Alert severity="error">
              <AlertTitle>Error</AlertTitle>
              Could not retrieve scheduler entries live data —{" "}
              <strong>See the logs for details</strong>
            </Alert>
          </Grid>
        )}
      </Grid>
    </Container>
  );
}

export default connector(SchedulersView);

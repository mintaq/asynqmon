import { useQuery } from "@tanstack/react-query";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import SchedulerEntriesTable from "../components/SchedulerEntriesTable";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import { listSchedulerEntries } from "../api";
import { queryKeys } from "../queryKeys";
import { usePollIntervalMs } from "../hooks";

const paperSx = {
  p: 2,
  display: "flex",
  overflow: "auto",
  flexDirection: "column",
} as const;

export default function SchedulersView() {
  const pollIntervalMs = usePollIntervalMs();
  const { data, isError } = useQuery({
    queryKey: queryKeys.schedulers(),
    queryFn: listSchedulerEntries,
    refetchInterval: pollIntervalMs,
  });

  return (
    <Container maxWidth="lg" sx={{ pt: 4, pb: 4 }}>
      <Grid container spacing={3}>
        {!isError ? (
          <Grid size={12}>
            <Paper sx={paperSx} variant="outlined">
              <Typography variant="h6" sx={{ pl: 2, mb: 1 }}>
                Scheduler Entries
              </Typography>
              <SchedulerEntriesTable entries={data?.entries ?? []} />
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

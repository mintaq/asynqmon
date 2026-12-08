import React, { useEffect } from "react";
import { connect, ConnectedProps } from "react-redux";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import InfoIcon from "@mui/icons-material/Info";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import {
  listQueuesAsync,
  pauseQueueAsync,
  resumeQueueAsync,
  deleteQueueAsync,
} from "../actions/queuesActions";
import { listQueueStatsAsync } from "../actions/queueStatsActions";
import { dailyStatsKeyChange } from "../actions/settingsActions";
import { AppState } from "../store";
import QueueSizeChart from "../components/QueueSizeChart";
import ProcessedTasksChart from "../components/ProcessedTasksChart";
import QueuesOverviewTable from "../components/QueuesOverviewTable";
import Tooltip from "../components/Tooltip";
import SplitButton from "../components/SplitButton";
import { usePolling } from "../hooks";
import DailyStatsChart from "../components/DailyStatsChart";

const paperSx = {
  p: 2,
  display: "flex",
  overflow: "auto",
  flexDirection: "column",
} as const;

const chartHeaderSx = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  mb: 2,
} as const;

const chartHeaderTitleSx = { display: "flex", alignItems: "center" } as const;

const chartContainerSx = { width: "100%", height: "300px" } as const;

const infoIconSx = { ml: 1, color: "grey.500", cursor: "pointer" } as const;

const tooltipSectionSx = { mb: "4px" } as const;

function mapStateToProps(state: AppState) {
  return {
    loading: state.queues.loading,
    queues: state.queues.data.map((q) => ({
      ...q.currentStats,
      requestPending: q.requestPending,
    })),
    error: state.queues.error,
    pollInterval: state.settings.pollInterval,
    queueStats: state.queueStats.data,
    dailyStatsKey: state.settings.dailyStatsChartType,
  };
}

const mapDispatchToProps = {
  listQueuesAsync,
  pauseQueueAsync,
  resumeQueueAsync,
  deleteQueueAsync,
  listQueueStatsAsync,
  dailyStatsKeyChange,
};

const connector = connect(mapStateToProps, mapDispatchToProps);

type Props = ConnectedProps<typeof connector>;

export type DailyStatsKey = "today" | "last-7d" | "last-30d" | "last-90d";
export const defaultDailyStatsKey = "last-7d";

function DashboardView(props: Props) {
  const {
    pollInterval,
    listQueuesAsync,
    queues,
    listQueueStatsAsync,
    dailyStatsKey,
  } = props;

  usePolling(listQueuesAsync, pollInterval);

  // Refetch queue stats if a queue is added or deleted.
  const qnames = queues
    .map((q) => q.queue)
    .sort()
    .join(",");

  useEffect(() => {
    listQueueStatsAsync();
  }, [listQueueStatsAsync, qnames]);

  const processedStats = queues.map((q) => ({
    queue: q.queue,
    succeeded: q.processed - q.failed,
    failed: q.failed,
  }));

  return (
    <Container maxWidth="lg" sx={{ pt: 4, pb: 4 }}>
      <Grid container spacing={3}>
        {props.error.length > 0 && (
          <Grid size={12}>
            <Alert severity="error">
              <AlertTitle>Error</AlertTitle>
              Could not retrieve queues live data —{" "}
              <strong>See the logs for details</strong>
            </Alert>
          </Grid>
        )}
        <Grid size={6}>
          <Paper sx={paperSx} variant="outlined">
            <Box sx={chartHeaderSx}>
              <Box sx={chartHeaderTitleSx}>
                <Typography variant="h6">Queue Size</Typography>
                <Tooltip
                  title={
                    <div>
                      <Box sx={tooltipSectionSx}>
                        Total number of tasks in the queue
                      </Box>
                      <Box sx={tooltipSectionSx}>
                        <strong>Active</strong>: number of tasks currently being
                        processed
                      </Box>
                      <Box sx={tooltipSectionSx}>
                        <strong>Pending</strong>: number of tasks ready to be
                        processed
                      </Box>
                      <Box sx={tooltipSectionSx}>
                        <strong>Scheduled</strong>: number of tasks scheduled to
                        be processed in the future
                      </Box>
                      <Box sx={tooltipSectionSx}>
                        <strong>Retry</strong>: number of tasks scheduled to be
                        retried in the future
                      </Box>
                      <div>
                        <strong>Archived</strong>: number of tasks exhausted
                        their retries
                      </div>
                    </div>
                  }
                >
                  <InfoIcon fontSize="small" sx={infoIconSx} />
                </Tooltip>
              </Box>
            </Box>
            <Box sx={chartContainerSx}>
              <QueueSizeChart data={queues} />
            </Box>
          </Paper>
        </Grid>

        <Grid size={6}>
          <Paper sx={paperSx} variant="outlined">
            <Box sx={chartHeaderSx}>
              <Box sx={chartHeaderTitleSx}>
                <Typography variant="h6">Tasks Processed</Typography>
                <Tooltip
                  title={
                    <div>
                      <Box sx={tooltipSectionSx}>
                        Total number of tasks processed in a given day (UTC)
                      </Box>
                      <Box sx={tooltipSectionSx}>
                        <strong>Succeeded</strong>: number of tasks successfully
                        processed
                      </Box>
                      <div>
                        <strong>Failed</strong>: number of tasks failed to be
                        processed
                      </div>
                    </div>
                  }
                >
                  <InfoIcon fontSize="small" sx={infoIconSx} />
                </Tooltip>
              </Box>
              <div>
                <SplitButton
                  options={[
                    { label: "Today", key: "today" },
                    { label: "Last 7d", key: "last-7d" },
                    { label: "Last 30d", key: "last-30d" },
                    { label: "Last 90d", key: "last-90d" },
                  ]}
                  initialSelectedKey={dailyStatsKey}
                  onSelect={(key) =>
                    props.dailyStatsKeyChange(key as DailyStatsKey)
                  }
                />
              </div>
            </Box>
            <Box sx={chartContainerSx}>
              {dailyStatsKey === "today" && (
                <ProcessedTasksChart data={processedStats} />
              )}
              {dailyStatsKey === "last-7d" && (
                <DailyStatsChart data={props.queueStats} numDays={7} />
              )}
              {dailyStatsKey === "last-30d" && (
                <DailyStatsChart data={props.queueStats} numDays={30} />
              )}
              {dailyStatsKey === "last-90d" && (
                <DailyStatsChart data={props.queueStats} numDays={90} />
              )}
            </Box>
          </Paper>
        </Grid>

        <Grid size={12} sx={{ mb: 2 }}>
          <Paper sx={paperSx} variant="outlined">
            {/* TODO: Add loading indicator  */}
            <QueuesOverviewTable
              queues={queues}
              onPauseClick={props.pauseQueueAsync}
              onResumeClick={props.resumeQueueAsync}
              onDeleteClick={props.deleteQueueAsync}
            />
          </Paper>
        </Grid>
      </Grid>
    </Container>
  );
}

export default connector(DashboardView);

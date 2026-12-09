import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import InfoIcon from "@mui/icons-material/Info";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import {
  DailyStat,
  deleteQueue,
  listQueueStats,
  Queue,
  pauseQueue,
  resumeQueue,
} from "../api";
import { queryKeys } from "../queryKeys";
import { invalidateQueue } from "../queryClient";
import { useNotify } from "../notifications";
import { logRequestError, toErrorString } from "../utils";
import { DailyStatsKey, useSettings, useUpdateSettings } from "../settings";
import QueueSizeChart from "../components/QueueSizeChart";
import ProcessedTasksChart from "../components/ProcessedTasksChart";
import QueuesOverviewTable from "../components/QueuesOverviewTable";
import Tooltip from "../components/Tooltip";
import SplitButton from "../components/SplitButton";
import { useQueues } from "../hooks/queueQueries";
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

// useRefetchOnChange calls refetch whenever value changes, except when it is
// first defined (the query has just fetched on mount).
function useRefetchOnChange(value: string | undefined, refetch: () => void) {
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current === value) return;
    const isFirst = previous.current === undefined;
    previous.current = value;
    if (!isFirst) refetch();
  }, [value, refetch]);
}

// withTodayFrom returns the daily stats with today's processed and failed
// counts taken from the queue list, which is fresher: it polls, the daily
// stats don't. v0.7.2 did the same on each poll.
function withTodayFrom(
  queues: Queue[],
  stats: { [qname: string]: DailyStat[] }
): { [qname: string]: DailyStat[] } {
  const merged = { ...stats };
  for (const q of queues) {
    const days = merged[q.queue];
    if (!days) continue;
    merged[q.queue] = days.map((stat) =>
      isSameUTCDate(stat.date, q.timestamp)
        ? { ...stat, processed: q.processed, failed: q.failed }
        : stat
    );
  }
  return merged;
}

function isSameUTCDate(ts1: string, ts2: string): boolean {
  const d1 = new Date(ts1);
  const d2 = new Date(ts2);
  return (
    d1.getUTCDate() === d2.getUTCDate() &&
    d1.getUTCMonth() === d2.getUTCMonth() &&
    d1.getUTCFullYear() === d2.getUTCFullYear()
  );
}

type QueueAction = "pause" | "resume" | "delete";

const queueActions: Record<
  QueueAction,
  { run: (qname: string) => Promise<void>; done: string }
> = {
  pause: { run: pauseQueue, done: "paused" },
  resume: { run: resumeQueue, done: "resumed" },
  delete: { run: deleteQueue, done: "deleted" },
};

// useQueueActions runs pause, resume and delete on a queue. pendingQueues
// lists the queues with a request in flight, from the click until the queue
// list has been refetched, so their buttons can't fire twice.
function useQueueActions() {
  const notify = useNotify();
  const [pendingQueues, setPendingQueues] = useState<string[]>([]);
  const mutation = useMutation({
    mutationFn: ({ action, qname }: { action: QueueAction; qname: string }) =>
      queueActions[action].run(qname),
    onMutate: ({ qname }) => {
      setPendingQueues((qs) => [...qs, qname]);
    },
    onSuccess: (_data, { action, qname }) => {
      notify(`Queue "${qname}" ${queueActions[action].done}`);
      // Returned, so the queue stays pending until the list shows the change.
      return invalidateQueue(qname);
    },
    onError: (error, { action, qname }) => {
      logRequestError(`${action} queue ${qname}`, error);
      notify(`Could not ${action} queue "${qname}": ${toErrorString(error)}`, {
        error: true,
      });
    },
    onSettled: (_data, _error, { qname }) => {
      setPendingQueues((qs) => qs.filter((q) => q !== qname));
    },
  });
  const run = (action: QueueAction) => (qname: string) => {
    if (pendingQueues.includes(qname)) return;
    mutation.mutate({ action, qname });
  };
  return {
    pendingQueues,
    pause: run("pause"),
    resume: run("resume"),
    remove: run("delete"),
  };
}

export default function DashboardView() {
  const { dailyStatsChartType: dailyStatsKey } = useSettings();
  const updateSettings = useUpdateSettings();
  const queuesQuery = useQueues();
  const queues = queuesQuery.data?.queues ?? [];
  // The daily stats don't poll: the queue list keeps today's counts current
  // (withTodayFrom), and they are reloaded when a queue appears or goes.
  const statsQuery = useQuery({
    queryKey: queryKeys.queueStats(),
    queryFn: listQueueStats,
  });
  useRefetchOnChange(
    queuesQuery.data?.queues
      .map((q) => q.queue)
      .sort()
      .join(","),
    statsQuery.refetch
  );

  const processedStats = queues.map((q) => ({
    queue: q.queue,
    succeeded: q.processed - q.failed,
    failed: q.failed,
  }));
  const queueStats = withTodayFrom(queues, statsQuery.data?.stats ?? {});
  const actions = useQueueActions();

  return (
    <Container maxWidth="lg" sx={{ pt: 4, pb: 4 }}>
      <Grid container spacing={3}>
        {queuesQuery.isError && (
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
                    updateSettings({
                      dailyStatsChartType: key as DailyStatsKey,
                    })
                  }
                />
              </div>
            </Box>
            <Box sx={chartContainerSx}>
              {dailyStatsKey === "today" && (
                <ProcessedTasksChart data={processedStats} />
              )}
              {dailyStatsKey === "last-7d" && (
                <DailyStatsChart data={queueStats} numDays={7} />
              )}
              {dailyStatsKey === "last-30d" && (
                <DailyStatsChart data={queueStats} numDays={30} />
              )}
              {dailyStatsKey === "last-90d" && (
                <DailyStatsChart data={queueStats} numDays={90} />
              )}
            </Box>
          </Paper>
        </Grid>

        <Grid size={12} sx={{ mb: 2 }}>
          <Paper sx={paperSx} variant="outlined">
            {/* TODO: Add loading indicator  */}
            <QueuesOverviewTable
              queues={queues}
              pendingQueues={actions.pendingQueues}
              onPauseClick={actions.pause}
              onResumeClick={actions.resume}
              onDeleteClick={actions.remove}
            />
          </Paper>
        </Grid>
      </Grid>
    </Container>
  );
}

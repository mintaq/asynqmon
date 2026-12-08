import React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router";
import queryString from "query-string";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import WarningIcon from "@mui/icons-material/Warning";
import InfoIcon from "@mui/icons-material/Info";
import prettyBytes from "pretty-bytes";
import QueueMetricsChart from "../components/QueueMetricsChart";
import Tooltip from "../components/Tooltip";
import { currentUnixtime } from "../utils";
import MetricsFetchControls from "../components/MetricsFetchControls";
import { getMetrics, listQueues, PrometheusMetricsResponse } from "../api";
import { queryKeys } from "../queryKeys";

const ENDTIME_URL_PARAM_KEY = "end";
const DURATION_URL_PARAM_KEY = "duration";

export default function MetricsView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const endTimeStr = searchParams.get(ENDTIME_URL_PARAM_KEY);
  const endTime = endTimeStr ? parseFloat(endTimeStr) : currentUnixtime(); // default to now

  const durationStr = searchParams.get(DURATION_URL_PARAM_KEY);
  const duration = durationStr ? parseFloat(durationStr) : 60 * 60; // default to 1h

  const [endTimeSec, setEndTimeSec] = React.useState(endTime);
  const [durationSec, setDurationSec] = React.useState(duration);
  const [selectedQueues, setSelectedQueues] = React.useState<string[]>([]);

  // Only feeds the queue filter, so it isn't polled.
  const { data: queues = [] } = useQuery({
    queryKey: queryKeys.queues(),
    queryFn: listQueues,
    select: (resp) => resp.queues.map((q) => q.queue),
  });

  // The window and the queue filter are the key, so changing either fetches
  // anew; in real time, MetricsFetchControls moves the end time every poll
  // interval. keepPreviousData keeps the last charts on screen until the new
  // window arrives, as in v0.7.2, instead of a blank page.
  // MetricsFetchControls moves the window when the tab comes back, so the
  // focus refetch is off (it would fetch the old window too). gcTime 0 drops
  // each old window once the next one is on screen, instead of keeping one
  // cache entry per tick.
  const { data } = useQuery({
    queryKey: queryKeys.metrics(endTimeSec, durationSec, selectedQueues),
    queryFn: () => getMetrics(endTimeSec, durationSec, selectedQueues),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });

  const handleEndTimeChange = (endTime: number, isEndTimeFixed: boolean) => {
    const urlQuery = isEndTimeFixed
      ? {
          [ENDTIME_URL_PARAM_KEY]: endTime,
          [DURATION_URL_PARAM_KEY]: durationSec,
        }
      : {
          [DURATION_URL_PARAM_KEY]: durationSec,
        };
    navigate({ search: queryString.stringify(urlQuery) });
    setEndTimeSec(endTime);
  };

  const handleDurationChange = (duration: number, isEndTimeFixed: boolean) => {
    const urlQuery = isEndTimeFixed
      ? {
          [ENDTIME_URL_PARAM_KEY]: endTimeSec,
          [DURATION_URL_PARAM_KEY]: duration,
        }
      : {
          [DURATION_URL_PARAM_KEY]: duration,
        };
    navigate({ search: queryString.stringify(urlQuery) });
    setDurationSec(duration);
  };

  const handleAddQueue = (qname: string) => {
    if (selectedQueues.includes(qname)) {
      return;
    }
    setSelectedQueues(selectedQueues.concat(qname));
  };

  const handleRemoveQueue = (qname: string) => {
    if (selectedQueues.length === 1) {
      return; // ensure that selected queues doesn't go down to zero once user selected
    }
    if (selectedQueues.length === 0) {
      // when user first select filter (remove once of the queues),
      // we need to lazily initialize the selectedQueues with the rest (all queues but the selected one).
      setSelectedQueues(queues.filter((q) => q !== qname));
      return;
    }
    setSelectedQueues(selectedQueues.filter((q) => q !== qname));
  };

  return (
    <Container maxWidth="lg" sx={{ mt: "30px", pt: 4, pb: 4 }}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "flex-end",
          position: "fixed",
          bgcolor: "background.paper",
          zIndex: "appBar",
          right: 0,
          top: 64, // app-bar height
          width: "100%",
          p: 2,
        }}
      >
        <MetricsFetchControls
          endTimeSec={endTimeSec}
          onEndTimeChange={handleEndTimeChange}
          durationSec={durationSec}
          onDurationChange={handleDurationChange}
          queues={queues}
          selectedQueues={
            // If none are selected (e.g. initial state), no filters should apply.
            selectedQueues.length === 0 ? queues : selectedQueues
          }
          addQueue={handleAddQueue}
          removeQueue={handleRemoveQueue}
        />
      </Box>
      <Grid container spacing={3}>
        {data?.tasks_processed_per_second && (
          <Grid size={12}>
            <ChartRow
              title="Tasks Processed"
              description="Number of tasks processed (both succeeded and failed) per second."
              metrics={data.tasks_processed_per_second}
              endTime={endTimeSec}
              startTime={endTimeSec - durationSec}
            />
          </Grid>
        )}
        {data?.tasks_failed_per_second && (
          <Grid size={12}>
            <ChartRow
              title="Tasks Failed"
              description="Number of tasks failed per second."
              metrics={data.tasks_failed_per_second}
              endTime={endTimeSec}
              startTime={endTimeSec - durationSec}
            />
          </Grid>
        )}
        {data?.error_rate && (
          <Grid size={12}>
            <ChartRow
              title="Error Rate"
              description="Rate of task failures"
              metrics={data.error_rate}
              endTime={endTimeSec}
              startTime={endTimeSec - durationSec}
            />
          </Grid>
        )}
        {data?.queue_size && (
          <Grid size={12}>
            <ChartRow
              title="Queue Size"
              description="Total number of tasks in a given queue."
              metrics={data.queue_size}
              endTime={endTimeSec}
              startTime={endTimeSec - durationSec}
            />
          </Grid>
        )}
        {data?.queue_latency_seconds && (
          <Grid size={12}>
            <ChartRow
              title="Queue Latency"
              description="Latency of queue, measured by the oldest pending task in the queue."
              metrics={data.queue_latency_seconds}
              endTime={endTimeSec}
              startTime={endTimeSec - durationSec}
              yAxisTickFormatter={(val: number) => val + "s"}
            />
          </Grid>
        )}
        {data?.queue_size && (
          <Grid size={12}>
            <ChartRow
              title="Queue Memory Usage (approx)"
              description="Memory usage by queue. Approximate value by sampling a few tasks in a queue."
              metrics={data.queue_memory_usage_approx_bytes}
              endTime={endTimeSec}
              startTime={endTimeSec - durationSec}
              yAxisTickFormatter={(val: number) => {
                try {
                  return prettyBytes(val);
                } catch (error) {
                  return val + "B";
                }
              }}
            />
          </Grid>
        )}
        {data?.pending_tasks_by_queue && (
          <Grid size={12}>
            <ChartRow
              title="Pending Tasks"
              description="Number of pending tasks in a given queue."
              metrics={data.pending_tasks_by_queue}
              endTime={endTimeSec}
              startTime={endTimeSec - durationSec}
            />
          </Grid>
        )}
        {data?.retry_tasks_by_queue && (
          <Grid size={12}>
            <ChartRow
              title="Retry Tasks"
              description="Number of retry tasks in a given queue."
              metrics={data.retry_tasks_by_queue}
              endTime={endTimeSec}
              startTime={endTimeSec - durationSec}
            />
          </Grid>
        )}
        {data?.archived_tasks_by_queue && (
          <Grid size={12}>
            <ChartRow
              title="Archived Tasks"
              description="Number of archived tasks in a given queue."
              metrics={data.archived_tasks_by_queue}
              endTime={endTimeSec}
              startTime={endTimeSec - durationSec}
            />
          </Grid>
        )}
      </Grid>
    </Container>
  );
}

/******** Helper components ********/

interface ChartRowProps {
  title: string;
  description: string;
  metrics: PrometheusMetricsResponse;
  endTime: number;
  startTime: number;
  yAxisTickFormatter?: (val: number) => string;
}

function ChartRow(props: ChartRowProps) {
  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
        <Typography color="textPrimary">{props.title}</Typography>
        <Tooltip title={<div>{props.description}</div>}>
          <InfoIcon
            fontSize="small"
            sx={{ ml: 1, color: "grey.500", cursor: "pointer" }}
          />
        </Tooltip>
        {props.metrics.status === "error" && (
          <Box sx={{ ml: "auto", display: "flex", alignItems: "center" }}>
            <WarningIcon
              fontSize="small"
              sx={{ color: (theme) => theme.shell.metricsWarning, mr: "6px" }}
            />
            <Typography color="textSecondary">
              Failed to get metrics data: {props.metrics.error}
            </Typography>
          </Box>
        )}
      </Box>
      <QueueMetricsChart
        data={
          props.metrics.status === "error"
            ? []
            : props.metrics.data?.result || []
        }
        endTime={props.endTime}
        startTime={props.startTime}
        yAxisTickFormatter={props.yAxisTickFormatter}
      />
    </>
  );
}

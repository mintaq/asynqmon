import React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router";
import queryString from "query-string";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import { useTheme } from "@mui/material/styles";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import ShowChartOutlinedIcon from "@mui/icons-material/ShowChartOutlined";
import prettyBytes from "pretty-bytes";
import QueueMetricsChart, { Aggregate } from "../components/QueueMetricsChart";
import MetricsFetchControls from "../components/MetricsFetchControls";
import { Page, PageHeader, Panel } from "../components/shared/Panel";
import Mono from "../components/shared/Mono";
import StaleDataNotice from "../components/shared/StaleDataNotice";
import { currentUnixtime, toErrorString } from "../utils";
import { getMetrics, MetricsResponse } from "../api";
import { useQueueNames } from "../hooks/queueQueries";
import { queryKeys } from "../queryKeys";
import { iconSize } from "../theme";
import { formatCount } from "../components/queueFormat";

const ENDTIME_URL_PARAM_KEY = "end";
const DURATION_URL_PARAM_KEY = "duration";

// A count or a rate: whole numbers from 100 up, else at most two decimals.
const formatNumber = (v: number) =>
  Math.abs(v) >= 100 ? formatCount(Math.round(v)) : String(+v.toFixed(2));

const formatBytes = (v: number) => {
  try {
    return prettyBytes(v);
  } catch {
    return v + "B";
  }
};

interface ChartSpec {
  key: keyof MetricsResponse;
  title: string;
  description: string;
  format?: (v: number) => string;
  aggregate?: Aggregate;
}

const charts: ChartSpec[] = [
  {
    key: "tasks_processed_per_second",
    title: "Tasks processed /s",
    description:
      "Number of tasks processed (both succeeded and failed) per second.",
  },
  {
    key: "tasks_failed_per_second",
    title: "Tasks failed /s",
    description: "Number of tasks failed per second.",
  },
  {
    key: "error_rate",
    title: "Error rate",
    description: "Share of processed tasks that failed, over 5 minutes.",
    format: (v) => `${(v * 100).toFixed(1)}%`,
    aggregate: "max",
  },
  {
    key: "queue_size",
    title: "Queue size",
    description: "Total number of tasks in a given queue.",
  },
  {
    key: "queue_latency_seconds",
    title: "Queue latency",
    description:
      "Latency of queue, measured by the oldest pending task in the queue.",
    format: (v) => `${v.toFixed(1)}s`,
    aggregate: "max",
  },
  {
    key: "queue_memory_usage_approx_bytes",
    title: "Memory usage (approx)",
    description:
      "Memory usage by queue. Approximate value by sampling a few tasks in a queue.",
    format: formatBytes,
  },
  {
    key: "pending_tasks_by_queue",
    title: "Pending tasks",
    description: "Number of pending tasks in a given queue.",
  },
  {
    key: "retry_tasks_by_queue",
    title: "Retry tasks",
    description: "Number of retry tasks in a given queue.",
  },
  {
    key: "archived_tasks_by_queue",
    title: "Archived tasks",
    description: "Number of archived tasks in a given queue.",
  },
];

// The Metrics page: Prometheus time series of every queue, or the steps to
// set Prometheus up when no address was given.
export default function MetricsView() {
  return (
    <Page>
      <PageHeader title="Metrics" subtitle="Queue time series from Prometheus." />
      {window.PROMETHEUS_SERVER_ADDRESS ? <MetricsCharts /> : <NotConfigured />}
    </Page>
  );
}

// useSeriesColors gives each queue a colour of the Metrics palette, in
// sorted queue-name order, so a queue has the same colour on every chart and
// every load. A queue Prometheus still has but the server no longer lists
// comes after the listed ones.
function useSeriesColors(queues: string[], data: MetricsResponse | undefined) {
  const palette = useTheme().palette.chartSeries;
  return React.useMemo(() => {
    const listed = [...queues].sort();
    const extra = new Set<string>();
    for (const res of Object.values(data ?? {})) {
      for (const s of res?.data?.result ?? []) {
        const q = s.metric.queue;
        if (q && !queues.includes(q)) extra.add(q);
      }
    }
    const order = [...listed, ...Array.from(extra).sort()];
    return (qname: string) =>
      palette[Math.max(order.indexOf(qname), 0) % palette.length];
  }, [queues, data, palette]);
}

function MetricsCharts() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const theme = useTheme();

  // The window is in the URL: ?duration= alone is live (the window ends now),
  // ?end=&duration= is a fixed window. Live, the end moves without the URL.
  const endTimeStr = searchParams.get(ENDTIME_URL_PARAM_KEY);
  const durationStr = searchParams.get(DURATION_URL_PARAM_KEY);
  const durationSec = durationStr ? parseFloat(durationStr) : 60 * 60; // default to 1h
  const live = !endTimeStr;
  const [liveEndSec, setLiveEndSec] = React.useState(currentUnixtime);
  const endTimeSec = endTimeStr ? parseFloat(endTimeStr) : liveEndSec;

  const [selectedQueues, setSelectedQueues] = React.useState<string[]>([]);
  // The queue whose legend entry is hovered or focused, on any chart.
  const [highlighted, setHighlighted] = React.useState<string | null>(null);

  // Only feeds the queue filter, so it isn't polled.
  const { data: queues = [] } = useQueueNames({ poll: false });

  // The window and the queue filter are the key, so changing either fetches
  // anew; live, MetricsFetchControls moves the end time every poll interval.
  // keepPreviousData keeps the last charts on screen until the new window
  // arrives, as in v0.7.2, instead of a blank page.
  // MetricsFetchControls moves the window when the tab comes back, so the
  // focus refetch is off (it would fetch the old window too). gcTime 0 drops
  // each old window once the next one is on screen, instead of keeping one
  // cache entry per tick.
  const { data, error, isPending, dataUpdatedAt } = useQuery({
    queryKey: queryKeys.metrics(endTimeSec, durationSec, selectedQueues),
    queryFn: () => getMetrics(endTimeSec, durationSec, selectedQueues),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const colorOf = useSeriesColors(queues, data);

  const setWindow = (endTime: number | null, duration: number) => {
    const urlQuery =
      endTime === null
        ? { [DURATION_URL_PARAM_KEY]: duration }
        : {
            [ENDTIME_URL_PARAM_KEY]: endTime,
            [DURATION_URL_PARAM_KEY]: duration,
          };
    navigate({ search: queryString.stringify(urlQuery) });
  };

  const handleEndTimeChange = (endTime: number, isEndTimeFixed: boolean) => {
    if (isEndTimeFixed) {
      setWindow(endTime, durationSec);
      return;
    }
    setLiveEndSec(endTime);
    // A live tick doesn't touch the URL; going live does.
    if (!live) {
      setWindow(null, durationSec);
    }
  };

  const handleDurationChange = (duration: number) => {
    setWindow(live ? null : endTimeSec, duration);
  };

  const handleToggleQueue = (qname: string) => {
    setSelectedQueues((selected) =>
      selected.includes(qname)
        ? selected.filter((q) => q !== qname)
        : selected.concat(qname)
    );
  };

  return (
    <>
      <Panel
        sx={{
          position: "sticky",
          top: theme.spacing(1),
          zIndex: theme.zIndex.appBar,
          px: 1.5,
          py: 1,
          mb: theme.shell.gap,
          overflow: "visible",
        }}
      >
        <MetricsFetchControls
          endTimeSec={endTimeSec}
          durationSec={durationSec}
          live={live}
          onEndTimeChange={handleEndTimeChange}
          onDurationChange={handleDurationChange}
          queues={queues}
          selectedQueues={selectedQueues}
          onToggleQueue={handleToggleQueue}
          onClearQueues={() => setSelectedQueues([])}
          colorOf={colorOf}
        />
      </Panel>
      {data && error && (
        <Panel sx={{ mb: theme.shell.gap }}>
          <StaleDataNotice error={error} updatedAt={dataUpdatedAt} />
        </Panel>
      )}
      {error && !data ? (
        <Panel>
          <Box role="alert" sx={{ display: "flex", alignItems: "center", gap: 1, p: 2 }}>
            <ErrorOutlineIcon sx={{ fontSize: iconSize("lg"), color: "error.main" }} />
            <span>
              Could not load metrics:{" "}
              <Box component="span" sx={{ color: "text.secondary" }}>
                {toErrorString(error)}
              </Box>
            </span>
          </Box>
        </Panel>
      ) : isPending || !data ? (
        <Box sx={chartGridSx}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} variant="rounded" height={240} />
          ))}
        </Box>
      ) : (
        <Box sx={chartGridSx}>
          {charts.map(
            (c) =>
              data[c.key] && (
                <QueueMetricsChart
                  key={c.key}
                  title={c.title}
                  description={c.description}
                  metrics={data[c.key]}
                  startTime={endTimeSec - durationSec}
                  endTime={endTimeSec}
                  format={c.format ?? formatNumber}
                  aggregate={c.aggregate ?? "sum"}
                  colorOf={colorOf}
                  highlighted={highlighted}
                  onHighlight={setHighlighted}
                />
              )
          )}
        </Box>
      )}
    </>
  );
}

const chartGridSx = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 2,
} as const;

// The page without a Prometheus address: what to start asynqmon with.
function NotConfigured() {
  return (
    <Panel
      sx={{
        p: 4,
        display: "grid",
        gridTemplateColumns: "auto minmax(0, 560px)",
        gap: 2.5,
        justifyContent: "center",
      }}
    >
      <Box
        sx={(theme) => ({
          display: "grid",
          placeItems: "center",
          width: 40,
          height: 40,
          borderRadius: `${theme.shell.radius.dialog}px`,
          border: 1,
          borderColor: "divider",
          color: "text.secondary",
        })}
      >
        <ShowChartOutlinedIcon />
      </Box>
      <div>
        <Box component="h2" sx={{ typography: "h3", m: 0 }}>
          Prometheus is not configured
        </Box>
        <Box sx={{ color: "text.secondary", mt: 0.75, lineHeight: 1.6 }}>
          Time-series metrics come from a Prometheus server that scrapes
          asynq&apos;s metrics exporter. Start asynqmon with the exporter on and
          point it at Prometheus:
        </Box>
        <Box
          component="pre"
          sx={{
            m: 0,
            mt: 1.5,
            p: 1.5,
            bgcolor: "background.sunken",
            border: 1,
            borderColor: "divider",
            borderRadius: 1,
            typography: "mono",
            lineHeight: 1.7,
            overflow: "auto",
          }}
        >
          {"asynqmon --enable-metrics-exporter \\\n  --prometheus-addr=http://localhost:9090"}
        </Box>
        <Box sx={{ color: "text.secondary", mt: 1.5, typography: "caption" }}>
          Embedded as a library, set <Mono>PrometheusAddress</Mono> in{" "}
          <Mono>asynqmon.Options</Mono>. Without Prometheus, the Queues page
          still shows the current sizes and today&apos;s processed and failed
          counts.
        </Box>
      </div>
    </Panel>
  );
}

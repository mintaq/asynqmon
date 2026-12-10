import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import { DailyStat, listQueueStats, Queue } from "../api";
import { queryKeys } from "../queryKeys";
import { toErrorString } from "../utils";
import { useQueueActions } from "../hooks/queueActions";
import { DailyStatsKey, useSettings, useUpdateSettings } from "../settings";
import QueueSizeChart from "../components/QueueSizeChart";
import QueuesOverviewTable, {
  useQueueTableSort,
} from "../components/QueuesOverviewTable";
import { useQueues } from "../hooks/queueQueries";
import DailyStatsChart from "../components/DailyStatsChart";
import ProcessedTodayChart from "../components/ProcessedTodayChart";
import SegmentedControl from "../components/SegmentedControl";
import QueueTotals from "../components/QueueTotals";
import { Page, PageHeader, Panel } from "../components/shared/Panel";
import Message from "../components/shared/Message";
import StaleDataNotice from "../components/shared/StaleDataNotice";
import { StateDot } from "../components/shared/StateChip";
import { taskStateLabel, taskStates } from "../types/taskState";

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

// The ranges of the processed chart, as saved in Settings: today by queue
// (v0.7.2's "today"), or the last 7, 30 or 90 days.
const chartRanges: readonly (readonly [label: string, key: DailyStatsKey])[] = [
  ["Today", "today"],
  ["7d", "last-7d"],
  ["30d", "last-30d"],
  ["90d", "last-90d"],
];
const rangeDays: Record<Exclude<DailyStatsKey, "today">, number> = {
  "last-7d": 7,
  "last-30d": 30,
  "last-90d": 90,
};

function DailyStatsLegend() {
  const item = { display: "flex", alignItems: "center", gap: 0.75 } as const;
  return (
    <Box
      sx={{
        display: "flex",
        gap: 2,
        typography: "caption",
        color: "text.secondary",
        mt: 1,
        pl: 1,
      }}
    >
      <Box sx={item}>
        <StateDot state="completed" size={7} />
        Succeeded
      </Box>
      <Box sx={item}>
        <Box
          aria-hidden="true"
          sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: "error.main" }}
        />
        Failed
      </Box>
    </Box>
  );
}

// TableSkeleton stands in for the queues table until the list first loads.
function TableSkeleton() {
  return (
    <Box sx={{ px: 1.5, py: 1 }} aria-busy="true">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton
          key={i}
          sx={(theme) => ({ height: theme.shell.density.row })}
        />
      ))}
    </Box>
  );
}

// QueueLegend names the colour of each task state, for the distribution bars.
function QueueLegend() {
  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "flex-end",
        columnGap: 1.5,
        typography: "caption",
        color: "text.secondary",
      }}
    >
      {taskStates.map((state) => (
        <Box key={state} sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          <StateDot state={state} size={7} />
          {taskStateLabel[state]}
        </Box>
      ))}
    </Box>
  );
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

  const queueStats = withTodayFrom(queues, statsQuery.data?.stats ?? {});
  // The charts list the queues in the order the table shows them.
  const sort = useQueueTableSort();
  const sortedQueues = sort.sort(queues);
  const processedToday = sortedQueues.map((q) => ({
    queue: q.queue,
    succeeded: q.processed - q.failed,
    failed: q.failed,
  }));
  const actions = useQueueActions();
  const pausedCount = queues.filter((q) => q.paused).length;

  return (
    <Page>
      <PageHeader
        title="Queues"
        subtitle="Every queue on this Redis, refreshed every few seconds."
      />
      {queuesQuery.data && <QueueTotals queues={queues} />}
      <Panel
        title="Queues"
        count={
          queuesQuery.data &&
          `${queues.length}${pausedCount ? ` · ${pausedCount} paused` : ""}`
        }
        actions={<QueueLegend />}
        sx={(theme) => ({ mb: theme.shell.sectionGap })}
      >
        {queuesQuery.data && (
          <StaleDataNotice
            error={queuesQuery.error}
            updatedAt={queuesQuery.dataUpdatedAt}
          />
        )}
        {queuesQuery.isPending && <TableSkeleton />}
        {queuesQuery.isError && !queuesQuery.data && (
          <Message error>
            Could not retrieve queues live data:{" "}
            {toErrorString(queuesQuery.error)}
          </Message>
        )}
        {queues.length === 0 && queuesQuery.data && (
          <Message title="No queues yet">
            A queue appears here once a task is enqueued to it.
          </Message>
        )}
        {queues.length > 0 && (
          <QueuesOverviewTable
            queues={queues}
            sort={sort}
            pendingQueues={actions.pendingQueues}
            onPauseClick={actions.pause}
            onResumeClick={actions.resume}
            onDeleteClick={actions.remove}
          />
        )}
      </Panel>
      {queues.length > 0 && (
        <Box
          sx={(theme) => ({
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: theme.shell.gap,
          })}
        >
          <Panel title="Queue size by state">
            <Box sx={{ p: 1.5, pt: 2 }}>
              <QueueSizeChart data={sortedQueues} />
            </Box>
          </Panel>
          <Panel
            title={
              dailyStatsKey === "today"
                ? "Processed / failed today"
                : "Processed / failed per day"
            }
            actions={
              <SegmentedControl
                aria-label="Days shown"
                options={chartRanges}
                value={dailyStatsKey}
                onChange={(key) => updateSettings({ dailyStatsChartType: key })}
              />
            }
          >
            <Box sx={{ p: 1.5, pt: 2 }}>
              {dailyStatsKey === "today" ? (
                <ProcessedTodayChart data={processedToday} />
              ) : (
                <DailyStatsChart
                  data={queueStats}
                  numDays={rangeDays[dailyStatsKey]}
                />
              )}
              <DailyStatsLegend />
            </Box>
          </Panel>
        </Box>
      )}
    </Page>
  );
}

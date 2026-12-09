// PROTOTYPE (#29), throwaway: variant A's Dashboard. A KPI strip, then the
// primary element: one dense row per queue. Charts sit below, secondary.
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { useTheme } from "@mui/material/styles";
import PauseCircleOutlineIcon from "@mui/icons-material/PauseCircleOutlineOutlined";
import PlayCircleOutlineIcon from "@mui/icons-material/PlayCircleOutlineOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DailyStat, Queue } from "../../../api";
import {
  monoFont,
  ProtoLink,
  queueDetailsPath,
  stateLabel,
  stateTone,
  StateDot,
  taskStates,
  useProto,
  useQueues,
  useQueueStats,
  useStubAction,
} from "../../shared";
import {
  BodyRow,
  bytes,
  cellSx,
  Count,
  EmptyState,
  errorRate,
  GAP,
  GridTable,
  HeadRow,
  LoadError,
  num,
  numCellSx,
  Page,
  PageHeader,
  Panel,
  PanelHeader,
  PausedBadge,
  ROW_H,
  SECTION_GAP,
  SortDir,
  SortHeader,
  StaleNotice,
  StateDistribution,
  visuallyHidden,
} from "./ui";
import { useAct } from "./Feedback";

function Kpi({
  label,
  value,
  sub,
  color,
  dot,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  color?: string; // value colour when it needs attention
  dot?: string; // a state colour
}) {
  return (
    <Box
      sx={{
        flex: 1,
        minWidth: 0,
        px: 2,
        py: 1.5,
        "& + &": { borderLeft: 1, borderColor: "divider" },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, fontSize: 12, color: "text.secondary", fontWeight: 500 }}>
        {dot && <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: dot }} />}
        {label}
      </Box>
      <Box
        sx={{
          fontFamily: monoFont,
          fontSize: 22,
          fontWeight: 500,
          letterSpacing: "-0.02em",
          mt: 0.5,
          color: color ?? "text.primary",
        }}
      >
        {value}
      </Box>
      <Box sx={{ fontSize: 12, color: "text.secondary", mt: 0.25, minHeight: 18, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {sub}
      </Box>
    </Box>
  );
}

const cols = "minmax(180px, 1.2fr) minmax(200px, 2fr) 80px 96px 90px 100px 80px 76px 76px";

type SortKey = "queue" | "size" | "latency" | "memory" | "processed" | "failed" | "errRate";
const sortValue: Record<SortKey, (q: Queue) => number | string> = {
  queue: (q) => q.queue,
  size: (q) => q.size,
  latency: (q) => q.latency_msec,
  memory: (q) => q.memory_usage_bytes,
  processed: (q) => q.processed,
  failed: (q) => q.failed,
  errRate: (q) => (q.processed ? q.failed / q.processed : -1),
};

function QueueTable({ queues }: { queues: Queue[] }) {
  const navigate = useNavigate();
  const { link } = useProto();
  const stub = useStubAction();
  const act = useAct();
  // v0.7.2 sorted the overview by any column; by queue name at first.
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "queue", dir: "asc" });
  const sorted = [...queues].sort((x, y) => {
    const a = sortValue[sort.key](x);
    const b = sortValue[sort.key](y);
    const c = typeof a === "string" ? a.localeCompare(b as string) : (a as number) - (b as number);
    return sort.dir === "asc" ? c : -c;
  });
  const by = (key: SortKey) => () =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "queue" ? "asc" : "desc" }));
  const H = (key: SortKey, label: string, align?: "right") => (
    <SortHeader label={label} active={sort.key === key} dir={sort.dir} onClick={by(key)} align={align} />
  );
  const totals = queues.reduce(
    (t, q) => ({
      size: t.size + q.size,
      memory: t.memory + q.memory_usage_bytes,
      processed: t.processed + q.processed,
      failed: t.failed + q.failed,
    }),
    { size: 0, memory: 0, processed: 0, failed: 0 }
  );

  return (
    <GridTable label="Queues">
      <HeadRow grid={cols}>
        {H("queue", "Queue")}
        <Box sx={cellSx}>State distribution</Box>
        {H("size", "Size", "right")}
        {H("latency", "Latency", "right")}
        {H("memory", "Memory", "right")}
        {H("processed", "Processed", "right")}
        {H("failed", "Failed", "right")}
        {H("errRate", "Err %", "right")}
        <Box sx={cellSx}>
          <Box component="span" sx={visuallyHidden}>Actions</Box>
        </Box>
      </HeadRow>
      {sorted.map((q) => (
        <BodyRow key={q.queue} grid={cols} onClick={() => navigate(link(queueDetailsPath(q.queue)))}>
          <Box sx={{ ...cellSx, gap: 1 }}>
            <Box
              component={ProtoLink}
              to={queueDetailsPath(q.queue)}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              sx={{
                fontFamily: monoFont,
                fontSize: 13,
                fontWeight: 500,
                color: "text.primary",
                textDecoration: "none",
                overflow: "hidden",
                textOverflow: "ellipsis",
                "&:hover": { color: "primary.main", textDecoration: "underline" },
              }}
            >
              {q.queue}
            </Box>
            {q.paused && <PausedBadge />}
          </Box>
          <Box sx={{ ...cellSx, overflow: "visible" }}>
            <StateDistribution queue={q} />
          </Box>
          <Box sx={{ ...numCellSx, color: "text.primary", fontWeight: 500 }}>{num(q.size)}</Box>
          <Box sx={numCellSx}>{q.display_latency}</Box>
          <Box sx={numCellSx}>{bytes(q.memory_usage_bytes)}</Box>
          <Box sx={numCellSx}>{num(q.processed)}</Box>
          <Box sx={{ ...numCellSx, color: q.failed ? "error.main" : "text.secondary" }}>{num(q.failed)}</Box>
          <Box sx={{ ...numCellSx, color: "text.secondary" }}>{errorRate(q.processed, q.failed)}</Box>
          <Box sx={{ ...cellSx, justifyContent: "flex-end", gap: 0.25, px: 1 }} onClick={(e) => e.stopPropagation()}>
            {q.paused ? (
              <Tooltip title="Resume">
                <IconButton size="small" className="row-action" aria-label={`Resume queue ${q.queue}`} sx={{ p: 0.5, color: "text.secondary" }} onClick={stub(`Resume queue ${q.queue}`)}>
                  <PlayCircleOutlineIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </Tooltip>
            ) : (
              <Tooltip title="Pause">
                <IconButton size="small" className="row-action" aria-label={`Pause queue ${q.queue}`} sx={{ p: 0.5, color: "text.secondary" }} onClick={stub(`Pause queue ${q.queue}`)}>
                  <PauseCircleOutlineIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title={q.size > 0 ? "Only an empty queue can be deleted" : "Delete queue"}>
              <span>
                <IconButton
                  size="small"
                  className="row-action"
                  aria-label={`Delete queue ${q.queue}`}
                  disabled={q.size > 0}
                  sx={{ p: 0.5, color: "text.secondary", "&:hover": { color: "error.main" } }}
                  onClick={act(`Delete queue ${q.queue}`, {
                    title: `Delete queue \`${q.queue}\`?`,
                    body: "The queue and its statistics are removed from Redis. This can't be undone.",
                    confirmLabel: "Delete queue",
                  })}
                >
                  <DeleteOutlineIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        </BodyRow>
      ))}
      <Box role="row" sx={{ display: "grid", gridTemplateColumns: cols, height: ROW_H, color: "text.secondary", fontSize: 12 }}>
        <Box role="rowheader" sx={cellSx}>Total</Box>
        <Box role="cell" sx={cellSx} />
        <Box role="cell" sx={{ ...numCellSx, color: "text.primary", fontWeight: 500 }}>{num(totals.size)}</Box>
        <Box role="cell" sx={numCellSx} />
        <Box role="cell" sx={numCellSx}>{bytes(totals.memory)}</Box>
        <Box role="cell" sx={numCellSx}>{num(totals.processed)}</Box>
        <Box role="cell" sx={numCellSx}>{num(totals.failed)}</Box>
        <Box role="cell" sx={numCellSx}>{errorRate(totals.processed, totals.failed)}</Box>
        <Box role="cell" sx={cellSx} />
      </Box>
    </GridTable>
  );
}

function Legend() {
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, fontSize: 12, color: "text.secondary" }}>
      {taskStates.map((st) => (
        <Box key={st} sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          <StateDot state={st} size={7} />
          {stateLabel[st]}
        </Box>
      ))}
    </Box>
  );
}

function useChartStyle() {
  const theme = useTheme();
  const { tokens } = useProto();
  return {
    // fill only: a stroke on tick text made it bold and blurry.
    axis: { fill: tokens.textMuted, fontSize: 11, fontFamily: monoFont },
    grid: tokens.border,
    tooltip: {
      contentStyle: {
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
        borderRadius: 6,
        fontSize: 12,
        fontFamily: theme.typography.fontFamily,
        color: tokens.text,
      },
      itemStyle: { fontFamily: monoFont, padding: 0 },
      cursor: { fill: tokens.sunken },
    },
  };
}

function QueueSizeChart({ queues }: { queues: Queue[] }) {
  const { mode, tokens } = useProto();
  const s = useChartStyle();
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, queues.length * 34 + 30)}>
      <BarChart data={queues} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 0 }} barCategoryGap={8}>
        <CartesianGrid horizontal={false} stroke={s.grid} />
        <XAxis type="number" tick={s.axis} axisLine={{ stroke: s.grid }} tickLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="queue" tick={s.axis} axisLine={{ stroke: s.grid }} tickLine={false} width={80} />
        <ChartTooltip {...s.tooltip} />
        {taskStates.map((st) => (
          <Bar
            key={st}
            dataKey={st}
            name={stateLabel[st]}
            stackId="s"
            fill={stateTone(st, mode).solid}
            stroke={tokens.surface}
            strokeWidth={1}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

type Range = 7 | 30 | 90;

function dailySeries(
  stats: { [q: string]: DailyStat[] } | undefined,
  queues: Queue[],
  days: Range
) {
  const byDate: Record<string, { date: string; succeeded: number; failed: number }> = {};
  const today = queues[0]?.timestamp?.slice(0, 10);
  for (const [qname, list] of Object.entries(stats ?? {})) {
    const live = queues.find((q) => q.queue === qname);
    for (const d of list) {
      const row = (byDate[d.date] ??= { date: d.date, succeeded: 0, failed: 0 });
      const isToday = live && d.date === today;
      const processed = isToday ? live.processed : d.processed;
      const failed = isToday ? live.failed : d.failed;
      row.succeeded += processed - failed;
      row.failed += failed;
    }
  }
  return Object.values(byDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-days)
    .map((r) => ({ ...r, label: r.date.slice(5) }));
}

function ProcessedChart({ queues }: { queues: Queue[] }) {
  const [range, setRange] = useState<Range>(7);
  const { data, isPending } = useQueueStats();
  const { mode, tokens } = useProto();
  const s = useChartStyle();
  const series = useMemo(() => dailySeries(data?.stats, queues, range), [data, queues, range]);
  return (
    <Panel>
      <PanelHeader title="Processed / failed per day">
        <ToggleButtonGroup
          size="small"
          exclusive
          value={range}
          onChange={(_, v) => v && setRange(v)}
          sx={{
            "& .MuiToggleButton-root": {
              py: 0.125,
              px: 1,
              fontSize: 12,
              fontFamily: monoFont,
              textTransform: "none",
              lineHeight: 1.6,
            },
          }}
        >
          <ToggleButton value={7}>7d</ToggleButton>
          <ToggleButton value={30}>30d</ToggleButton>
          <ToggleButton value={90}>90d</ToggleButton>
        </ToggleButtonGroup>
      </PanelHeader>
      <Box sx={{ p: 1.5, pt: 2 }}>
        {isPending ? (
          <Skeleton variant="rounded" height={200} />
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={series} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid vertical={false} stroke={s.grid} />
              <XAxis dataKey="label" tick={s.axis} axisLine={{ stroke: s.grid }} tickLine={false} minTickGap={12} />
              <YAxis tick={s.axis} tickLine={false} axisLine={false} allowDecimals={false} />
              <ChartTooltip {...s.tooltip} />
              <Bar dataKey="succeeded" name="Succeeded" stackId="d" fill={stateTone("completed", mode).solid} isAnimationActive={false} />
              <Bar dataKey="failed" name="Failed" stackId="d" fill={tokens.error} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        )}
        <Box sx={{ display: "flex", gap: 2, fontSize: 12, color: "text.secondary", mt: 1, pl: 1 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <StateDot state="completed" size={7} /> Succeeded
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: "error.main" }} /> Failed
          </Box>
        </Box>
      </Box>
    </Panel>
  );
}

export default function Dashboard() {
  const { mode } = useProto();
  const { data, isPending, error, dataUpdatedAt } = useQueues();
  const queues = data?.queues ?? [];

  const sum = (f: (q: Queue) => number) => queues.reduce((s, q) => s + f(q), 0);
  const total = sum((q) => q.size);
  const processed = sum((q) => q.processed);
  const failed = sum((q) => q.failed);
  const retry = sum((q) => q.retry);
  const archived = sum((q) => q.archived);
  const paused = queues.filter((q) => q.paused);
  const retryTone = stateTone("retry", mode);
  const archivedTone = stateTone("archived", mode);

  return (
    <Page>
      <PageHeader title="Queues" sub="Every queue on this Redis, refreshed every few seconds." />

      <Panel sx={{ display: "flex", mb: SECTION_GAP }}>
        {isPending ? (
          <Box sx={{ p: 2, flex: 1 }}>
            <Skeleton height={56} />
          </Box>
        ) : (
          <>
            <Kpi label="Total tasks" value={num(total)} sub={`${num(sum((q) => q.pending))} pending · ${num(sum((q) => q.active))} active`} />
            <Kpi
              label="Retry"
              dot={retryTone.solid}
              value={num(retry)}
              color={retry ? retryTone.fg : undefined}
              sub={retry ? "failed, will run again" : "nothing failing"}
            />
            <Kpi
              label="Archived"
              dot={archivedTone.solid}
              value={num(archived)}
              color={archived ? archivedTone.fg : undefined}
              sub={archived ? "gave up: run or delete" : "none"}
            />
            <Kpi label="Processed today" value={num(processed)} sub={`${num(processed - failed)} succeeded`} />
            <Kpi
              label="Failed today"
              value={num(failed)}
              color={failed ? "error.main" : undefined}
              sub={processed ? `${errorRate(processed, failed)} error rate` : "nothing processed yet"}
            />
          </>
        )}
      </Panel>

      <Panel sx={{ mb: SECTION_GAP }}>
        <PanelHeader
          title={
            <>
              Queues
              {data && (
                <Count>
                  {num(queues.length)}
                  {paused.length > 0 && ` · ${paused.length} paused`}
                </Count>
              )}
            </>
          }
        >
          <Legend />
        </PanelHeader>
        {data && <StaleNotice error={error} updatedAt={dataUpdatedAt} />}
        {error && !data ? (
          <LoadError what="queues" error={error} />
        ) : isPending ? (
          <Box sx={{ p: 1.5 }}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={ROW_H} />
            ))}
          </Box>
        ) : queues.length === 0 ? (
          <EmptyState title="No queues yet">A queue appears here once a task is enqueued to it.</EmptyState>
        ) : (
          <QueueTable queues={queues} />
        )}
      </Panel>

      {queues.length > 0 && (
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: GAP }}>
          <Panel>
            <PanelHeader title="Queue size by state" />
            <Box sx={{ p: 1.5, pt: 2 }}>
              <QueueSizeChart queues={queues} />
            </Box>
          </Panel>
          <ProcessedChart queues={queues} />
        </Box>
      )}
    </Page>
  );
}

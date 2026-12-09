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
  PageHeader,
  bytes,
  errorRate,
  num,
  Panel,
  PanelHeader,
  PausedBadge,
  StateDistribution,
} from "./ui";
import { useAct } from "./Feedback";

function Kpi({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "error";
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
      <Box sx={{ fontSize: 12, color: "text.secondary", fontWeight: 500 }}>{label}</Box>
      <Box
        sx={{
          fontFamily: monoFont,
          fontSize: 22,
          fontWeight: 500,
          letterSpacing: "-0.02em",
          mt: 0.5,
          color: tone === "error" ? "error.main" : "text.primary",
        }}
      >
        {value}
      </Box>
      <Box sx={{ fontSize: 12, color: "text.disabled", mt: 0.25, minHeight: 18, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {sub}
      </Box>
    </Box>
  );
}

const cols = "minmax(180px, 1.2fr) minmax(200px, 2fr) 80px 90px 90px 90px 80px 72px 76px";

function QueueTable({ queues }: { queues: Queue[] }) {
  const navigate = useNavigate();
  const { link, tokens } = useProto();
  const stub = useStubAction();
  const act = useAct();
  const totals = queues.reduce(
    (t, q) => ({
      size: t.size + q.size,
      memory: t.memory + q.memory_usage_bytes,
      processed: t.processed + q.processed,
      failed: t.failed + q.failed,
    }),
    { size: 0, memory: 0, processed: 0, failed: 0 }
  );
  const cell = { px: 1.5, display: "flex", alignItems: "center", minWidth: 0 } as const;
  const numCell = { ...cell, justifyContent: "flex-end", fontFamily: monoFont, fontSize: 12 } as const;

  return (
    <Box role="table" sx={{ fontSize: 13 }}>
      <Box
        role="row"
        sx={{
          display: "grid",
          gridTemplateColumns: cols,
          height: 32,
          bgcolor: tokens.sunken,
          borderBottom: 1,
          borderColor: "divider",
          color: "text.secondary",
          fontSize: 12,
          fontWeight: 500,
        }}
      >
        <Box sx={cell}>Queue</Box>
        <Box sx={cell}>State distribution</Box>
        <Box sx={numCell}>Size</Box>
        <Box sx={numCell}>Latency</Box>
        <Box sx={numCell}>Memory</Box>
        <Box sx={numCell}>Processed</Box>
        <Box sx={numCell}>Failed</Box>
        <Box sx={numCell}>Err %</Box>
        <Box sx={cell} />
      </Box>
      {queues.map((q) => (
        <Box
          key={q.queue}
          role="row"
          onClick={() => navigate(link(queueDetailsPath(q.queue)))}
          sx={{
            display: "grid",
            gridTemplateColumns: cols,
            height: 40,
            borderBottom: 1,
            borderColor: "divider",
            cursor: "pointer",
            "& .row-actions": { visibility: "hidden" },
            "&:hover": { bgcolor: tokens.sunken },
            "&:hover .row-actions, &:focus-within .row-actions": { visibility: "visible" },
          }}
        >
          <Box sx={{ ...cell, gap: 1 }}>
            <Box
              component={ProtoLink}
              to={queueDetailsPath(q.queue)}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              sx={{
                fontFamily: monoFont,
                fontSize: 13,
                fontWeight: 500,
                color: q.paused ? "text.secondary" : "text.primary",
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
          <Box sx={{ ...cell, opacity: q.paused ? 0.55 : 1 }}>
            <StateDistribution queue={q} />
          </Box>
          <Box sx={{ ...numCell, color: "text.primary", fontWeight: 500 }}>{num(q.size)}</Box>
          <Box sx={numCell}>{q.display_latency}</Box>
          <Box sx={numCell}>{bytes(q.memory_usage_bytes)}</Box>
          <Box sx={numCell}>{num(q.processed)}</Box>
          <Box sx={{ ...numCell, color: q.failed ? "error.main" : "text.disabled" }}>{num(q.failed)}</Box>
          <Box sx={{ ...numCell, color: "text.secondary" }}>{errorRate(q.processed, q.failed)}</Box>
          <Box className="row-actions" sx={{ ...cell, justifyContent: "flex-end", gap: 0.25, px: 1 }} onClick={(e) => e.stopPropagation()}>
            {q.paused ? (
              <Tooltip title="Resume">
                <IconButton size="small" sx={{ p: 0.5, color: "text.secondary" }} onClick={stub(`Resume queue ${q.queue}`)}>
                  <PlayCircleOutlineIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            ) : (
              <Tooltip title="Pause">
                <IconButton size="small" sx={{ p: 0.5, color: "text.secondary" }} onClick={stub(`Pause queue ${q.queue}`)}>
                  <PauseCircleOutlineIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title={q.size > 0 ? "Only an empty queue can be deleted" : "Delete queue"}>
              <span>
                <IconButton
                  size="small"
                  disabled={q.size > 0}
                  sx={{ p: 0.5, color: "text.secondary", "&:hover": { color: "error.main" } }}
                  onClick={act(`Delete queue ${q.queue}`, {
                    title: `Delete queue "${q.queue}"?`,
                    body: "The queue and its statistics are removed from Redis. This can't be undone.",
                    confirmLabel: "Delete queue",
                  })}
                >
                  <DeleteOutlineIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        </Box>
      ))}
      <Box
        role="row"
        sx={{
          display: "grid",
          gridTemplateColumns: cols,
          height: 34,
          color: "text.secondary",
          fontSize: 12,
        }}
      >
        <Box sx={cell}>Total</Box>
        <Box sx={cell} />
        <Box sx={{ ...numCell, color: "text.primary", fontWeight: 500 }}>{num(totals.size)}</Box>
        <Box sx={numCell} />
        <Box sx={numCell}>{bytes(totals.memory)}</Box>
        <Box sx={numCell}>{num(totals.processed)}</Box>
        <Box sx={numCell}>{num(totals.failed)}</Box>
        <Box sx={numCell}>{errorRate(totals.processed, totals.failed)}</Box>
        <Box sx={cell} />
      </Box>
    </Box>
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
    axis: { stroke: tokens.textFaint, fontSize: 11, fontFamily: monoFont },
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
        <XAxis type="number" tick={s.axis} stroke={s.grid} tickLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="queue" tick={s.axis} stroke={s.grid} tickLine={false} width={80} />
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
  const theme = useTheme();
  const { mode } = useProto();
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
              <XAxis dataKey="label" tick={s.axis} stroke={s.grid} tickLine={false} minTickGap={12} />
              <YAxis tick={s.axis} stroke={s.grid} tickLine={false} axisLine={false} allowDecimals={false} />
              <ChartTooltip {...s.tooltip} />
              <Bar dataKey="succeeded" name="Succeeded" stackId="d" fill={stateTone("completed", mode).solid} isAnimationActive={false} />
              <Bar dataKey="failed" name="Failed" stackId="d" fill={theme.palette.error.main} isAnimationActive={false} />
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
  const { data, isPending, error } = useQueues();
  const queues = data?.queues ?? [];

  const total = queues.reduce((s, q) => s + q.size, 0);
  const processed = queues.reduce((s, q) => s + q.processed, 0);
  const failed = queues.reduce((s, q) => s + q.failed, 0);
  const paused = queues.filter((q) => q.paused);
  const retrying = queues.reduce((s, q) => s + q.retry, 0);
  const archived = queues.reduce((s, q) => s + q.archived, 0);

  return (
    <Box sx={{ px: 3.5, py: 3, maxWidth: 1480 }}>
      <PageHeader
        title="Queues"
        sub="Every queue on this Redis, refreshed every few seconds."
      />

      <Panel sx={{ display: "flex", mb: 2.5 }}>
        {isPending ? (
          <Box sx={{ p: 2, flex: 1 }}>
            <Skeleton height={56} />
          </Box>
        ) : (
          <>
            <Kpi label="Total tasks" value={num(total)} sub={`${num(retrying)} retrying · ${num(archived)} archived`} />
            <Kpi label="Processed today" value={num(processed)} sub={`${num(processed - failed)} succeeded`} />
            <Kpi
              label="Failed today"
              value={num(failed)}
              tone={failed ? "error" : undefined}
              sub={processed ? `${errorRate(processed, failed)} error rate` : "no tasks processed"}
            />
            <Kpi label="Queues" value={num(queues.length)} sub={`${queues.length - paused.length} running`} />
            <Kpi
              label="Paused"
              value={num(paused.length)}
              sub={paused.length ? <Box component="span" sx={{ fontFamily: monoFont }}>{paused.map((q) => q.queue).join(", ")}</Box> : "none"}
            />
          </>
        )}
      </Panel>

      <Panel sx={{ mb: 2.5 }}>
        <PanelHeader title={<>Queues <Box component="span" sx={{ color: "text.disabled", fontFamily: monoFont, fontWeight: 400, ml: 0.5 }}>{queues.length}</Box></>}>
          <Legend />
        </PanelHeader>
        {error ? (
          <Box sx={{ p: 3, color: "error.main" }}>Could not load queues: {String(error.message)}</Box>
        ) : isPending ? (
          <Box sx={{ p: 1.5 }}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={36} />
            ))}
          </Box>
        ) : queues.length === 0 ? (
          <Box sx={{ p: 4, textAlign: "center", color: "text.secondary" }}>
            No queues yet. A queue appears here once a task is enqueued to it.
          </Box>
        ) : (
          <QueueTable queues={queues} />
        )}
      </Panel>

      {queues.length > 0 && (
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2.5 }}>
          <Panel>
            <PanelHeader title="Queue size by state" />
            <Box sx={{ p: 1.5, pt: 2 }}>
              <QueueSizeChart queues={queues} />
            </Box>
          </Panel>
          <ProcessedChart queues={queues} />
        </Box>
      )}
    </Box>
  );
}

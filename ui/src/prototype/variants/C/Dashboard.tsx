// PROTOTYPE (#29), throwaway: variant C's Dashboard. One sentence of health,
// one chart of throughput across all queues, then the queues as a list where
// each row is the queue's shape: a proportional bar of its seven states.
import { MouseEvent, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import { useTheme } from "@mui/material/styles";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import PauseIcon from "@mui/icons-material/Pause";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DailyStat, Queue } from "../../../api";
import {
  monoFont,
  ProtoLink,
  queueDetailsPath,
  useProto,
  useQueues,
  useQueueStats,
  useStubAction,
} from "../../shared";
import { DistributionBar, StateLegend } from "./StateBar";
import { Column, fmtBytes, fmtNum, fmtPct, Pill, SectionLabel, useDestructive } from "./ui";

const ranges = [7, 30, 90] as const;
type Range = (typeof ranges)[number];

// The grid of a queue row: the bar takes the rest, the numbers a fixed column.
const rowGrid = "minmax(0,1fr) 84px 84px 92px 72px 36px";

export default function Dashboard() {
  const queuesQuery = useQueues();
  const queues = queuesQuery.data?.queues;
  return (
    <Column>
      <HealthLine queues={queues} />
      <Throughput queues={queues} />
      <SectionLabel right={<StateLegend />}>Queues</SectionLabel>
      {queuesQuery.isError ? (
        <Box sx={{ py: 3, color: "error.main" }}>Could not load the queues.</Box>
      ) : (
        <QueueList queues={queues} />
      )}
    </Column>
  );
}

function HealthLine({ queues }: { queues?: Queue[] }) {
  if (!queues) {
    return <Skeleton variant="text" width={520} sx={{ fontSize: 22 }} />;
  }
  const paused = queues.filter((q) => q.paused).length;
  const processed = queues.reduce((n, q) => n + q.processed, 0);
  const failed = queues.reduce((n, q) => n + q.failed, 0);
  const tasks = queues.reduce((n, q) => n + q.size, 0);
  const num = (n: string) => (
    <Box component="span" sx={{ fontFamily: monoFont, fontWeight: 600, letterSpacing: "-0.02em" }}>
      {n}
    </Box>
  );
  const dot = (
    <Box component="span" sx={{ color: "text.disabled", px: 1.25 }}>
      ·
    </Box>
  );
  return (
    <Box
      component="h1"
      sx={{ m: 0, fontSize: 20, fontWeight: 400, color: "text.secondary", lineHeight: 1.4 }}
    >
      <Box component="span" sx={{ color: "text.primary" }}>
        {num(fmtNum(queues.length))} queues
      </Box>
      {dot}
      {num(fmtNum(tasks))} tasks
      {dot}
      <Box component="span" sx={{ color: paused > 0 ? "text.primary" : undefined }}>
        {num(fmtNum(paused))} paused
      </Box>
      {dot}
      {num(fmtNum(processed))} processed today
      {dot}
      <Box component="span" sx={{ color: failed > 0 ? "error.main" : undefined }}>
        {num(fmtPct(failed, processed))} failed
      </Box>
    </Box>
  );
}

interface Point {
  date: string;
  processed: number;
  failed: number;
}

// Daily stats of every queue, summed per day, today's numbers taken from the
// (polled) queue list as the current Dashboard does.
function chartData(
  queues: Queue[],
  stats: { [q: string]: DailyStat[] },
  days: number
): Point[] {
  const byDate: { [d: string]: Point } = {};
  for (const qname in stats) {
    const live = queues.find((q) => q.queue === qname);
    for (const s of stats[qname]) {
      const isToday =
        live && new Date(s.date).toISOString().slice(0, 10) === new Date(live.timestamp).toISOString().slice(0, 10);
      const processed = isToday ? live.processed : s.processed;
      const failed = isToday ? live.failed : s.failed;
      const p = (byDate[s.date] ??= { date: s.date, processed: 0, failed: 0 });
      p.processed += processed;
      p.failed += failed;
    }
  }
  return Object.values(byDate)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .slice(-days);
}

function Throughput({ queues }: { queues?: Queue[] }) {
  const [range, setRange] = useState<Range>(7);
  const stats = useQueueStats();
  const { tokens } = useProto();
  const theme = useTheme();
  const data = useMemo(
    () => (queues && stats.data ? chartData(queues, stats.data.stats, range) : []),
    [queues, stats.data, range]
  );
  const total = data.reduce((n, p) => n + p.processed, 0);
  const failed = data.reduce((n, p) => n + p.failed, 0);
  const accent = tokens.accent;
  const err = theme.palette.error.main;

  return (
    <>
      <SectionLabel
        right={
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <Box sx={{ fontSize: 12, color: "text.secondary", whiteSpace: "nowrap" }}>
              <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>
                {fmtNum(total)}
              </Box>{" "}
              processed ·{" "}
              <Box component="span" sx={{ fontFamily: monoFont, color: failed ? "error.main" : "text.primary" }}>
                {fmtNum(failed)}
              </Box>{" "}
              failed
            </Box>
            <Box
              sx={{
                display: "flex",
                border: 1,
                borderColor: "divider",
                borderRadius: "5px",
                overflow: "hidden",
              }}
            >
              {ranges.map((r) => (
                <Box
                  key={r}
                  component="button"
                  onClick={() => setRange(r)}
                  sx={{
                    border: 0,
                    px: 1,
                    py: 0.25,
                    fontFamily: monoFont,
                    fontSize: 11.5,
                    cursor: "pointer",
                    bgcolor: r === range ? tokens.sunken : "transparent",
                    color: r === range ? "text.primary" : "text.secondary",
                    fontWeight: r === range ? 600 : 400,
                    "& + &": { borderLeft: 1, borderColor: "divider" },
                  }}
                >
                  {r}d
                </Box>
              ))}
            </Box>
          </Box>
        }
      >
        Throughput, all queues
      </SectionLabel>
      <Box sx={{ height: 180, mx: -1 }}>
        {data.length === 0 ? (
          <Skeleton variant="rectangular" height={180} sx={{ borderRadius: "6px" }} />
        ) : (
          <ResponsiveContainer>
            <AreaChart data={data} margin={{ top: 8, right: 20, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="flow-ok" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accent} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={accent} stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="flow-err" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={err} stopOpacity={0.45} />
                  <stop offset="100%" stopColor={err} stopOpacity={0.1} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={tokens.border} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={{ stroke: tokens.border }}
                tick={{ fill: tokens.textMuted, fontSize: 11, fontFamily: monoFont }}
                tickFormatter={(d: string) =>
                  new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
                }
                minTickGap={24}
              />
              <YAxis
                width={36}
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                tick={{ fill: tokens.textMuted, fontSize: 11, fontFamily: monoFont }}
              />
              <Tooltip
                cursor={{ stroke: tokens.borderStrong }}
                contentStyle={{
                  background: tokens.surface,
                  border: `1px solid ${tokens.border}`,
                  borderRadius: 6,
                  fontSize: 12,
                  fontFamily: monoFont,
                  boxShadow: "none",
                }}
                labelStyle={{ color: tokens.textMuted, marginBottom: 4 }}
              />
              <Area
                type="monotone"
                dataKey="processed"
                stroke={accent}
                strokeWidth={1.5}
                fill="url(#flow-ok)"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="failed"
                stroke={err}
                strokeWidth={1.5}
                fill="url(#flow-err)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </Box>
    </>
  );
}

function QueueList({ queues }: { queues?: Queue[] }) {
  const head = {
    fontSize: 11,
    fontWeight: 500,
    color: "text.secondary",
    textAlign: "right",
  } as const;
  return (
    <Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: rowGrid,
          columnGap: 2,
          px: 1.5,
          pb: 0.75,
        }}
      >
        <Box sx={{ ...head, textAlign: "left" }}>Queue · state of its tasks</Box>
        <Box sx={head}>Latency</Box>
        <Box sx={head}>Memory</Box>
        <Box sx={head}>Processed</Box>
        <Box sx={head}>Failed</Box>
        <Box />
      </Box>
      <Box sx={{ borderTop: 1, borderColor: "divider" }}>
        {!queues
          ? [0, 1, 2, 3].map((i) => (
              <Box key={i} sx={{ px: 1.5, py: 1.75, borderBottom: 1, borderColor: "divider" }}>
                <Skeleton width={120} />
                <Skeleton variant="rectangular" height={10} sx={{ mt: 1 }} />
              </Box>
            ))
          : queues.length === 0
            ? (
                <Box sx={{ py: 4, textAlign: "center", color: "text.secondary" }}>
                  No queues yet. They appear once a task is enqueued.
                </Box>
              )
            : queues.map((q) => <QueueRow key={q.queue} queue={q} />)}
      </Box>
    </Box>
  );
}

function QueueRow({ queue: q }: { queue: Queue }) {
  const stub = useStubAction();
  const destroy = useDestructive();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const num = { fontFamily: monoFont, fontSize: 12.5, textAlign: "right" } as const;
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: rowGrid,
        columnGap: 2,
        alignItems: "center",
        px: 1.5,
        py: 1.5,
        borderBottom: 1,
        borderColor: "divider",
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.875 }}>
          <Box
            component={ProtoLink}
            to={queueDetailsPath(q.queue)}
            sx={{
              fontFamily: monoFont,
              fontSize: 14,
              fontWeight: 600,
              color: "text.primary",
              textDecoration: "none",
              "&:hover": { color: "primary.main" },
            }}
          >
            {q.queue}
          </Box>
          {q.paused && (
            <Pill sx={{ color: "text.primary", borderColor: "text.secondary" }}>
              <PauseIcon sx={{ fontSize: 12 }} />
              Paused
            </Pill>
          )}
          <Box sx={{ fontSize: 12, color: "text.secondary" }}>
            <Box component="span" sx={{ fontFamily: monoFont }}>
              {fmtNum(q.size)}
            </Box>{" "}
            tasks
            {q.groups > 0 && (
              <>
                {" · "}
                <Box component="span" sx={{ fontFamily: monoFont }}>
                  {q.groups}
                </Box>{" "}
                {q.groups === 1 ? "group" : "groups"}
              </>
            )}
          </Box>
        </Box>
        <Box sx={{ opacity: q.paused ? 0.45 : 1 }}>
          <DistributionBar queue={q} />
        </Box>
      </Box>
      <Box sx={num}>{q.display_latency}</Box>
      <Box sx={{ ...num, color: "text.secondary" }}>{fmtBytes(q.memory_usage_bytes)}</Box>
      <Box sx={num}>{fmtNum(q.processed)}</Box>
      <Box sx={{ ...num, color: q.failed > 0 ? "error.main" : "text.disabled" }}>
        {fmtNum(q.failed)}
      </Box>
      <Box sx={{ textAlign: "right" }}>
        <IconButton
          size="small"
          aria-label={`Actions for ${q.queue}`}
          onClick={(e: MouseEvent<HTMLElement>) => setAnchor(e.currentTarget)}
        >
          <MoreHorizIcon fontSize="small" />
        </IconButton>
        <Menu
          anchorEl={anchor}
          open={!!anchor}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
        >
          <MenuItem
            sx={{ fontSize: 13 }}
            onClick={() => {
              setAnchor(null);
              stub(q.paused ? `Resume ${q.queue}` : `Pause ${q.queue}`)();
            }}
          >
            {q.paused ? "Resume queue" : "Pause queue"}
          </MenuItem>
          <MenuItem
            sx={{ fontSize: 13, color: "error.main" }}
            onClick={() => {
              setAnchor(null);
              destroy(
                `Delete ${q.queue}`,
                `Delete queue "${q.queue}"?`,
                <>
                  You can only delete a queue that has no active tasks. Every pending, scheduled, retry,
                  archived and completed task in it is deleted too ({fmtNum(q.size)} tasks).
                </>,
                "Delete queue"
              )();
            }}
          >
            Delete queue…
          </MenuItem>
        </Menu>
      </Box>
    </Box>
  );
}

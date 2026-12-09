// PROTOTYPE (#29), throwaway: variant B's Dashboard. Two panes: the queue
// list on the left (pick one, or "All queues"), the selection in detail on
// the right. The selection lives in ?q=.
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { useTheme } from "@mui/material/styles";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import prettyBytes from "pretty-bytes";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Queue, TaskInfo } from "../../../api";
import { TaskState } from "../../../types/taskState";
import {
  durationBefore,
  monoFont,
  ProtoLink,
  queueDetailsPath,
  StateChip,
  StateDot,
  stateLabel,
  stateTone,
  taskStates,
  timeAgo,
  useProto,
  useQueues,
  useQueueStats,
  useStubAction,
  useTasksPage,
} from "../../shared";
import { deleteQueueAsk, useGuarded } from "./Feedback";
import {
  ActionButton,
  Hint,
  Label,
  num,
  Pane,
  PaneBody,
  PaneHeader,
  PausedMark,
} from "./ui";

const ALL = "";

export default function Dashboard() {
  const { data, isPending } = useQueues();
  const [params, setParams] = useSearchParams();
  const queues = data?.queues ?? [];
  const requested = params.get("q") ?? ALL;
  // A ?q= for a queue that's gone falls back to the aggregate.
  const selected = queues.some((q) => q.queue === requested) ? requested : ALL;
  const select = (q: string) => {
    const next = new URLSearchParams(params);
    if (q === ALL) next.delete("q");
    else next.set("q", q);
    setParams(next, { replace: true });
  };

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: "flex" }}>
      <Pane sx={{ width: 340, flexShrink: 0 }}>
        <QueueList
          queues={queues}
          loading={isPending}
          selected={selected}
          onSelect={select}
        />
      </Pane>
      <Pane sx={{ flex: 1 }}>
        {isPending ? null : queues.length === 0 ? (
          <Hint>No queues yet. A queue appears once a task is enqueued to it.</Hint>
        ) : (
          <QueueDetail
            key={selected}
            qname={selected}
            queue={
              selected === ALL
                ? aggregate(queues)
                : queues.find((q) => q.queue === selected)!
            }
            allQueues={queues}
            pausedCount={queues.filter((q) => q.paused).length}
          />
        )}
      </Pane>
    </Box>
  );
}

function aggregate(queues: Queue[]): Queue {
  const sum = (k: keyof Queue) =>
    queues.reduce((n, q) => n + (q[k] as number), 0);
  const maxLatency = queues.reduce(
    (m, q) => (q.latency_msec > m.latency_msec ? q : m),
    queues[0]
  );
  return {
    queue: "All queues",
    paused: false,
    size: sum("size"),
    groups: sum("groups"),
    latency_msec: maxLatency?.latency_msec ?? 0,
    display_latency: maxLatency?.display_latency ?? "0s",
    memory_usage_bytes: sum("memory_usage_bytes"),
    active: sum("active"),
    pending: sum("pending"),
    aggregating: sum("aggregating"),
    scheduled: sum("scheduled"),
    retry: sum("retry"),
    archived: sum("archived"),
    completed: sum("completed"),
    processed: sum("processed"),
    failed: sum("failed"),
    timestamp: "",
  };
}

/* ------------------------------------------------------------ left pane */

const listCols = "1fr 56px 64px";

function QueueList({
  queues,
  loading,
  selected,
  onSelect,
}: {
  queues: Queue[];
  loading: boolean;
  selected: string;
  onSelect: (q: string) => void;
}) {
  const { tokens } = useProto();
  const all = useMemo(() => aggregate(queues), [queues]);
  return (
    <>
      <PaneHeader>
        <Box sx={{ fontSize: 13, fontWeight: 600 }}>Queues</Box>
        <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>
          {loading ? "" : queues.length}
        </Box>
      </PaneHeader>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: listCols,
          px: 1.5,
          py: 0.5,
          borderBottom: `1px solid ${tokens.border}`,
          bgcolor: tokens.sunken,
        }}
      >
        <Label>Queue</Label>
        <Label sx={{ textAlign: "right" }}>Size</Label>
        <Label sx={{ textAlign: "right" }}>Latency</Label>
      </Box>
      <PaneBody>
        {!loading && (
          <>
            <QueueRow
              name="All queues"
              sub={`${queues.length} queues`}
              size={all.size}
              latency={queues.length ? shortLatency(all.latency_msec) : "–"}
              selected={selected === ALL}
              onClick={() => onSelect(ALL)}
              aggregate
            />
            {queues.map((q) => (
              <QueueRow
                key={q.queue}
                name={q.queue}
                paused={q.paused}
                size={q.size}
                latency={shortLatency(q.latency_msec)}
                sub={attention(q)}
                selected={selected === q.queue}
                onClick={() => onSelect(q.queue)}
              />
            ))}
          </>
        )}
      </PaneBody>
    </>
  );
}

// shortLatency fits the list's column: "9m32s", "1.2s", "340ms", "2h05m".
function shortLatency(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m${String(Math.floor(s % 60)).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}m`;
}

// attention is the second line of a queue row: what an operator scans for.
function attention(q: Queue): string {
  const parts: string[] = [];
  if (q.active) parts.push(`${q.active} active`);
  if (q.retry) parts.push(`${q.retry} retry`);
  if (q.archived) parts.push(`${q.archived} archived`);
  if (!parts.length) parts.push(q.size ? `${q.pending} pending` : "idle");
  return parts.join(" · ");
}

function QueueRow({
  name,
  sub,
  paused,
  size,
  latency,
  selected,
  onClick,
  aggregate,
}: {
  name: string;
  sub: string;
  paused?: boolean;
  size: number;
  latency: string;
  selected: boolean;
  onClick: () => void;
  aggregate?: boolean;
}) {
  const { tokens } = useProto();
  return (
    <ButtonBase
      onClick={onClick}
      sx={{
        width: "100%",
        display: "grid",
        gridTemplateColumns: listCols,
        alignItems: "center",
        textAlign: "left",
        px: 1.5,
        py: 0.875,
        borderBottom: `1px solid ${tokens.border}`,
        borderLeft: `3px solid ${selected ? tokens.accent : "transparent"}`,
        pl: "9px",
        bgcolor: selected ? tokens.sunken : "transparent",
        "&:hover": { bgcolor: tokens.sunken },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          <Box
            component="span"
            sx={{
              fontFamily: aggregate ? undefined : monoFont,
              fontSize: 13,
              fontWeight: aggregate ? 600 : 500,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              color: paused ? tokens.textMuted : tokens.text,
            }}
          >
            {name}
          </Box>
          {paused && <PausedMark compact />}
        </Box>
        <Box sx={{ fontSize: 11.5, color: tokens.textMuted, mt: 0.125 }}>{sub}</Box>
      </Box>
      <Box sx={{ fontFamily: monoFont, fontSize: 13, textAlign: "right" }}>
        {num(size)}
      </Box>
      <Box
        sx={{
          fontFamily: monoFont,
          fontSize: 11,
          textAlign: "right",
          color: tokens.textMuted,
          whiteSpace: "nowrap",
        }}
      >
        {latency}
      </Box>
    </ButtonBase>
  );
}

/* ----------------------------------------------------------- right pane */

function QueueDetail({
  qname,
  queue,
  allQueues,
  pausedCount,
}: {
  qname: string;
  queue: Queue;
  allQueues: Queue[];
  pausedCount: number;
}) {
  const queueCount = allQueues.length;
  const { tokens } = useProto();
  const stub = useStubAction();
  const guarded = useGuarded();
  const isAll = qname === ALL;
  const errorRate = queue.processed
    ? `${((queue.failed / queue.processed) * 100).toFixed(1)}%`
    : "–";
  return (
    <>
      <PaneHeader sx={{ minHeight: 56, px: 2.5, gap: 1.5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
              component="h1"
              sx={{
                m: 0,
                fontSize: 18,
                fontWeight: 600,
                fontFamily: isAll ? undefined : monoFont,
                letterSpacing: isAll ? "-0.01em" : 0,
              }}
            >
              {queue.queue}
            </Box>
            {queue.paused && <PausedMark />}
          </Box>
          <Box sx={{ fontSize: 12, color: tokens.textMuted }}>
            {isAll
              ? `${queueCount} queues${pausedCount ? ` · ${pausedCount} paused` : ""} · latency is the highest of any queue`
              : queue.paused
                ? "Paused: workers don't pick up its tasks until it is resumed"
                : `${num(queue.groups)} aggregation groups`}
          </Box>
        </Box>
        <Box sx={{ flex: 1 }} />
        {!isAll && (
          <>
            {queue.paused ? (
              <ActionButton
                label="Resume"
                icon={<PlayArrowIcon />}
                onClick={stub(`Resume queue ${qname}`)}
              />
            ) : (
              <ActionButton
                label="Pause"
                icon={<PauseIcon />}
                onClick={stub(`Pause queue ${qname}`)}
              />
            )}
            <ActionButton
              kind="delete"
              label="Delete queue"
              icon={<DeleteOutlineIcon />}
              onClick={guarded(`Delete queue ${qname}`, deleteQueueAsk(qname, queue.size))}
            />
            <ProtoLink to={queueDetailsPath(qname)} style={{ textDecoration: "none" }}>
              <ActionButton
                primary
                label="Open tasks"
                icon={<ArrowForwardIcon />}
                onClick={() => undefined}
              />
            </ProtoLink>
          </>
        )}
      </PaneHeader>
      <PaneBody sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Box>
          <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, mb: 1 }}>
            <Label>Tasks by state</Label>
            <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>
              {num(queue.size)} in queue
            </Box>
            {!isAll && (
              <Box sx={{ ml: "auto", fontSize: 12, color: tokens.textMuted }}>
                Click a state to open its tasks
              </Box>
            )}
          </Box>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
              border: `1px solid ${tokens.border}`,
              borderRadius: "6px",
              overflow: "hidden",
              "& > div + div": { borderLeft: `1px solid ${tokens.border}` },
            }}
          >
            {taskStates.map((s) => (
              <StateTile
                key={s}
                state={s}
                count={queue[s]}
                to={isAll ? undefined : queueDetailsPath(qname, s)}
              />
            ))}
          </Box>
        </Box>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            border: `1px solid ${tokens.border}`,
            borderRadius: "6px",
            "& > div + div": { borderLeft: `1px solid ${tokens.border}` },
          }}
        >
          <Figure label={isAll ? "Max latency" : "Latency"} value={queue.display_latency} />
          <Figure label="Memory" value={prettyBytes(queue.memory_usage_bytes)} />
          <Figure label="Processed today" value={num(queue.processed)} />
          <Figure label="Failed today" value={num(queue.failed)} />
          <Figure label="Error rate today" value={errorRate} />
        </Box>

        <HistoryChart qname={qname} />

        <Attention queues={isAll ? allQueues : [queue]} showQueue={isAll} />
      </PaneBody>
    </>
  );
}

function StateTile({
  state,
  count,
  to,
}: {
  state: TaskState;
  count: number;
  to?: string;
}) {
  const { tokens, mode } = useProto();
  const tone = stateTone(state, mode);
  const body = (
    <Box
      sx={{
        height: "100%",
        px: 1.5,
        pt: 1.25,
        pb: 1.5,
        borderTop: `3px solid ${tone.solid}`,
        color: tokens.text,
        transition: "background-color 120ms",
        "&:hover": to ? { bgcolor: tokens.sunken } : undefined,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          fontSize: 12,
          color: tokens.textMuted,
          fontWeight: 500,
        }}
      >
        <StateDot state={state} />
        {stateLabel[state]}
      </Box>
      <Box
        sx={{
          mt: 0.75,
          fontFamily: monoFont,
          fontSize: 26,
          fontWeight: 500,
          lineHeight: 1.1,
          color: count ? tokens.text : tokens.textFaint,
        }}
      >
        {num(count)}
      </Box>
    </Box>
  );
  const cellSx = { minWidth: 0 };
  return to ? (
    <Box sx={cellSx}>
      <ProtoLink to={to} style={{ textDecoration: "none", display: "block", height: "100%" }}>
        {body}
      </ProtoLink>
    </Box>
  ) : (
    <Box sx={cellSx}>{body}</Box>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  const { tokens } = useProto();
  return (
    <Box sx={{ px: 1.5, py: 1.25, minWidth: 0 }}>
      <Box sx={{ fontSize: 12, color: tokens.textMuted }}>{label}</Box>
      <Box sx={{ fontFamily: monoFont, fontSize: 16, fontWeight: 500, mt: 0.25 }}>
        {value}
      </Box>
    </Box>
  );
}

/* --------------------------------------------------------------- chart */

function HistoryChart({ qname }: { qname: string }) {
  const { tokens } = useProto();
  const theme = useTheme();
  const { data, isPending } = useQueueStats();
  const [days, setDays] = useState(7);
  const rows = useMemo(() => {
    if (!data) return [];
    const byDate: Record<string, { date: string; succeeded: number; failed: number }> = {};
    for (const [q, stats] of Object.entries(data.stats)) {
      if (qname !== ALL && q !== qname) continue;
      for (const s of stats) {
        const r = (byDate[s.date] ??= { date: s.date, succeeded: 0, failed: 0 });
        r.succeeded += s.processed - s.failed;
        r.failed += s.failed;
      }
    }
    return Object.values(byDate)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-days);
  }, [data, qname, days]);
  const totals = rows.reduce(
    (t, r) => ({ s: t.s + r.succeeded, f: t.f + r.failed }),
    { s: 0, f: 0 }
  );

  return (
    <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: "6px" }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          px: 1.5,
          py: 1,
          borderBottom: `1px solid ${tokens.border}`,
        }}
      >
        <Label>Processed vs failed</Label>
        <Legend color={tokens.accent} label="Succeeded" value={totals.s} />
        <Legend color={theme.palette.error.main} label="Failed" value={totals.f} />
        <Box sx={{ flex: 1 }} />
        <ToggleButtonGroup
          size="small"
          exclusive
          value={days}
          onChange={(_, v) => v && setDays(v)}
          sx={{
            "& .MuiToggleButton-root": {
              py: 0.125,
              px: 1,
              fontSize: 12,
              fontFamily: monoFont,
              borderColor: tokens.border,
              color: tokens.textMuted,
            },
            "& .Mui-selected": {
              color: `${tokens.text} !important`,
              bgcolor: `${tokens.sunken} !important`,
            },
          }}
        >
          <ToggleButton value={7}>7d</ToggleButton>
          <ToggleButton value={30}>30d</ToggleButton>
          <ToggleButton value={90}>90d</ToggleButton>
        </ToggleButtonGroup>
      </Box>
      <Box sx={{ height: 200, px: 1, pt: 2, pb: 1 }}>
        {isPending ? null : (
          <ResponsiveContainer>
            <BarChart data={rows} barCategoryGap={days > 30 ? 1 : "25%"}>
              <CartesianGrid vertical={false} stroke={tokens.border} />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => d.slice(5)}
                minTickGap={16}
                tick={{ fontSize: 11, fontFamily: monoFont, fill: tokens.textMuted }}
                axisLine={{ stroke: tokens.border }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                width={32}
                tick={{ fontSize: 11, fontFamily: monoFont, fill: tokens.textMuted }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: tokens.sunken }}
                contentStyle={{
                  background: tokens.surface,
                  border: `1px solid ${tokens.border}`,
                  borderRadius: 6,
                  fontSize: 12,
                  fontFamily: monoFont,
                }}
                labelStyle={{ color: tokens.text }}
              />
              <Bar dataKey="succeeded" stackId="a" fill={tokens.accent} isAnimationActive={false} />
              <Bar
                dataKey="failed"
                stackId="a"
                fill={theme.palette.error.main}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Box>
    </Box>
  );
}

function Legend({ color, label, value }: { color: string; label: string; value: number }) {
  const { tokens } = useProto();
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, fontSize: 12 }}>
      <Box sx={{ width: 8, height: 8, borderRadius: "2px", bgcolor: color }} />
      <Box component="span" sx={{ color: tokens.textMuted }}>
        {label}
      </Box>
      <Box component="span" sx={{ fontFamily: monoFont }}>
        {num(value)}
      </Box>
    </Box>
  );
}

/* ------------------------------------------------------ needs attention */

// Attention lists the first retry and archived tasks of the selection, each
// a link straight into the queue page's inspector.
function Attention({ queues, showQueue }: { queues: Queue[]; showQueue: boolean }) {
  const { tokens } = useProto();
  const failing = queues.filter((q) => q.retry + q.archived > 0);
  const total = failing.reduce((n, q) => n + q.retry + q.archived, 0);
  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, mb: 1 }}>
        <Label>Needs attention</Label>
        <Box sx={{ fontSize: 12, color: tokens.textMuted }}>
          {total ? (
            <>
              <Box component="span" sx={{ fontFamily: monoFont }}>
                {num(total)}
              </Box>{" "}
              retry and archived tasks · open one to inspect it
            </>
          ) : (
            "nothing failing"
          )}
        </Box>
      </Box>
      {failing.length > 0 && (
        <Box
          sx={{
            border: `1px solid ${tokens.border}`,
            borderRadius: "6px",
            overflow: "hidden",
            "& > a:last-of-type": { borderBottom: 0 },
          }}
        >
          {failing.map((q) => (
            <AttentionRows
              key={q.queue}
              queue={q}
              showQueue={showQueue}
              limit={showQueue ? 2 : 5}
            />
          ))}
        </Box>
      )}
    </Box>
  );
}

function AttentionRows({
  queue,
  showQueue,
  limit,
}: {
  queue: Queue;
  showQueue: boolean;
  limit: number;
}) {
  const retry = useTasksPage(queue.queue, "retry", { size: limit, page: 1 });
  const archived = useTasksPage(queue.queue, "archived", { size: limit, page: 1 });
  const rows = [
    ...(queue.retry ? (retry.data?.tasks ?? []).map((t) => ({ t, s: "retry" as const })) : []),
    ...(queue.archived
      ? (archived.data?.tasks ?? []).map((t) => ({ t, s: "archived" as const }))
      : []),
  ];
  return (
    <>
      {rows.map(({ t, s }) => (
        <AttentionRow key={`${s}:${t.id}`} task={t} state={s} showQueue={showQueue} />
      ))}
    </>
  );
}

function AttentionRow({
  task,
  state,
  showQueue,
}: {
  task: TaskInfo;
  state: "retry" | "archived";
  showQueue: boolean;
}) {
  const { tokens } = useProto();
  const cols = showQueue ? "96px 92px 120px 1fr 110px" : "96px 120px 1fr 110px";
  const when =
    state === "retry"
      ? task.next_process_at
        ? `next ${durationBefore(task.next_process_at)}`
        : ""
      : task.last_failed_at && timeAgo(task.last_failed_at) !== "-"
        ? `failed ${timeAgo(task.last_failed_at)}`
        : "";
  const err = task.error_message.split("\n", 1)[0];
  const ellipsis = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;
  return (
    <Box
      component={ProtoLink}
      to={`${queueDetailsPath(task.queue, state)}&task=${encodeURIComponent(task.id)}`}
      sx={{
        display: "grid",
        gridTemplateColumns: cols,
        alignItems: "center",
        gap: 1.5,
        px: 1.5,
        py: 0.75,
        fontSize: 12,
        color: tokens.text,
        textDecoration: "none",
        borderBottom: `1px solid ${tokens.border}`,
        "&:hover": { bgcolor: tokens.sunken },
      }}
    >
      <StateChip state={state} sx={{ justifySelf: "start" }} />
      {showQueue && (
        <Box sx={{ fontFamily: monoFont, color: tokens.textMuted, ...ellipsis }}>{task.queue}</Box>
      )}
      <Box sx={{ fontFamily: monoFont, fontWeight: 600, ...ellipsis }}>{task.id}</Box>
      <Box
        sx={{
          fontFamily: err ? monoFont : undefined,
          fontSize: 11.5,
          color: err ? tokens.textMuted : tokens.textFaint,
          ...ellipsis,
        }}
      >
        {err || "no error message"}
      </Box>
      <Box sx={{ color: tokens.textMuted, textAlign: "right", whiteSpace: "nowrap" }}>{when}</Box>
    </Box>
  );
}

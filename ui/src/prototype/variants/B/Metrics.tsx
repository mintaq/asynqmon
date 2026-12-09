// PROTOTYPE (#29), throwaway: variant B's Metrics. A rail with the time
// window and the queues; the charts on the right. One queue is in focus:
// its line is drawn in the accent, every other queue's in grey, so nine
// charts read as one question ("how is this queue doing?") without a
// legend of colours. ?duration= (seconds), ?end= (unix seconds; absent =
// live), ?queues= (filter), ?focus= (queue).
import { useEffect, useMemo, useState } from "react";
import { focusManager } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import prettyBytes from "pretty-bytes";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MetricsResponse, PrometheusMetricsResponse } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import { currentUnixtime } from "../../../utils";
import {
  monoFont,
  useProto,
  useProtoMetrics,
  useQueueNames,
} from "../../shared";
import {
  absTime,
  CodeBlock,
  Hint,
  Label,
  Pane,
  PaneBody,
  PaneHeader,
  Segmented,
  useParamSetter,
} from "./ui";

const durations = [
  { value: 3600, label: "1h" },
  { value: 6 * 3600, label: "6h" },
  { value: 86400, label: "1d" },
  { value: 8 * 86400, label: "8d" },
  { value: 30 * 86400, label: "30d" },
];

type Fmt = (v: number) => string;
const count: Fmt = (v) => Math.round(v).toLocaleString();
const perSec: Fmt = (v) => `${v.toFixed(2)}/s`;
const pct: Fmt = (v) => `${(v * 100).toFixed(1)}%`;
const secs: Fmt = (v) => `${v.toFixed(1)}s`;
const bytes: Fmt = (v) => {
  try {
    return prettyBytes(v);
  } catch {
    return `${v}B`;
  }
};

const charts: {
  key: keyof MetricsResponse;
  title: string;
  desc: string;
  fmt: Fmt;
}[] = [
  {
    key: "tasks_processed_per_second",
    title: "Processed",
    desc: "tasks processed per second (succeeded and failed)",
    fmt: perSec,
  },
  {
    key: "tasks_failed_per_second",
    title: "Failed",
    desc: "tasks failed per second",
    fmt: perSec,
  },
  {
    key: "error_rate",
    title: "Error rate",
    desc: "share of processed tasks that failed",
    fmt: pct,
  },
  {
    key: "queue_latency_seconds",
    title: "Latency",
    desc: "age of the oldest pending task",
    fmt: secs,
  },
  {
    key: "queue_size",
    title: "Queue size",
    desc: "tasks in the queue, every state",
    fmt: count,
  },
  {
    key: "queue_memory_usage_approx_bytes",
    title: "Memory",
    desc: "approximate, from a sample of tasks",
    fmt: bytes,
  },
  {
    key: "pending_tasks_by_queue",
    title: "Pending",
    desc: "pending tasks",
    fmt: count,
  },
  {
    key: "retry_tasks_by_queue",
    title: "Retry",
    desc: "tasks waiting to be retried",
    fmt: count,
  },
  {
    key: "archived_tasks_by_queue",
    title: "Archived",
    desc: "tasks that gave up",
    fmt: count,
  },
];

// axisFmt drops the trailing zeros the value format keeps ("12/s", "0.3/s").
function axisFmt(fmt: Fmt, v: number): string {
  if (fmt === perSec) return `${Number(v.toFixed(2))}/s`;
  if (fmt === secs) return `${Number(v.toFixed(1))}s`;
  if (fmt === pct) return `${Number((v * 100).toFixed(1))}%`;
  return fmt(v);
}

function label(d: number) {
  return (
    durations.find((x) => x.value === d)?.label ?? `${Math.round(d / 60)}m`
  );
}

export default function Metrics() {
  const { tokens } = useProto();
  const poll = usePollIntervalMs();
  const [params, setParam] = useParamSetter();
  const duration = Number(params.get("duration")) || 3600;
  const endParam = params.get("end");
  const live = !endParam;

  // Live: the window moves to now every poll interval, but not while the
  // tab is hidden (as the real MetricsFetchControls does).
  const [now, setNow] = useState(currentUnixtime());
  useEffect(() => {
    if (!live) return;
    setNow(currentUnixtime());
    const id = setInterval(() => {
      if (focusManager.isFocused()) setNow(currentUnixtime());
    }, poll);
    return () => clearInterval(id);
  }, [live, poll]);
  const end = live ? now : Number(endParam);

  const { data: names = [] } = useQueueNames({ poll: false });
  const filter = (params.get("queues") ?? "")
    .split(",")
    .filter((q) => names.includes(q));
  const shown = filter.length ? filter : names;
  const focusParam = params.get("focus") ?? "";
  const focus = shown.includes(focusParam) ? focusParam : (shown[0] ?? "");
  const m = useProtoMetrics(end, duration, filter, names);

  const toggleQueue = (q: string) => {
    const next = shown.includes(q)
      ? shown.filter((x) => x !== q)
      : [...shown, q];
    if (next.length === 0) return; // keep at least one
    setParam({
      queues:
        next.length === names.length
          ? null
          : names.filter((n) => next.includes(n)).join(","),
    });
  };

  const shift = (dir: -1 | 1) => {
    const target = end + dir * duration;
    if (target >= currentUnixtime()) setParam({ end: null });
    else setParam({ end: String(target) });
  };

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: "flex" }}>
      {m.configured && (
        <Pane sx={{ width: 248, flexShrink: 0 }}>
          <PaneBody sx={{ display: "flex", flexDirection: "column" }}>
            <Box
              sx={{
                p: 1.5,
                borderBottom: `1px solid ${tokens.border}`,
                display: "flex",
                flexDirection: "column",
                gap: 1.25,
              }}
            >
              <Label>Window</Label>
              <Segmented
                mono
                value={duration}
                options={durations}
                onChange={(v) => setParam({ duration: String(v) })}
              />
              <Segmented
                value={live ? "live" : "frozen"}
                options={[
                  { value: "live", label: "Live" },
                  { value: "frozen", label: "Frozen" },
                ]}
                onChange={(v) =>
                  setParam({
                    end: v === "live" ? null : String(currentUnixtime()),
                  })
                }
              />
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.25 }}>
                <IconButton
                  size="small"
                  onClick={() => shift(-1)}
                  title={`Back ${label(duration)}`}
                >
                  <ChevronLeftIcon sx={{ fontSize: 18 }} />
                </IconButton>
                <Box
                  sx={{
                    flex: 1,
                    textAlign: "center",
                    fontFamily: monoFont,
                    fontSize: 11.5,
                    color: tokens.textMuted,
                  }}
                >
                  {live ? "ends now" : `ends ${absTime(end)}`}
                </Box>
                <IconButton
                  size="small"
                  disabled={live}
                  onClick={() => shift(1)}
                  title={`Forward ${label(duration)}`}
                >
                  <ChevronRightIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Box>
            </Box>
            <Box
              sx={{
                px: 1.5,
                pt: 1.5,
                pb: 0.5,
                display: "flex",
                alignItems: "baseline",
                gap: 1,
              }}
            >
              <Label>Queues</Label>
              <Box sx={{ fontSize: 12, color: tokens.textMuted }}>
                {filter.length ? `${shown.length} of ${names.length}` : "all"}
              </Box>
            </Box>
            {names.map((q) => {
              const on = shown.includes(q);
              const focused = q === focus;
              return (
                <Box
                  key={q}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    height: 30,
                    pr: 1,
                    borderLeft: `2px solid ${focused ? tokens.accent : "transparent"}`,
                    bgcolor: focused ? tokens.sunken : "transparent",
                  }}
                >
                  <Checkbox
                    size="small"
                    checked={on}
                    onChange={() => toggleQueue(q)}
                    sx={{ p: 0.5, ml: 0.5 }}
                  />
                  <ButtonBase
                    disabled={!on}
                    onClick={() => setParam({ focus: q })}
                    sx={{
                      flex: 1,
                      justifyContent: "flex-start",
                      height: "100%",
                      fontFamily: monoFont,
                      fontSize: 12.5,
                      fontWeight: focused ? 600 : 400,
                      color: on ? tokens.text : tokens.textFaint,
                    }}
                  >
                    {q}
                  </ButtonBase>
                  {focused && (
                    <Box
                      component="span"
                      sx={{
                        width: 14,
                        height: 2,
                        bgcolor: tokens.accent,
                        borderRadius: "1px",
                      }}
                    />
                  )}
                </Box>
              );
            })}
            <Box
              sx={{
                px: 1.5,
                py: 1.5,
                fontSize: 12,
                color: tokens.textMuted,
                lineHeight: 1.5,
              }}
            >
              Click a queue to focus it: its line is drawn in blue, the others
              in grey.
            </Box>
          </PaneBody>
        </Pane>
      )}
      <Pane sx={{ flex: 1, bgcolor: tokens.canvas }}>
        <PaneHeader sx={{ px: 2.5, bgcolor: tokens.surface }}>
          <Box component="h1" sx={{ m: 0, fontSize: 15, fontWeight: 600 }}>
            Metrics
          </Box>
          {m.configured && (
            <Box sx={{ fontSize: 12, color: tokens.textMuted }}>
              {live
                ? `last ${label(duration)} · live, moves every ${Math.round(poll / 1000)}s`
                : `${label(duration)} ending ${absTime(end)}`}
            </Box>
          )}
          <Box sx={{ flex: 1 }} />
          {m.configured && m.isSample && (
            <Box
              title="No Prometheus server in this setup: the prototype draws made-up series"
              sx={{
                px: 0.75,
                height: 20,
                display: "inline-flex",
                alignItems: "center",
                fontSize: 11,
                fontWeight: 600,
                color: tokens.textMuted,
                border: `1px dashed ${tokens.borderStrong}`,
                borderRadius: "4px",
              }}
            >
              sample data
            </Box>
          )}
        </PaneHeader>
        {!m.configured ? (
          <NotConfigured />
        ) : m.error ? (
          <Hint>
            Could not load metrics: {String((m.error as Error).message)}
          </Hint>
        ) : !m.data ? null : (
          <PaneBody sx={{ p: 2 }}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 2,
              }}
            >
              {charts.map((c) => (
                <ChartPanel
                  key={c.key}
                  title={c.title}
                  desc={c.desc}
                  fmt={c.fmt}
                  metrics={m.data![c.key]}
                  queues={shown}
                  focus={focus}
                  start={end - duration}
                  end={end}
                  onFocus={(q) => setParam({ focus: q })}
                />
              ))}
            </Box>
          </PaneBody>
        )}
      </Pane>
    </Box>
  );
}

function NotConfigured() {
  const { tokens } = useProto();
  return (
    <PaneBody sx={{ p: 4 }}>
      <Box sx={{ maxWidth: 560 }}>
        <Box sx={{ fontSize: 15, fontWeight: 600, mb: 0.75 }}>
          Prometheus isn't configured
        </Box>
        <Box
          sx={{ fontSize: 13, color: tokens.textMuted, lineHeight: 1.6, mb: 2 }}
        >
          Metrics are time series that Prometheus scrapes from asynqmon's
          exporter. Start asynqmon with the exporter on and tell it where
          Prometheus answers queries, then point Prometheus at its{" "}
          <code>/metrics</code>.
        </Box>
        <CodeBlock
          text={
            "asynqmon --enable-metrics-exporter \\\n  --prometheus-addr=http://localhost:9090"
          }
        />
        <Box sx={{ fontSize: 12.5, color: tokens.textMuted, mt: 2 }}>
          The current counts are always on the Queues page.
        </Box>
      </Box>
    </PaneBody>
  );
}

function ChartPanel({
  title,
  desc,
  fmt,
  metrics,
  queues,
  focus,
  start,
  end,
  onFocus,
}: {
  title: string;
  desc: string;
  fmt: Fmt;
  metrics: PrometheusMetricsResponse | undefined;
  queues: string[];
  focus: string;
  start: number;
  end: number;
  onFocus: (q: string) => void;
}) {
  const { tokens } = useProto();
  const { rows, last } = useMemo(() => {
    const byT = new Map<number, Record<string, number>>();
    const last: Record<string, number> = {};
    for (const s of metrics?.data?.result ?? []) {
      const q = s.metric.queue;
      if (!q || !queues.includes(q)) continue;
      for (const [t, v] of s.values) {
        const row = byT.get(t) ?? { t };
        row[q] = Number(v);
        byT.set(t, row);
      }
      const lv = s.values[s.values.length - 1];
      if (lv) last[q] = Number(lv[1]);
    }
    return { rows: Array.from(byT.values()).sort((a, b) => a.t - b.t), last };
  }, [metrics, queues]);
  // focused line last, so it draws on top
  const order = [
    ...queues.filter((q) => q !== focus),
    ...(queues.includes(focus) ? [focus] : []),
  ];
  const span = end - start;
  const tick = (t: number) => {
    const d = new Date(t * 1000);
    return span > 86400
      ? `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
      : d.toTimeString().slice(0, 5);
  };
  // the focused queue first, then the others by current value
  const ranked = Object.entries(last).sort((a, b) =>
    a[0] === focus ? -1 : b[0] === focus ? 1 : b[1] - a[1],
  );

  return (
    <Box
      sx={{
        bgcolor: tokens.surface,
        border: `1px solid ${tokens.border}`,
        borderRadius: "6px",
        minWidth: 0,
      }}
    >
      <Box
        sx={{
          px: 1.5,
          pt: 1.25,
          display: "flex",
          alignItems: "baseline",
          gap: 1,
        }}
      >
        <Box sx={{ fontSize: 13, fontWeight: 600 }}>{title}</Box>
        <Box
          sx={{
            fontSize: 12,
            color: tokens.textMuted,
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {desc}
        </Box>
        {focus in last && (
          <Box
            sx={{
              fontFamily: monoFont,
              fontSize: 14,
              fontWeight: 600,
              color: tokens.accent,
            }}
          >
            {fmt(last[focus])}
          </Box>
        )}
      </Box>
      <Box sx={{ height: 150, px: 0.5, pt: 1 }}>
        {metrics?.status === "error" ? (
          <Hint>{metrics.error}</Hint>
        ) : (
          <ResponsiveContainer>
            <LineChart data={rows}>
              <CartesianGrid vertical={false} stroke={tokens.border} />
              <XAxis
                dataKey="t"
                type="number"
                domain={[start, end]}
                tickFormatter={tick}
                minTickGap={40}
                tick={{
                  fontSize: 10.5,
                  fontFamily: monoFont,
                  fill: tokens.textMuted,
                }}
                axisLine={{ stroke: tokens.border }}
                tickLine={false}
              />
              <YAxis
                width={52}
                tickFormatter={(v: number) => axisFmt(fmt, v)}
                tick={{
                  fontSize: 10.5,
                  fontFamily: monoFont,
                  fill: tokens.textMuted,
                }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                labelFormatter={(t) => absTime(Number(t))}
                formatter={(v, name) => [fmt(Number(v)), String(name)]}
                itemSorter={(item) => -Number(item.value ?? 0)}
                contentStyle={{
                  background: tokens.surface,
                  border: `1px solid ${tokens.border}`,
                  borderRadius: 6,
                  fontSize: 11.5,
                  fontFamily: monoFont,
                }}
                labelStyle={{ color: tokens.textMuted }}
              />
              {order.map((q) => (
                <Line
                  key={q}
                  dataKey={q}
                  type="monotone"
                  dot={false}
                  isAnimationActive={false}
                  stroke={q === focus ? tokens.accent : tokens.textFaint}
                  strokeWidth={q === focus ? 2 : 1}
                  strokeOpacity={q === focus ? 1 : 0.7}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Box>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          gap: 0.5,
          px: 1.25,
          py: 1,
          borderTop: `1px solid ${tokens.border}`,
        }}
      >
        {ranked.map(([q, v]) => (
          <ButtonBase
            key={q}
            onClick={() => onFocus(q)}
            sx={{
              gap: 0.75,
              px: 0.75,
              height: 22,
              fontFamily: monoFont,
              fontSize: 11.5,
              borderRadius: "4px",
              border: `1px solid ${q === focus ? tokens.accent : tokens.border}`,
              color: q === focus ? tokens.text : tokens.textMuted,
              "&:hover": { bgcolor: tokens.sunken },
            }}
          >
            <span>{q}</span>
            <Box component="span" sx={{ color: tokens.text }}>
              {fmt(v)}
            </Box>
          </ButtonBase>
        ))}
      </Box>
    </Box>
  );
}

// PROTOTYPE (#29), throwaway: variant C's Metrics. One control line (window,
// shift, real time, queue filter), then every metric as a row of the column:
// its name, meaning and current value on the left, the chart on the right.
// One accent: lines are neutral, and the queue you point at (in the filter or
// a chart's legend) is drawn in the accent.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { focusManager } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MetricsResponse, PrometheusMetricsResponse } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import { monoFont, useProto, useProtoMetrics, useQueueNames } from "../../shared";
import { CodeBlock, Column, fmtBytes, fmtTime, PageTitle, Pill, Segmented } from "./ui";

const durations = [
  { value: 3600, label: "1h" },
  { value: 6 * 3600, label: "6h" },
  { value: 24 * 3600, label: "1d" },
  { value: 8 * 24 * 3600, label: "8d" },
  { value: 30 * 24 * 3600, label: "30d" },
];

type Fmt = (v: number) => string;
const fmtCount: Fmt = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : v.toFixed(v % 1 ? 1 : 0));
const fmtRate: Fmt = (v) => `${v.toFixed(2)}/s`;
const fmtSec: Fmt = (v) => `${v.toFixed(1)}s`;
const fmtPctV: Fmt = (v) => `${(v * 100).toFixed(1)}%`;
const fmtB: Fmt = (v) => fmtBytes(Math.round(v));

interface ChartDef {
  key: keyof MetricsResponse;
  title: string;
  description: string;
  fmt: Fmt;
  agg: "sum" | "avg" | "max";
}

const charts: ChartDef[] = [
  { key: "tasks_processed_per_second", title: "Processed", description: "Tasks processed per second, succeeded and failed.", fmt: fmtRate, agg: "sum" },
  { key: "tasks_failed_per_second", title: "Failed", description: "Tasks failed per second.", fmt: fmtRate, agg: "sum" },
  { key: "error_rate", title: "Error rate", description: "Share of processed tasks that failed.", fmt: fmtPctV, agg: "avg" },
  { key: "queue_size", title: "Queue size", description: "Tasks in the queue, every state.", fmt: fmtCount, agg: "sum" },
  { key: "queue_latency_seconds", title: "Latency", description: "Age of the oldest pending task.", fmt: fmtSec, agg: "max" },
  { key: "queue_memory_usage_approx_bytes", title: "Memory", description: "Approximate, from a sample of tasks.", fmt: fmtB, agg: "sum" },
  { key: "pending_tasks_by_queue", title: "Pending", description: "Tasks waiting for a worker.", fmt: fmtCount, agg: "sum" },
  { key: "retry_tasks_by_queue", title: "Retry", description: "Tasks waiting to be retried.", fmt: fmtCount, agg: "sum" },
  { key: "archived_tasks_by_queue", title: "Archived", description: "Tasks that ran out of retries.", fmt: fmtCount, agg: "sum" },
];

export default function Metrics() {
  const [params, setParams] = useSearchParams();
  const poll = usePollIntervalMs();
  const endParam = params.get("end");
  const durParam = params.get("duration");
  const duration = durParam ? parseFloat(durParam) : 3600;
  const fixedEnd = endParam ? parseFloat(endParam) : null;

  // Real time: the window's end follows the clock, one step per poll
  // interval, and stands still while the tab is hidden.
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    if (fixedEnd !== null) return;
    const id = setInterval(() => {
      if (focusManager.isFocused()) setNow(Math.floor(Date.now() / 1000));
    }, poll);
    return () => clearInterval(id);
  }, [fixedEnd, poll]);
  const end = fixedEnd ?? now;

  const { data: names = [] } = useQueueNames({ poll: false });
  const [selected, setSelected] = useState<string[]>([]);
  const [focus, setFocus] = useState<string | null>(null);
  const metrics = useProtoMetrics(end, duration, selected, names);

  const setWindow = (patch: { end?: number | null; duration?: number }) => {
    const next = new URLSearchParams(params);
    if (patch.duration !== undefined) next.set("duration", String(patch.duration));
    if (patch.end === null) next.delete("end");
    else if (patch.end !== undefined) next.set("end", String(Math.floor(patch.end)));
    if (!next.has("duration")) next.set("duration", String(duration));
    setParams(next, { replace: false });
  };

  const toggleQueue = (q: string) => {
    const base = selected.length === 0 ? names : selected;
    const next = base.includes(q) ? base.filter((x) => x !== q) : [...base, q];
    if (next.length === 0) return;
    setSelected(next.length === names.length ? [] : next);
  };
  const shown = selected.length === 0 ? names : selected;

  return (
    <Column>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <PageTitle title="Metrics" />
        {metrics.configured && metrics.isSample && (
          <Pill sx={{ mb: 1, borderStyle: "dashed" }} >sample data</Pill>
        )}
      </Box>

      {!metrics.configured ? (
        <NotConfigured />
      ) : (
        <>
          {/* the control line */}
          <Box
            sx={{
              position: "sticky",
              top: 52,
              zIndex: 4,
              bgcolor: "background.default",
              py: 1.25,
              borderBottom: 1,
              borderColor: "divider",
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1.5,
            }}
          >
            <Segmented options={durations} value={duration} onChange={(d) => setWindow({ duration: d })} />
            <Box sx={{ display: "flex", alignItems: "center" }}>
              <IconButton size="small" onClick={() => setWindow({ end: end - duration })} aria-label="Earlier">
                <ChevronLeftIcon fontSize="small" />
              </IconButton>
              <IconButton
                size="small"
                disabled={fixedEnd === null}
                onClick={() => {
                  const e = end + duration;
                  setWindow({ end: e >= Date.now() / 1000 ? null : e });
                }}
                aria-label="Later"
              >
                <ChevronRightIcon fontSize="small" />
              </IconButton>
            </Box>
            <Box sx={{ fontSize: 12.5, color: "text.secondary", fontFamily: monoFont }}>
              {fmtTime(new Date((end - duration) * 1000).toISOString())} →{" "}
              {fixedEnd === null ? (
                <Box component="span" sx={{ color: "primary.main", fontWeight: 600 }}>
                  now
                </Box>
              ) : (
                fmtTime(new Date(end * 1000).toISOString())
              )}
            </Box>
            {fixedEnd !== null && (
              <Box
                component="button"
                onClick={() => setWindow({ end: null })}
                sx={{ all: "unset", cursor: "pointer", fontSize: 12.5, color: "primary.main", "&:hover": { textDecoration: "underline" } }}
              >
                Back to real time
              </Box>
            )}
            <Box sx={{ flex: 1 }} />
            <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }} onMouseLeave={() => setFocus(null)}>
              {names.map((q) => {
                const on = shown.includes(q);
                return (
                  <Box
                    key={q}
                    component="button"
                    onClick={() => toggleQueue(q)}
                    onMouseEnter={() => on && setFocus(q)}
                    aria-pressed={on}
                    sx={{
                      fontFamily: monoFont,
                      fontSize: 11.5,
                      height: 24,
                      px: 1,
                      cursor: "pointer",
                      borderRadius: 999,
                      border: 1,
                      borderColor: focus === q ? "primary.main" : on ? "text.secondary" : "divider",
                      bgcolor: on ? "background.paper" : "transparent",
                      color: focus === q ? "primary.main" : on ? "text.primary" : "text.disabled",
                      textDecoration: on ? "none" : "line-through",
                    }}
                  >
                    {q}
                  </Box>
                );
              })}
            </Box>
          </Box>

          {metrics.error ? (
            <Box sx={{ py: 3, color: "error.main" }}>Could not load the metrics.</Box>
          ) : (
            <Box>
              {charts.map((c) => (
                <ChartRow
                  key={c.key}
                  def={c}
                  series={metrics.data?.[c.key]}
                  start={end - duration}
                  end={end}
                  focus={focus}
                  setFocus={setFocus}
                />
              ))}
            </Box>
          )}
        </>
      )}
    </Column>
  );
}

function NotConfigured() {
  return (
    <Box
      sx={{
        mt: 2,
        p: 3,
        border: 1,
        borderStyle: "dashed",
        borderColor: "divider",
        borderRadius: "8px",
      }}
    >
      <Box sx={{ fontSize: 15, fontWeight: 600, mb: 0.75 }}>Prometheus isn't configured</Box>
      <Box sx={{ fontSize: 13, color: "text.secondary", lineHeight: 1.6, maxWidth: 640, mb: 2 }}>
        These charts read the queue metrics from a Prometheus server. Run an exporter that publishes asynq's
        metrics, point Prometheus at it, then start asynqmon with the server's address:
      </Box>
      <CodeBlock>
        {`asynqmon --enable-metrics-exporter --prometheus-addr=http://localhost:9090`}
      </CodeBlock>
    </Box>
  );
}

function ChartRow({
  def,
  series,
  start,
  end,
  focus,
  setFocus,
}: {
  def: ChartDef;
  series?: PrometheusMetricsResponse;
  start: number;
  end: number;
  focus: string | null;
  setFocus: (q: string | null) => void;
}) {
  const { tokens } = useProto();
  const { rows, queues, current } = useMemo(() => toRows(series, def.agg), [series, def.agg]);
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "230px minmax(0,1fr)",
        columnGap: 3,
        py: 2,
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Box>
        <Box sx={{ fontSize: 13.5, fontWeight: 600 }}>{def.title}</Box>
        <Box sx={{ fontSize: 12, color: "text.secondary", mt: 0.25, lineHeight: 1.5 }}>{def.description}</Box>
        <Box sx={{ mt: 1.25, fontFamily: monoFont, fontSize: 20, fontWeight: 600, letterSpacing: "-0.02em" }}>
          {current === null ? "–" : def.fmt(current)}
        </Box>
        <Box sx={{ fontSize: 11, color: "text.secondary" }}>
          {def.agg === "sum" ? "all shown queues, latest" : def.agg === "max" ? "worst queue, latest" : "average, latest"}
        </Box>
      </Box>
      <Box sx={{ height: 150, minWidth: 0 }}>
        {!series ? (
          <Skeleton variant="rectangular" height={150} sx={{ borderRadius: "6px" }} />
        ) : series.status === "error" ? (
          <Box sx={{ color: "error.main", fontSize: 12.5, pt: 2 }}>{series.error}</Box>
        ) : rows.length === 0 ? (
          <Box sx={{ color: "text.secondary", fontSize: 12.5, pt: 2 }}>No data in this window.</Box>
        ) : (
          <ResponsiveContainer>
            <LineChart data={rows} margin={{ top: 6, right: 12, bottom: 0, left: 0 }} onMouseLeave={() => setFocus(null)}>
              <CartesianGrid vertical={false} stroke={tokens.border} />
              <XAxis
                dataKey="t"
                type="number"
                domain={[start, end]}
                scale="time"
                tickLine={false}
                axisLine={{ stroke: tokens.border }}
                tick={{ fill: tokens.textMuted, fontSize: 10.5, fontFamily: monoFont }}
                tickFormatter={(t: number) =>
                  new Date(t * 1000).toLocaleString("en-US", end - start > 86400
                    ? { month: "short", day: "numeric" }
                    : { hour: "2-digit", minute: "2-digit", hour12: false })
                }
                minTickGap={40}
              />
              <YAxis
                width={58}
                tickLine={false}
                axisLine={false}
                tick={{ fill: tokens.textMuted, fontSize: 10.5, fontFamily: monoFont }}
                tickFormatter={(v: number) => def.fmt(v)}
              />
              <Tooltip
                cursor={{ stroke: tokens.borderStrong }}
                contentStyle={{
                  background: tokens.surface,
                  border: `1px solid ${tokens.border}`,
                  borderRadius: 6,
                  fontSize: 11.5,
                  fontFamily: monoFont,
                  boxShadow: "none",
                  padding: "6px 10px",
                }}
                labelStyle={{ color: tokens.textMuted, marginBottom: 2 }}
                labelFormatter={(t: number) => fmtTime(new Date(t * 1000).toISOString())}
                formatter={(v: number, name: string) => [def.fmt(v), name]}
                itemSorter={(item) => -(Number(item.value) || 0)}
                itemStyle={{ padding: 0 }}
              />
              {queues.map((q) => {
                const isFocus = focus === q;
                return (
                  <Line
                    key={q}
                    dataKey={q}
                    name={q}
                    type="monotone"
                    dot={false}
                    isAnimationActive={false}
                    stroke={isFocus ? tokens.accent : focus ? tokens.border : tokens.textFaint}
                    strokeWidth={isFocus ? 2 : 1.25}
                    activeDot={{ r: 3, onMouseEnter: () => setFocus(q) }}
                    onMouseEnter={() => setFocus(q)}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Box>
    </Box>
  );
}

function toRows(series: PrometheusMetricsResponse | undefined, agg: ChartDef["agg"]) {
  const result = series?.data?.result ?? [];
  const byT = new Map<number, Record<string, number>>();
  const queues: string[] = [];
  const lasts: number[] = [];
  for (const m of result) {
    const q = m.metric.queue ?? m.metric.__name__;
    queues.push(q);
    for (const [t, v] of m.values) {
      const row = byT.get(t) ?? { t };
      row[q] = Number(v);
      byT.set(t, row);
    }
    const last = m.values[m.values.length - 1];
    if (last) lasts.push(Number(last[1]));
  }
  const rows = Array.from(byT.values()).sort((a, b) => a.t - b.t);
  let current: number | null = null;
  if (lasts.length) {
    const sum = lasts.reduce((a, b) => a + b, 0);
    current = agg === "sum" ? sum : agg === "avg" ? sum / lasts.length : Math.max(...lasts);
  }
  return { rows, queues, current };
}

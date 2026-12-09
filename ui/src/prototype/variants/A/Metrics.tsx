// PROTOTYPE (#29), throwaway: variant A's Metrics. One sticky control bar
// (time window, live or fixed end with step buttons, queue filter), then a
// two-column grid of small line charts. One accent: a queue picked in the
// legend (hover) or the filter is drawn in it, the rest stay grey.
import { ReactNode, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { focusManager } from "@tanstack/react-query";
import prettyBytes from "pretty-bytes";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ShowChartOutlinedIcon from "@mui/icons-material/ShowChartOutlined";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import dayjs from "dayjs";
import { PrometheusMetricsResponse } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import { monoFont, useProto, useProtoMetrics, useQueueNames } from "../../shared";
import { M, Page, PageHeader, Panel } from "./ui";

const windows: [string, number][] = [
  ["1h", 3600],
  ["6h", 6 * 3600],
  ["1d", 86400],
  ["8d", 8 * 86400],
  ["30d", 30 * 86400],
];

const nowSec = () => Math.floor(Date.now() / 1000);

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: [ReactNode, T][];
  value: T | null;
  onChange: (v: T) => void;
}) {
  const { tokens } = useProto();
  return (
    <Box sx={{ display: "inline-flex", border: `1px solid ${tokens.border}`, borderRadius: "5px", overflow: "hidden", height: 28 }}>
      {options.map(([label, v], i) => {
        const active = v === value;
        return (
          <Box
            key={String(v)}
            component="button"
            onClick={() => onChange(v)}
            sx={{
              all: "unset",
              cursor: "pointer",
              px: 1.25,
              display: "flex",
              alignItems: "center",
              fontSize: 12,
              fontFamily: monoFont,
              borderLeft: i ? `1px solid ${tokens.border}` : "none",
              bgcolor: active ? tokens.sunken : "background.paper",
              color: active ? "text.primary" : "text.secondary",
              fontWeight: active ? 600 : 400,
              "&:hover": { color: "text.primary" },
              "&:focus-visible": { outline: `2px solid ${tokens.accent}`, outlineOffset: -2 },
            }}
          >
            {label}
          </Box>
        );
      })}
    </Box>
  );
}

// Greys with distinct dashes for the queues not picked: one accent rule.
function useLineStyles(queues: string[], picked: string | null) {
  const { tokens } = useProto();
  const greys = [tokens.text, tokens.textMuted, tokens.textFaint, tokens.borderStrong];
  const dashes = ["", "5 3", "", "2 2", "8 3 2 3"];
  return (q: string) => {
    const i = queues.indexOf(q);
    if (picked === q) return { stroke: tokens.accent, strokeWidth: 2, strokeDasharray: "", opacity: 1 };
    return {
      stroke: greys[i % greys.length],
      strokeWidth: 1.25,
      strokeDasharray: dashes[i % dashes.length],
      opacity: picked ? 0.35 : 1,
    };
  };
}

function Chart({
  title,
  description,
  metrics,
  start,
  end,
  agg = "sum",
  format = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : String(+v.toFixed(2))),
  queues,
  picked,
  setHover,
}: {
  title: string;
  description: string;
  metrics?: PrometheusMetricsResponse;
  start: number;
  end: number;
  format?: (v: number) => string;
  agg?: "sum" | "max";
  queues: string[];
  picked: string | null;
  setHover: (q: string | null) => void;
}) {
  const { tokens } = useProto();
  const style = useLineStyles(queues, picked);
  const { rows, names, latest } = useMemo(() => {
    const byT = new Map<number, Record<string, number>>();
    const names: string[] = [];
    let latest = 0;
    for (const r of metrics?.data?.result ?? []) {
      const q = r.metric.queue ?? r.metric.__name__;
      names.push(q);
      for (const [t, v] of r.values) {
        const row = byT.get(t) ?? { t };
        row[q] = Number(v);
        byT.set(t, row);
      }
      const last = r.values[r.values.length - 1];
      if (last) latest = agg === "max" ? Math.max(latest, Number(last[1])) : latest + Number(last[1]);
    }
    return { rows: Array.from(byT.values()).sort((a, b) => a.t - b.t), names, latest };
  }, [metrics, agg]);
  const span = end - start;
  const tick = (t: number) => dayjs.unix(t).format(span > 2 * 86400 ? "MM-DD" : "HH:mm");

  return (
    <Panel>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, px: 1.5, pt: 1.25 }}>
        <Box sx={{ fontSize: 13, fontWeight: 600 }}>{title}</Box>
        <Tooltip title={description}>
          <InfoOutlinedIcon sx={{ fontSize: 14, color: "text.disabled" }} />
        </Tooltip>
        <Box sx={{ flex: 1 }} />
        <Box sx={{ fontFamily: monoFont, fontSize: 13, fontWeight: 500 }}>{names.length ? format(latest) : "—"}</Box>
        <Box sx={{ fontSize: 11, color: "text.disabled" }}>{agg === "max" ? "max now" : "total now"}</Box>
      </Box>
      <Box sx={{ height: 168, px: 0.5, pt: 1 }}>
        {metrics?.status === "error" ? (
          <Box sx={{ p: 2, color: "error.main", fontSize: 12 }}>{metrics.error}</Box>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={tokens.border} />
              <XAxis
                dataKey="t"
                type="number"
                domain={[start, end]}
                tickFormatter={tick}
                tick={{ fill: tokens.textFaint, fontSize: 10, fontFamily: monoFont }}
                stroke={tokens.border}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                tickFormatter={format}
                tick={{ fill: tokens.textFaint, fontSize: 10, fontFamily: monoFont }}
                axisLine={false}
                tickLine={false}
                width={52}
              />
              <ChartTooltip
                labelFormatter={(t) => dayjs.unix(Number(t)).format("YYYY-MM-DD HH:mm:ss")}
                formatter={(v) => format(Number(v))}
                contentStyle={{ background: tokens.surface, border: `1px solid ${tokens.border}`, borderRadius: 6, fontSize: 12, color: tokens.text }}
                itemStyle={{ fontFamily: monoFont, padding: 0 }}
                cursor={{ stroke: tokens.borderStrong }}
              />
              {names.map((q) => {
                const s = style(q);
                return <Line key={q} dataKey={q} type="monotone" dot={false} isAnimationActive={false} {...s} strokeOpacity={s.opacity} />;
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, px: 1.5, pb: 1.25, pt: 0.5 }} onMouseLeave={() => setHover(null)}>
        {names.map((q) => {
          const s = style(q);
          return (
            <Box
              key={q}
              onMouseEnter={() => setHover(q)}
              sx={{ display: "flex", alignItems: "center", gap: 0.75, fontFamily: monoFont, fontSize: 11, color: picked && picked !== q ? "text.disabled" : "text.secondary", cursor: "default" }}
            >
              <svg width="16" height="6" aria-hidden>
                <line x1="0" y1="3" x2="16" y2="3" stroke={s.stroke} strokeWidth={s.strokeWidth} strokeDasharray={s.strokeDasharray} />
              </svg>
              {q}
            </Box>
          );
        })}
      </Box>
    </Panel>
  );
}

function NotConfigured() {
  const { tokens } = useProto();
  return (
    <Panel sx={{ p: 4, display: "grid", gridTemplateColumns: "auto minmax(0, 560px)", gap: 2.5, justifyContent: "center" }}>
      <Box sx={{ display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: "8px", border: `1px solid ${tokens.border}`, color: "text.secondary" }}>
        <ShowChartOutlinedIcon />
      </Box>
      <Box>
        <Box sx={{ fontSize: 15, fontWeight: 600 }}>Prometheus is not configured</Box>
        <Box sx={{ color: "text.secondary", mt: 0.75, lineHeight: 1.6 }}>
          Time-series metrics come from a Prometheus server that scrapes asynq&apos;s metrics exporter. Start asynqmon with
          the exporter on and point it at Prometheus:
        </Box>
        <Box component="pre" sx={{ m: 0, mt: 1.5, p: 1.5, bgcolor: tokens.sunken, border: `1px solid ${tokens.border}`, borderRadius: "6px", fontFamily: monoFont, fontSize: 12, lineHeight: 1.7, overflow: "auto" }}>
          {"asynqmon --enable-metrics-exporter \\\n  --prometheus-addr=http://localhost:9090"}
        </Box>
        <Box sx={{ color: "text.secondary", mt: 1.5, fontSize: 12 }}>
          Without it, the Queues page still shows the current sizes and today&apos;s processed and failed counts.
        </Box>
      </Box>
    </Panel>
  );
}

export default function Metrics() {
  const { tokens } = useProto();
  const pollMs = usePollIntervalMs();
  const [params, setParams] = useSearchParams();
  const endParam = params.get("end");
  const live = !endParam;
  const duration = Number(params.get("duration")) || 3600;
  const [liveEnd, setLiveEnd] = useState(nowSec);
  const end = live ? liveEnd : Number(endParam);
  const { data: queueNames = [] } = useQueueNames({ poll: false });
  const [selected, setSelected] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const { configured, isSample, data, isLoading } = useProtoMetrics(end, duration, selected, queueNames);

  // Live: the window follows now, one step per poll interval, only while the
  // tab is in front (a moving key is a new fetch even in a hidden tab).
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => focusManager.isFocused() && setLiveEnd(nowSec()), pollMs);
    return () => clearInterval(id);
  }, [live, pollMs]);

  const setWindow = (patch: { end?: number | null; duration?: number }) => {
    const next = new URLSearchParams(params);
    if (patch.duration) next.set("duration", String(patch.duration));
    if (patch.end === null) next.delete("end");
    else if (patch.end !== undefined) next.set("end", String(patch.end));
    if (!next.get("duration")) next.set("duration", String(duration));
    setParams(next, { replace: true });
    if (patch.end === null) setLiveEnd(nowSec());
  };
  const step = (dir: -1 | 1) => {
    const e = end + dir * duration;
    setWindow({ end: e >= nowSec() ? null : e });
  };
  const toggleQueue = (q: string) =>
    setSelected(selected.includes(q) ? selected.filter((x) => x !== q) : [...selected, q]);
  const picked = hover ?? (selected.length === 1 ? selected[0] : null);
  const shownQueues = selected.length ? selected : queueNames;
  const start = end - duration;

  const charts: { key: keyof NonNullable<typeof data>; title: string; description: string; format?: (v: number) => string; agg?: "max" }[] = [
    { key: "tasks_processed_per_second", title: "Tasks processed /s", description: "Tasks processed (succeeded and failed) per second." },
    { key: "tasks_failed_per_second", title: "Tasks failed /s", description: "Tasks failed per second." },
    { key: "error_rate", title: "Error rate", description: "Share of processed tasks that failed.", format: (v) => `${(v * 100).toFixed(1)}%`, agg: "max" },
    { key: "queue_size", title: "Queue size", description: "Tasks in the queue, every state." },
    { key: "queue_latency_seconds", title: "Queue latency", description: "Age of the oldest pending task in the queue.", format: (v) => `${v.toFixed(1)}s`, agg: "max" },
    { key: "queue_memory_usage_approx_bytes", title: "Memory usage (approx)", description: "Memory used by the queue, estimated by sampling a few tasks.", format: (v) => prettyBytes(v) },
    { key: "pending_tasks_by_queue", title: "Pending tasks", description: "Pending tasks per queue." },
    { key: "retry_tasks_by_queue", title: "Retry tasks", description: "Retry tasks per queue." },
    { key: "archived_tasks_by_queue", title: "Archived tasks", description: "Archived tasks per queue." },
  ];

  return (
    <Page>
      <PageHeader
        title={
          <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1.25 }}>
            Metrics
            {configured && isSample && (
              <Tooltip title="No Prometheus server in this setup: the charts show made-up series so the layout can be judged.">
                <Box component="span" sx={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", px: 0.75, py: 0.25, borderRadius: "4px", border: `1px dashed ${tokens.borderStrong}`, color: "text.secondary" }}>
                  Sample data
                </Box>
              </Tooltip>
            )}
          </Box>
        }
        sub="Queue time series from Prometheus."
      />
      {!configured ? (
        <NotConfigured />
      ) : (
        <>
          <Panel
            sx={{
              position: "sticky",
              top: 8,
              zIndex: 5,
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1.5,
              px: 1.5,
              py: 1,
              mb: 2,
            }}
          >
            <Segmented options={windows.map(([l, s]) => [l, s] as [string, number])} value={windows.some(([, s]) => s === duration) ? duration : null} onChange={(d) => setWindow({ duration: d })} />
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
              <IconButton size="small" onClick={() => step(-1)} sx={{ p: 0.25, border: `1px solid ${tokens.border}`, borderRadius: "5px" }} aria-label="Earlier">
                <ChevronLeftIcon sx={{ fontSize: 18 }} />
              </IconButton>
              <Box sx={{ fontFamily: monoFont, fontSize: 12, color: "text.secondary", px: 0.75, minWidth: 250, textAlign: "center" }}>
                {dayjs.unix(start).format("MM-DD HH:mm")} → {live ? "now" : dayjs.unix(end).format("MM-DD HH:mm")}
              </Box>
              <IconButton size="small" disabled={live} onClick={() => step(1)} sx={{ p: 0.25, border: `1px solid ${tokens.border}`, borderRadius: "5px" }} aria-label="Later">
                <ChevronRightIcon sx={{ fontSize: 18 }} />
              </IconButton>
              <Button
                size="small"
                variant="outlined"
                color={live ? "primary" : "inherit"}
                onClick={() => setWindow({ end: null })}
                sx={{ ml: 0.5, height: 28, borderColor: live ? undefined : tokens.border, gap: 0.75 }}
              >
                <Box component="span" sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: live ? "primary.main" : tokens.textFaint }} />
                Live
              </Button>
            </Box>
            <Box sx={{ flex: 1 }} />
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
              <Box sx={{ fontSize: 12, color: "text.secondary", mr: 0.5 }}>Queues</Box>
              {queueNames.map((q) => {
                const on = selected.includes(q);
                return (
                  <Box
                    key={q}
                    component="button"
                    onClick={() => toggleQueue(q)}
                    sx={{
                      all: "unset",
                      cursor: "pointer",
                      height: 24,
                      px: 1,
                      display: "flex",
                      alignItems: "center",
                      fontFamily: monoFont,
                      fontSize: 11,
                      borderRadius: "4px",
                      border: `1px solid ${on ? tokens.accent : tokens.border}`,
                      color: on ? "primary.main" : selected.length ? "text.disabled" : "text.secondary",
                      "&:hover": { color: on ? "primary.main" : "text.primary" },
                      "&:focus-visible": { outline: `2px solid ${tokens.accent}` },
                    }}
                  >
                    {q}
                  </Box>
                );
              })}
              {selected.length > 0 && (
                <Button size="small" color="inherit" onClick={() => setSelected([])} sx={{ minWidth: 0, fontSize: 12, color: "text.secondary" }}>
                  all
                </Button>
              )}
            </Box>
          </Panel>
          {isLoading || !data ? (
            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} variant="rounded" height={230} />
              ))}
            </Box>
          ) : (
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(460px, 1fr))", gap: 2 }}>
              {charts.map((c) => (
                <Chart
                  key={c.key}
                  title={c.title}
                  description={c.description}
                  metrics={data[c.key]}
                  start={start}
                  end={end}
                  format={c.format}
                  agg={c.agg}
                  queues={shownQueues}
                  picked={picked}
                  setHover={setHover}
                />
              ))}
            </Box>
          )}
          <Box sx={{ mt: 2, fontSize: 12, color: "text.disabled" }}>
            Hover a queue under a chart to pick it out; filter to one queue to keep it picked. <M dim>?end=&amp;duration=</M> keep the window in the URL.
          </Box>
        </>
      )}
    </Page>
  );
}

// QueueMetricsChart is one Metrics chart: a panel with the title, the value
// now, a line per queue and a legend. Each queue keeps its colour on every
// chart (colorOf); hovering or focusing a queue in a legend picks it out on
// every chart (highlighted), and hovering the plot shows every queue's value
// at that moment.
import { useId, useMemo } from "react";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import { useTheme } from "@mui/material/styles";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  TooltipProps,
  XAxis,
  YAxis,
} from "recharts";
import dayjs from "dayjs";
import { PrometheusMetricsResponse } from "../api";
import { MetricFormat, niceTicks } from "./metricFormats";
import { iconSize, microFontSize, radius } from "../theme";

// How a chart sums up its queues' latest values: the total (sizes, rates of
// tasks) or the largest (error rate, latency).
export type Aggregate = "sum" | "max";

interface Props {
  title: string;
  description: string;
  metrics: PrometheusMetricsResponse;
  // Both in unix time (seconds).
  startTime: number;
  endTime: number;
  format: MetricFormat;
  aggregate: Aggregate;
  colorOf: (qname: string) => string;
  highlighted: string | null;
  onHighlight: (qname: string | null) => void;
}

// One row per timestamp, one field per queue, as recharts wants it.
interface ChartRow {
  timestamp: number;
  [qname: string]: number;
}

interface ChartData {
  rows: ChartRow[];
  queues: string[];
  latest: number | null; // null when no queue has a value
}

// A value Prometheus gives as "NaN" or "+Inf" (an error rate of 0/0) is no
// value: no point on the line, not counted in the value now.
function parseValue(v: string): number | undefined {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : undefined;
}

function toChartData(
  metrics: PrometheusMetricsResponse,
  aggregate: Aggregate
): ChartData {
  const byTimestamp = new Map<number, ChartRow>();
  const queues: string[] = [];
  let latest: number | null = null;
  for (const series of metrics.data?.result ?? []) {
    const qname = series.metric.queue;
    if (!qname) continue;
    queues.push(qname);
    let last: number | undefined;
    for (const [ts, v] of series.values) {
      const row = byTimestamp.get(ts) ?? { timestamp: ts };
      const value = parseValue(v);
      if (value !== undefined) {
        row[qname] = value;
        last = value;
      }
      byTimestamp.set(ts, row);
    }
    if (last !== undefined) {
      latest =
        latest === null
          ? last
          : aggregate === "max"
            ? Math.max(latest, last)
            : latest + last;
    }
  }
  const rows = Array.from(byTimestamp.values()).sort(
    (a, b) => a.timestamp - b.timestamp
  );
  return { rows, queues, latest };
}

// The colour sample of a queue, in the legend and the readout.
function Swatch({ color, qname }: { color: string; qname: string }) {
  return (
    <Box
      component="span"
      aria-hidden
      data-testid={`swatch-${qname}`}
      sx={{
        width: 10,
        height: 3,
        borderRadius: radius("indicator"),
        flexShrink: 0,
        backgroundColor: color,
      }}
    />
  );
}

// The hover readout: every queue's value at that moment, largest first.
function Readout({
  active,
  label,
  payload,
  format,
  colorOf,
}: TooltipProps<number, string> & {
  format: (v: number) => string;
  colorOf: (q: string) => string;
}) {
  if (!active || !payload?.length) return null;
  const items = payload
    .map((p) => ({ qname: String(p.dataKey), value: Number(p.value) }))
    .filter((p) => Number.isFinite(p.value))
    .sort((a, b) => b.value - a.value);
  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        px: 1.25,
        py: 1,
        minWidth: 180,
        typography: "caption",
      }}
    >
      <Box sx={{ typography: "mono", color: "text.secondary", mb: 0.5 }}>
        {dayjs.unix(Number(label)).format("YYYY-MM-DD HH:mm:ss")}
      </Box>
      {items.map(({ qname, value }) => (
        <Box
          key={qname}
          sx={{ display: "flex", alignItems: "center", gap: 0.75, lineHeight: "20px" }}
        >
          <Swatch color={colorOf(qname)} qname={qname} />
          <Box sx={{ typography: "mono", color: "text.secondary", flex: 1 }}>
            {qname}
          </Box>
          <Box sx={{ typography: "mono", color: "text.primary", ml: 2 }}>
            {format(value)}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

const twoDays = 2 * 24 * 60 * 60;

export default function QueueMetricsChart(props: Props) {
  const theme = useTheme();
  const titleId = useId();
  const { metrics, aggregate, format, colorOf, highlighted, onHighlight } = props;
  const { rows, queues, latest } = useMemo(
    () => toChartData(metrics, aggregate),
    [metrics, aggregate]
  );
  // The y-axis ticks are ours, not recharts': round steps from 0, labelled
  // with the decimals the step needs.
  const yTicks = useMemo(
    () =>
      niceTicks(
        Math.max(0, ...rows.flatMap((r) => queues.map((q) => r[q] ?? 0)))
      ),
    [rows, queues]
  );
  const yStep = yTicks[1] - yTicks[0];
  const span = props.endTime - props.startTime;
  const tickFormatter = (t: number) =>
    dayjs.unix(t).format(span > twoDays ? "MM-DD" : "HH:mm");
  const axisTick = {
    fill: theme.palette.text.secondary,
    fontSize: theme.typography.micro.fontSize,
    fontFamily: theme.typography.mono.fontFamily,
  };
  const dimmed = (qname: string) => highlighted !== null && highlighted !== qname;

  return (
    <Box
      component="section"
      aria-labelledby={titleId}
      sx={{
        bgcolor: "background.paper",
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        minWidth: 0,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, px: 1.5, pt: 1.25 }}>
        <Box component="h2" id={titleId} sx={{ m: 0, fontSize: "inherit", fontWeight: 600 }}>
          {props.title}
        </Box>
        <Tooltip title={props.description}>
          <InfoOutlinedIcon
            aria-label={props.description}
            aria-hidden={false}
            sx={{ fontSize: iconSize("xs"), color: "text.secondary" }}
          />
        </Tooltip>
        <Box sx={{ flex: 1 }} />
        <Box
          sx={(theme) => ({
            ...theme.typography.mono,
            fontSize: theme.typography.body1.fontSize,
            fontWeight: 500,
          })}
        >
          {latest === null ? "—" : format(latest)}
        </Box>
        <Box sx={{ typography: "micro", color: "text.secondary" }}>
          {aggregate === "max" ? "max now" : "total now"}
        </Box>
      </Box>
      <Box sx={{ height: 168, px: 0.5, pt: 1 }}>
        {metrics.status === "error" ? (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.75,
              p: 2,
              typography: "caption",
              color: "text.secondary",
            }}
          >
            <ErrorOutlineIcon sx={{ fontSize: iconSize("sm"), color: "error.main" }} />
            Failed to get metrics data: {metrics.error}
          </Box>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} // The right margin fits half a time label, so a tick at the window's
              // end is not cut off.
              margin={{ top: 4, right: 20, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={theme.palette.divider} />
              <XAxis
                dataKey="timestamp"
                type="number"
                domain={[props.startTime, props.endTime]}
                tickFormatter={tickFormatter}
                tick={axisTick}
                axisLine={{ stroke: theme.palette.divider }}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                ticks={yTicks}
                domain={[0, yTicks[yTicks.length - 1]]}
                tickFormatter={(v: number) => format(v, yStep)}
                tick={axisTick}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <ChartTooltip
                content={<Readout format={format} colorOf={colorOf} />}
                cursor={{ stroke: theme.palette.borderStrong }}
                isAnimationActive={false}
              />
              {queues.map((qname) => (
                <Line
                  key={qname}
                  dataKey={qname}
                  type="monotone"
                  dot={false}
                  isAnimationActive={false}
                  stroke={colorOf(qname)}
                  strokeWidth={highlighted === qname ? 2 : 1.5}
                  strokeOpacity={dimmed(qname) ? 0.2 : 1}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Box>
      <Box
        component="ul"
        aria-label="Legend"
        onMouseLeave={() => onHighlight(null)}
        sx={{
          display: "flex",
          flexWrap: "wrap",
          gap: 1.5,
          listStyle: "none",
          m: 0,
          px: 1.5,
          pb: 1.25,
          pt: 0.5,
          minHeight: 20,
        }}
      >
        {queues.map((qname) => (
          <Box
            component="li"
            key={qname}
            tabIndex={0}
            data-dimmed={dimmed(qname)}
            onMouseEnter={() => onHighlight(qname)}
            onFocus={() => onHighlight(qname)}
            onBlur={() => onHighlight(null)}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.75,
              typography: "mono",
              fontSize: microFontSize,
              color: highlighted === qname ? "text.primary" : "text.secondary",
              opacity: dimmed(qname) ? 0.45 : 1,
              cursor: "default",
            }}
          >
            <Swatch color={colorOf(qname)} qname={qname} />
            {qname}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

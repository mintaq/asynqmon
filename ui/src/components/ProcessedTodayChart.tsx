// ProcessedTodayChart is today's processed tasks by queue (v0.7.2's
// "today" chart), as stacked bars: succeeded in the completed colour,
// failed in the error colour. Today is the server's UTC day, as in the
// daily stats.
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@mui/material/styles";
import { useDashboardChartStyle } from "./dashboardChartStyle";

export interface ProcessedToday {
  queue: string;
  succeeded: number;
  failed: number;
}

export default function ProcessedTodayChart({
  data,
}: {
  data: ProcessedToday[];
}) {
  const theme = useTheme();
  const style = useDashboardChartStyle();
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart
        data={data}
        maxBarSize={48}
        margin={{ top: 4, right: 8, bottom: 0, left: -16 }}
      >
        <CartesianGrid vertical={false} stroke={style.line} />
        <XAxis
          dataKey="queue"
          tick={style.tick}
          axisLine={{ stroke: style.line }}
          tickLine={false}
          interval={0}
        />
        <YAxis
          tick={style.tick}
          axisLine={false}
          tickLine={false}
          allowDecimals={false}
          tickFormatter={style.countTickFormatter}
        />
        <Tooltip {...style.tooltip} />
        <Bar
          dataKey="succeeded"
          name="Succeeded"
          stackId="queue"
          fill={theme.palette.taskStates.completed.solid}
          {...style.bar}
        />
        <Bar
          dataKey="failed"
          name="Failed"
          stackId="queue"
          fill={theme.palette.error.main}
          {...style.bar}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

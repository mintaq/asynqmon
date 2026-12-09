// DailyStatsChart is the tasks processed per day over every queue, the last
// numDays days, as stacked bars: succeeded in the completed colour, failed
// in the error colour.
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
import { DailyStat } from "../api";
import { useDashboardChartStyle } from "./dashboardChartStyle";

interface Props {
  data: { [qname: string]: DailyStat[] };
  numDays: number;
}

interface ChartData {
  date: string; // YYYY-MM-DD
  label: string; // MM-DD, on the axis
  succeeded: number;
  failed: number;
}

export default function DailyStatsChart(props: Props) {
  const data = makeChartData(props.data, props.numDays);
  const theme = useTheme();
  const style = useDashboardChartStyle();
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid vertical={false} stroke={style.line} />
        <XAxis
          dataKey="label"
          tick={style.tick}
          axisLine={{ stroke: style.line }}
          tickLine={false}
          minTickGap={12}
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
          stackId="day"
          fill={theme.palette.taskStates.completed.solid}
          {...style.bar}
        />
        <Bar
          dataKey="failed"
          name="Failed"
          stackId="day"
          fill={theme.palette.error.main}
          {...style.bar}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

function makeChartData(
  queueStats: { [qname: string]: DailyStat[] },
  numDays: number
): ChartData[] {
  const dataByDate: { [date: string]: ChartData } = {};
  for (const qname in queueStats) {
    for (const stat of queueStats[qname]) {
      const day = (dataByDate[stat.date] ??= {
        date: stat.date,
        label: stat.date.slice(5),
        succeeded: 0,
        failed: 0,
      });
      day.succeeded += stat.processed - stat.failed;
      day.failed += stat.failed;
    }
  }
  return Object.values(dataByDate).sort(sortByDate).slice(-numDays);
}

function sortByDate(x: ChartData, y: ChartData): number {
  return Date.parse(x.date) - Date.parse(y.date);
}

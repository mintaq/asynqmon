import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { useTheme } from "@mui/material/styles";
import { DailyStat } from "../api";

interface Props {
  data: { [qname: string]: DailyStat[] };
  numDays: number;
}

interface ChartData {
  succeeded: number;
  failed: number;
  date: string;
}

export default function DailyStatsChart(props: Props) {
  const data = makeChartData(props.data, props.numDays);
  const theme = useTheme();
  return (
    <ResponsiveContainer>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis
          dataKey="date"
          minTickGap={10}
          stroke={theme.palette.text.secondary}
        />
        <YAxis stroke={theme.palette.text.secondary} />
        <Tooltip />
        <Legend />
        {/* recharts 2.1 never drew these dots on the dashboard (its line
            animation hid them); 2.15 does. Off to keep the old look. */}
        <Line
          type="monotone"
          dataKey="succeeded"
          stroke={theme.palette.success.main}
          dot={false}
        />
        <Line
          type="monotone"
          dataKey="failed"
          stroke={theme.palette.error.main}
          dot={false}
        />
      </LineChart>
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
      if (!dataByDate.hasOwnProperty(stat.date)) {
        dataByDate[stat.date] = { succeeded: 0, failed: 0, date: stat.date };
      }
      dataByDate[stat.date].succeeded += stat.processed - stat.failed;
      dataByDate[stat.date].failed += stat.failed;
    }
  }
  return Object.values(dataByDate).sort(sortByDate).slice(-numDays);
}

function sortByDate(x: ChartData, y: ChartData): number {
  return Date.parse(x.date) - Date.parse(y.date);
}

// QueueSizeChart is the size of every queue split by task state: one
// horizontal stacked bar per queue, in the state colours, in the order it
// is given (the queue table's). Clicking a bar opens the queue.
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Text,
  TextProps,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useNavigate } from "react-router";
import { useTheme } from "@mui/material/styles";
import { Queue } from "../api";
import { queueDetailsPath } from "../paths";
import { taskStateLabel, taskStates } from "../types/taskState";
import { categoryAxisLayout, truncateLabel } from "./axisLabels";
import { useDashboardChartStyle } from "./dashboardChartStyle";

// The widest the queue name axis gets, about 25 characters; a longer name
// is cut, and shows whole on hover.
const maxAxisWidthPx = 180;

interface Props {
  data: Queue[];
}

export default function QueueSizeChart({ data }: Props) {
  const theme = useTheme();
  const style = useDashboardChartStyle();
  const navigate = useNavigate();
  const handleClick = (params: { activeLabel?: string } | null) => {
    const qname = params?.activeLabel;
    if (qname && data.some((q) => q.queue === qname)) {
      navigate(queueDetailsPath(qname));
    }
  };
  const axis = categoryAxisLayout(
    data.map((q) => q.queue),
    style.tickCharPx,
    maxAxisWidthPx
  );
  // Recharts' own tick, with the name cut to fit and whole in a <title>.
  const renderTick = ({
    payload,
    ...props
  }: TextProps & { payload: { value: string } }) => (
    <g>
      <title>{payload.value}</title>
      <Text {...props} {...style.tick}>
        {truncateLabel(payload.value, axis.maxChars)}
      </Text>
    </g>
  );
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, data.length * 34 + 30)}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 4, right: 12, bottom: 0, left: 0 }}
        barCategoryGap={8}
        onClick={handleClick}
        style={{ cursor: "pointer" }}
      >
        <CartesianGrid horizontal={false} stroke={style.line} />
        <XAxis
          type="number"
          tick={style.tick}
          axisLine={{ stroke: style.line }}
          tickLine={false}
          allowDecimals={false}
          tickFormatter={style.countTickFormatter}
        />
        <YAxis
          type="category"
          dataKey="queue"
          tick={renderTick}
          axisLine={{ stroke: style.line }}
          tickLine={false}
          interval={0}
          width={axis.width}
        />
        <Tooltip {...style.tooltip} />
        {taskStates.map((state) => (
          <Bar
            key={state}
            dataKey={state}
            name={taskStateLabel[state]}
            stackId="size"
            fill={theme.palette.taskStates[state].solid}
            stroke={theme.palette.background.paper}
            strokeWidth={1}
            {...style.bar}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

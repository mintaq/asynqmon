// TasksTableContainer is the lower part of the queue page: a tab per task
// state (dot, label, count; ?status= in the URL) and the selected state's
// table.
import { Link } from "react-router";
import Box from "@mui/material/Box";
import AggregatingTasksTableContainer from "./AggregatingTasksTableContainer";
import TasksTable from "./TasksTable";
import TaskIdSearch from "./TaskIdSearch";
import { StateDot } from "./shared/StateChip";
import { taskColumns } from "./taskColumns";
import { queueDetailsPath } from "../paths";
import { useQueueInfo } from "../hooks/queueQueries";
import { TaskState, taskStateLabel, taskStates } from "../types/taskState";
import { microFontSize } from "../theme";
import { formatCount } from "./queueFormat";

function StateTabs({
  qname,
  selected,
  counts,
}: {
  qname: string;
  selected: TaskState;
  counts?: Record<TaskState, number>;
}) {
  return (
    <Box
      component="nav"
      aria-label="Task states"
      sx={(theme) => ({
        display: "flex",
        gap: 0.5,
        borderBottom: 1,
        borderColor: "divider",
        mb: theme.shell.gap,
        overflowX: "auto",
      })}
    >
      {taskStates.map((state) => {
        const current = state === selected;
        const count = counts?.[state];
        return (
          <Box
            key={state}
            component={Link}
            to={queueDetailsPath(qname, state)}
            aria-current={current ? "page" : undefined}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.875,
              height: 38,
              px: 1.25,
              mb: "-1px",
              borderBottom: 2,
              borderColor: current ? "accent" : "transparent",
              color: current ? "text.primary" : "text.secondary",
              fontWeight: current ? 600 : 500,
              textDecoration: "none",
              whiteSpace: "nowrap",
              "&:hover": {
                color: "text.primary",
                borderColor: current ? "accent" : "borderStrong",
              },
            }}
          >
            <StateDot state={state} size={7} />
            {taskStateLabel[state]}{" "}
            <Box
              component="span"
              sx={(theme) => ({
                typography: "mono",
                fontSize: microFontSize,
                fontWeight: 500,
                minWidth: 20,
                textAlign: "center",
                px: 0.625,
                py: 0.125,
                borderRadius: `${theme.shell.radius.chip}px`,
                border: 1,
                borderColor: current ? "divider" : "transparent",
                bgcolor: current ? "background.sunken" : "transparent",
                color: count ? "text.primary" : "text.secondary",
              })}
            >
              {count === undefined ? "·" : formatCount(count)}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

interface Props {
  queue: string;
  selected: TaskState;
}

export default function TasksTableContainer({ queue, selected }: Props) {
  const info = useQueueInfo(queue).data;
  const counts = info
    ? (Object.fromEntries(taskStates.map((s) => [s, info[s]])) as Record<
        TaskState,
        number
      >)
    : undefined;

  return (
    <>
      <StateTabs qname={queue} selected={selected} counts={counts} />
      {selected === "aggregating" ? (
        <AggregatingTasksTableContainer queue={queue} />
      ) : (
        // Keyed by state: another tab starts on its first page with nothing
        // selected. TasksView keys this container by queue.
        <TasksTable
          key={selected}
          queue={queue}
          taskState={selected}
          totalTaskCount={counts?.[selected] ?? 0}
          columns={taskColumns[selected]}
          toolbarStart={<TaskIdSearch qname={queue} />}
        />
      )}
    </>
  );
}

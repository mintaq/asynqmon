// StateDistribution is one queue's size split by task state, as a stacked
// bar. Each segment links to that state's tab of the queue page; hovering
// shows every count and its share. A paused queue's bar is desaturated
// inside a dashed outline (never faded with opacity).
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import { Link as RouterLink } from "react-router";
import { Queue } from "../../api";
import { queueDetailsPath } from "../../paths";
import { taskStateLabel, taskStates } from "../../types/taskState";
import { StateDot } from "./StateChip";
import { radius } from "../../theme";

function Breakdown({ queue, total }: { queue: Queue; total: number }) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "auto auto auto",
        columnGap: 1.5,
        rowGap: 0.25,
        py: 0.25,
      }}
    >
      {queue.paused && (
        <Box sx={{ gridColumn: "1 / -1", fontWeight: 600, mb: 0.25 }}>
          Paused: nothing is processed
        </Box>
      )}
      {taskStates.map((state) => (
        <Box
          key={state}
          sx={{ display: "contents", opacity: queue[state] ? 1 : 0.6 }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <StateDot state={state} />
            {taskStateLabel[state]}
          </Box>
          <Box sx={{ typography: "mono", textAlign: "right" }}>
            {queue[state].toLocaleString()}
          </Box>
          <Box sx={{ typography: "mono", textAlign: "right" }}>
            {total ? `${Math.round((queue[state] / total) * 100)}%` : "—"}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export default function StateDistribution({
  queue,
  height = 8,
}: {
  queue: Queue;
  height?: number;
}) {
  const total = taskStates.reduce((sum, state) => sum + queue[state], 0);
  const shown = taskStates.filter((state) => queue[state] > 0);
  return (
    <Tooltip
      title={<Breakdown queue={queue} total={total} />}
      placement="top"
      arrow
    >
      <Box
        role="group"
        aria-label={`${queue.queue} by state`}
        sx={{
          display: "flex",
          gap: "1px",
          height,
          width: "100%",
          borderRadius: radius("bar"),
          bgcolor: total ? "transparent" : "background.sunken",
          outline: queue.paused ? "1px dashed" : "none",
          outlineColor: "borderStrong",
          outlineOffset: 2,
          filter: queue.paused ? "saturate(0.15)" : "none",
        }}
      >
        {shown.map((state) => {
          const n = queue[state];
          return (
            <Box
              key={state}
              component={RouterLink}
              to={queueDetailsPath(queue.queue, state)}
              aria-label={`${taskStateLabel[state]}: ${n} ${n === 1 ? "task" : "tasks"}`}
              sx={{
                flexGrow: n,
                flexBasis: 0,
                minWidth: 3,
                bgcolor: (theme) => theme.palette.taskStates[state].solid,
                "&:first-of-type": {
                  borderRadius: (theme) => `${radius("bar")(theme)} 0 0 ${radius("bar")(theme)}`,
                },
                "&:last-of-type": {
                  borderRadius: (theme) => `0 ${radius("bar")(theme)} ${radius("bar")(theme)} 0`,
                },
                "&:only-of-type": { borderRadius: radius("bar") },
                "&:hover": { filter: "brightness(1.15)" },
                "&:focus-visible": {
                  outlineOffset: 2,
                  position: "relative",
                  zIndex: 1,
                },
              }}
            />
          );
        })}
      </Box>
    </Tooltip>
  );
}

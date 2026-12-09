// The colour of a task state, as a chip (label and optional count) or a dot.
// The colours are the state's tone for the current mode (theme.palette
// .taskStates, from tokens.ts).
import Box from "@mui/material/Box";
import { SxProps, Theme } from "@mui/material/styles";
import { TaskState, taskStateLabel } from "../../types/taskState";
import { formatCount } from "../queueFormat";

export function StateDot({
  state,
  size = 6,
}: {
  state: TaskState;
  size?: number;
}) {
  return (
    <Box
      component="span"
      aria-hidden="true"
      data-state={state}
      sx={{
        display: "inline-block",
        width: size,
        height: size,
        borderRadius: "50%",
        flexShrink: 0,
        bgcolor: (theme) => theme.palette.taskStates[state].solid,
      }}
    />
  );
}

export function StateChip({
  state,
  count,
  sx,
}: {
  state: TaskState;
  count?: number;
  sx?: SxProps<Theme>;
}) {
  return (
    <Box
      component="span"
      data-state={state}
      sx={[
        (theme) => {
          const tone = theme.palette.taskStates[state];
          return {
            display: "inline-flex",
            alignItems: "center",
            gap: 0.75,
            height: 20,
            px: 0.875,
            borderRadius: `${theme.shell.radius.chip}px`,
            border: `1px solid ${tone.border}`,
            bgcolor: tone.bg,
            color: tone.fg,
            fontSize: theme.typography.caption.fontSize,
            fontWeight: 500,
            lineHeight: 1,
            whiteSpace: "nowrap",
          };
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <StateDot state={state} />
      {taskStateLabel[state]}
      {count !== undefined && (
        <Box component="span" sx={{ typography: "mono", opacity: 0.8 }}>
          {formatCount(count)}
        </Box>
      )}
    </Box>
  );
}

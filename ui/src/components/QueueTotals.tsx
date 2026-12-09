// QueueTotals is the Dashboard's strip of totals over every queue: tasks,
// retry, archived, and today's processed and failed counts. Retry and
// archived take their state's colour when non-zero, failed the error colour.
import { ReactNode, useId } from "react";
import Box from "@mui/material/Box";
import { Theme } from "@mui/material/styles";
import { Queue } from "../api";
import { TaskState } from "../types/taskState";
import { StateDot } from "./shared/StateChip";
import { Panel } from "./shared/Panel";
import { errorRate, formatCount } from "./queueFormat";

function Kpi({
  label,
  value,
  sub,
  state,
  color,
}: {
  label: string;
  value: number;
  sub: ReactNode;
  // A task state: a dot before the label, and the value in the state's
  // colour when non-zero.
  state?: TaskState;
  // The value's colour when non-zero (other than a state's).
  color?: (theme: Theme) => string;
}) {
  const labelId = useId();
  return (
    <Box
      role="group"
      aria-labelledby={labelId}
      sx={{
        flex: 1,
        minWidth: 0,
        px: 2,
        py: 1.5,
        "& + &": { borderLeft: 1, borderColor: "divider" },
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          typography: "caption",
          fontWeight: 500,
          color: "text.secondary",
        }}
      >
        {state && <StateDot state={state} />}
        <span id={labelId}>{label}</span>
      </Box>
      <Box
        data-testid="kpi-value"
        sx={(theme) => ({
          ...theme.typography.mono,
          fontSize: theme.typography.h1.fontSize,
          fontWeight: 500,
          letterSpacing: "-0.02em",
          mt: 0.5,
          color:
            value === 0
              ? theme.palette.text.primary
              : state
                ? theme.palette.taskStates[state].fg
                : (color?.(theme) ?? theme.palette.text.primary),
        })}
      >
        {formatCount(value)}
      </Box>
      <Box
        sx={{
          typography: "caption",
          color: "text.secondary",
          mt: 0.25,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {sub}
      </Box>
    </Box>
  );
}

export default function QueueTotals({ queues }: { queues: Queue[] }) {
  const sum = (f: (q: Queue) => number) =>
    queues.reduce((total, q) => total + f(q), 0);
  const processed = sum((q) => q.processed);
  const failed = sum((q) => q.failed);
  const retry = sum((q) => q.retry);
  const archived = sum((q) => q.archived);
  return (
    <Panel sx={(theme) => ({ display: "flex", mb: theme.shell.sectionGap })}>
      <Kpi
        label="Total tasks"
        value={sum((q) => q.size)}
        sub={`${formatCount(sum((q) => q.pending))} pending · ${formatCount(
          sum((q) => q.active)
        )} active`}
      />
      <Kpi
        label="Retry"
        state="retry"
        value={retry}
        sub={retry ? "failed, will run again" : "nothing failing"}
      />
      <Kpi
        label="Archived"
        state="archived"
        value={archived}
        sub={archived ? "gave up: run or delete" : "none"}
      />
      <Kpi
        label="Processed today"
        value={processed}
        sub={`${formatCount(processed - failed)} succeeded`}
      />
      <Kpi
        label="Failed today"
        value={failed}
        color={(theme) => theme.palette.error.main}
        sub={
          processed
            ? `${errorRate(failed, processed)} error rate`
            : "nothing processed yet"
        }
      />
    </Panel>
  );
}

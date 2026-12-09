// TaskFacts is the left column of task details: the task's facts as
// key/value lists in three sections, Identity, Timing and Retries. Timing
// lists only the times that apply to the task's state.
import { ReactNode } from "react";
import { Link as RouterLink } from "react-router";
import dayjs from "dayjs";
import Box from "@mui/material/Box";
import { Theme } from "@mui/material/styles";
import { TaskInfo } from "../../api";
import { queueDetailsPath } from "../../paths";
import { TaskState } from "../../types/taskState";
import {
  durationBefore,
  durationFromSeconds,
  stringifyDuration,
  timeAgo,
} from "../../utils";
import { Panel } from "../shared/Panel";
import { microFontSize, radius } from "../../theme";

// SectionLabel names a group of facts (Identity, Timing, Retries).
function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <Box
      component="h2"
      sx={{
        m: 0,
        fontSize: microFontSize,
        fontWeight: 600,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        color: "text.secondary",
      }}
    >
      {children}
    </Box>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box
      sx={{
        px: 2,
        py: 1.5,
        "& + &": { borderTop: 1, borderColor: "divider" },
      }}
    >
      <SectionLabel>{title}</SectionLabel>
      <Box
        component="dl"
        sx={{
          m: 0,
          mt: 0.75,
          display: "grid",
          gridTemplateColumns: "128px minmax(0, 1fr)",
          columnGap: 1.5,
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

// Fact is one row of a key/value list: the key, then its value in mono.
function Fact({ label, children }: { label: string; children: ReactNode }) {
  const rowSx = (theme: Theme) => ({
    minHeight: theme.shell.density.kvRow,
    display: "flex",
    alignItems: "center",
  });
  return (
    <>
      <Box component="dt" sx={[rowSx, { color: "text.secondary" }]}>
        {label}
      </Box>
      <Box
        component="dd"
        sx={[
          rowSx,
          {
            m: 0,
            py: 0.5,
            flexWrap: "wrap",
            typography: "mono",
            wordBreak: "break-all",
          },
        ]}
      >
        {children}
      </Box>
    </>
  );
}

// None is the value of a fact the task doesn't have.
const none = (
  <Box component="span" sx={{ color: "text.secondary" }}>
    —
  </Box>
);

// Time is a point in time in local time, then how far it is from now. The
// API leaves a time it doesn't have empty.
function Time({ ts }: { ts: string }) {
  if (!ts) return none;
  return (
    <>
      <time dateTime={ts}>{dayjs(ts).format("YYYY-MM-DD HH:mm:ss")}</time>
      <Box component="span" sx={{ color: "text.secondary", ml: 1 }}>
        {Date.parse(ts) > Date.now() ? durationBefore(ts) : timeAgo(ts)}
      </Box>
    </>
  );
}

const durationText = (seconds: number) =>
  stringifyDuration(durationFromSeconds(seconds));

// A timeout of 0 means none.
function duration(seconds: number): ReactNode {
  return seconds > 0 ? durationText(seconds) : none;
}

// RetryMeter is retried / max retries, as numbers and as a bar that turns
// red once the retries are used up.
function RetryMeter({ retried, max }: { retried: number; max: number }) {
  const share = max > 0 ? Math.min(1, retried / max) : 0;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "100%" }}>
      <span>
        {retried}
        <Box component="span" sx={{ color: "text.secondary" }}>
          {` / ${max}`}
        </Box>
      </span>
      <Box
        aria-hidden="true"
        sx={{
          flex: 1,
          maxWidth: 120,
          height: 4,
          borderRadius: radius("bar"),
          bgcolor: "divider",
          overflow: "hidden",
        }}
      >
        <Box
          sx={{
            width: `${share * 100}%`,
            height: "100%",
            bgcolor: retried >= max ? "error.main" : "text.secondary",
          }}
        />
      </Box>
    </Box>
  );
}

// The states whose tasks wait for a time to be processed at.
const waitingStates: TaskState[] = ["pending", "scheduled", "retry"];

export default function TaskFacts({ task }: { task: TaskInfo }) {
  const state = task.state as TaskState;
  return (
    <Panel>
      <Section title="Identity">
        <Fact label="ID">{task.id}</Fact>
        <Fact label="Type">{task.type}</Fact>
        <Fact label="Queue">
          <Box
            component={RouterLink}
            to={queueDetailsPath(task.queue)}
            sx={{
              color: "primary.main",
              textDecoration: "none",
              "&:hover": { textDecoration: "underline" },
            }}
          >
            {task.queue}
          </Box>
        </Fact>
      </Section>
      <Section title="Timing">
        {/* Only the times that apply to the task's state. The task API
            returns no start time for an active task. */}
        {waitingStates.includes(state) && (
          <Fact label="Next process at">
            <Time ts={task.next_process_at} />
          </Fact>
        )}
        {state === "completed" && (
          <Fact label="Completed at">
            <Time ts={task.completed_at} />
          </Fact>
        )}
        <Fact label="Timeout">{duration(task.timeout_seconds)}</Fact>
        <Fact label="Deadline">
          <Time ts={task.deadline} />
        </Fact>
        {state === "completed" && (
          <Fact label="TTL">
            {task.ttl_seconds > 0
              ? `${durationText(task.ttl_seconds)} left`
              : "expired"}
          </Fact>
        )}
      </Section>
      <Section title="Retries">
        <Fact label="Retried">
          <RetryMeter retried={task.retried} max={task.max_retry} />
        </Fact>
        <Fact label="Last failed at">
          <Time ts={task.last_failed_at} />
        </Fact>
      </Section>
    </Panel>
  );
}

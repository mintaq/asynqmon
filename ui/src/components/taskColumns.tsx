// The columns of each state's task table, after the ID column that every
// table starts with (TasksTable). Text that can be long (payload, result,
// error) is one line cut with an ellipsis, with the whole of it in a tooltip.
import { ReactNode } from "react";
import dayjs from "dayjs";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import { TaskInfo } from "../api";
import { TaskState } from "../types/taskState";
import {
  durationBefore,
  durationFromSeconds,
  prettifyPayload,
  stringifyDuration,
  timeAgo,
} from "../utils";
import { microFontSize } from "../theme";

export interface TaskColumn {
  key: string;
  label: string;
  // The column's CSS width. Columns without one share what is left.
  width?: string;
  // Numbers are right-aligned (and mono, as every cell).
  align?: "right";
  render: (task: TaskInfo, row: { actionPending: boolean }) => ReactNode;
}

// What the API sends in place of a payload or result that isn't text.
const BINARY = "non-printable bytes";

const ellipsisSx = {
  display: "block",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
} as const;

const muted = (text: ReactNode) => (
  <Box component="span" sx={{ color: "text.secondary" }}>
    {text}
  </Box>
);

// The whole of a long value, for a tooltip: pre-wrapped mono.
function TooltipPre({ children }: { children: ReactNode }) {
  return (
    <Box
      component="pre"
      sx={(theme) => ({
        m: 0,
        fontFamily: theme.typography.mono.fontFamily,
        fontSize: microFontSize,
        maxHeight: 320,
        overflow: "hidden",
        whiteSpace: "pre-wrap",
        wordBreak: "break-all",
      })}
    >
      {children}
    </Box>
  );
}

// Payload is a payload or result on one line, pretty-printed in full in
// its tooltip.
function Payload({ value }: { value: string }) {
  if (value === BINARY) {
    return muted(<i>binary</i>);
  }
  return (
    <Tooltip
      placement="bottom-start"
      enterDelay={400}
      title={<TooltipPre>{prettifyPayload(value)}</TooltipPre>}
      slotProps={{ tooltip: { sx: { maxWidth: 520 } } }}
    >
      <Box component="span" sx={[ellipsisSx, { color: "text.secondary" }]}>
        {value}
      </Box>
    </Tooltip>
  );
}

// The first line of an error, in the error colour; all of it in the
// tooltip.
function ErrorLine({ message }: { message: string }) {
  if (!message) return muted("—");
  return (
    <Tooltip
      enterDelay={400}
      title={<TooltipPre>{message}</TooltipPre>}
      slotProps={{ tooltip: { sx: { maxWidth: 560 } } }}
    >
      <Box component="span" sx={[ellipsisSx, { color: "error.main" }]}>
        {message.split("\n")[0]}
      </Box>
    </Tooltip>
  );
}

// A timestamp the API leaves unset: "-", empty, or Go's zero time.
const isUnset = (ts: string) =>
  !ts || ts === "-" || ts.startsWith("0001-01-01");

// When is a time relative to now ("in 3m2s", "3m2s ago"), the date and time
// in its tooltip.
function When({ ts }: { ts: string }) {
  if (isUnset(ts)) return muted("—");
  const relative =
    Date.parse(ts) > Date.now() ? durationBefore(ts) : timeAgo(ts);
  return (
    <Tooltip title={dayjs(ts).format("YYYY-MM-DD HH:mm:ss")}>
      <span>{relative}</span>
    </Tooltip>
  );
}

// Retries is "retried / max": the retried counts line up at the right of
// the column, the max in a fixed width after them.
function Retries({ task }: { task: TaskInfo }) {
  return (
    <Box component="span" sx={{ display: "inline-flex" }}>
      <span>{task.retried}</span>
      <Box
        component="span"
        sx={{
          width: "5ch",
          textAlign: "left",
          color: "text.secondary",
          whiteSpace: "pre",
        }}
      >
        {` / ${task.max_retry}`}
      </Box>
    </Box>
  );
}

const type: TaskColumn = {
  key: "type",
  label: "Type",
  width: "14%",
  render: (t) => <Box component="span" sx={ellipsisSx}>{t.type}</Box>,
};
const payload: TaskColumn = {
  key: "payload",
  label: "Payload",
  render: (t) => <Payload value={t.payload} />,
};
const retried: TaskColumn = {
  key: "retried",
  label: "Retried",
  width: "100px",
  align: "right",
  render: (t) => <Retries task={t} />,
};
const lastError: TaskColumn = {
  key: "last_error",
  label: "Last error",
  width: "22%",
  render: (t) => <ErrorLine message={t.error_message} />,
};
const time = (key: string, label: string, field: keyof TaskInfo) => ({
  key,
  label,
  width: "120px",
  render: (t: TaskInfo) => <When ts={String(t[field])} />,
});

export const taskColumns: Record<TaskState, TaskColumn[]> = {
  active: [
    type,
    payload,
    {
      key: "status",
      label: "Status",
      width: "100px",
      // Cancel is the only action on an active task.
      render: (t, { actionPending }) =>
        actionPending ? (
          "Canceling"
        ) : t.is_orphaned ? (
          <Box component="span" sx={{ color: "error.main" }}>
            Orphaned
          </Box>
        ) : (
          "Running"
        ),
    },
    {
      key: "started",
      label: "Started",
      width: "110px",
      render: (t) =>
        t.is_orphaned
          ? muted("—")
          : t.start_time === "-"
          ? "just now"
          : <When ts={t.start_time} />,
    },
    time("deadline", "Deadline", "deadline"),
  ],
  pending: [type, payload, retried],
  aggregating: [
    type,
    payload,
    {
      key: "group",
      label: "Group",
      width: "22%",
      render: (t) => <Box component="span" sx={ellipsisSx}>{t.group}</Box>,
    },
  ],
  scheduled: [type, payload, time("process_in", "Process in", "next_process_at")],
  retry: [
    type,
    payload,
    time("retry_in", "Retry in", "next_process_at"),
    lastError,
    retried,
  ],
  archived: [
    type,
    payload,
    time("last_failed", "Last failed", "last_failed_at"),
    lastError,
  ],
  completed: [
    type,
    payload,
    time("completed", "Completed", "completed_at"),
    {
      key: "result",
      label: "Result",
      width: "20%",
      render: (t) => <Payload value={t.result} />,
    },
    {
      key: "ttl",
      label: "TTL",
      width: "90px",
      align: "right",
      render: (t) =>
        t.ttl_seconds > 0
          ? stringifyDuration(durationFromSeconds(t.ttl_seconds))
          : muted("expired"),
    },
  ],
};

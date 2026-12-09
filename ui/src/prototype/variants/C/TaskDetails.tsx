// PROTOTYPE (#29), throwaway: variant C's Task details. The task's life is the
// page: a vertical timeline of the stages it went through (as far as TaskInfo
// tells), the one it is in now highlighted in its state colour, and the next
// ones dimmed. Payload and result follow as full-width code blocks.
import { ReactNode } from "react";
import { useParams } from "react-router";
import { AxiosError } from "axios";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import { TaskInfo } from "../../../api";
import { TaskDetailsRouteParams } from "../../../paths";
import { TaskState } from "../../../types/taskState";
import {
  durationBefore,
  durationFromSeconds,
  monoFont,
  prettifyPayload,
  ProtoLink,
  queueDetailsPath,
  StateChip,
  stateTone,
  stringifyDuration,
  timeAgo,
  useProto,
  useStubAction,
  useTask,
} from "../../shared";
import { CodeBlock, Column, fmtTime, hasTime, SectionLabel, useDestructive } from "./ui";

type Status = "past" | "current" | "future";

interface Stage {
  key: string;
  tone: TaskState | "neutral";
  title: ReactNode;
  status: Status;
  at?: string; // timestamp of the stage, if TaskInfo knows it
  atLabel?: string; // relative form of `at`
  body?: ReactNode;
  error?: string;
}

const NON_PRINTABLE = "non-printable bytes";

function dur(seconds: number): string {
  return stringifyDuration(durationFromSeconds(seconds));
}

function stagesOf(t: TaskInfo): Stage[] {
  const state = t.state as TaskState;
  const s: Stage[] = [];
  const failed = hasTime(t.last_failed_at);
  const left = Math.max(0, t.max_retry - t.retried);

  s.push({
    key: "enqueued",
    tone: "neutral",
    status: "past",
    title: "Enqueued",
    body: (
      <>
        into <M>{t.queue}</M>
        {t.group && (
          <>
            {" "}
            in group <M>{t.group}</M>
          </>
        )}
      </>
    ),
  });

  const failure = (status: Status): Stage => ({
    key: "failed",
    tone: state === "archived" ? "archived" : "retry",
    status,
    title: t.retried > 1 ? `Failed, ${t.retried} times` : "Failed",
    at: t.last_failed_at,
    atLabel: timeAgo(t.last_failed_at),
    body: t.retried > 1 ? "Last failure:" : undefined,
    error: t.error_message,
  });
  const completedNext: Stage = {
    key: "completed-next",
    tone: "completed",
    status: "future",
    title: "Completed",
    body: "when the handler returns without an error",
  };

  switch (state) {
    case "aggregating":
      s.push(
        {
          key: "aggregating",
          tone: "aggregating",
          status: "current",
          title: "Aggregating",
          body: (
            <>
              waits in group <M>{t.group}</M> until the group is flushed into one batch task (grace
              period, max delay or max size)
            </>
          ),
        },
        { key: "pending-next", tone: "pending", status: "future", title: "Pending", body: "as part of the batch task" },
        { key: "active-next", tone: "active", status: "future", title: "Active" },
        completedNext
      );
      break;
    case "scheduled":
      s.push(
        {
          key: "scheduled",
          tone: "scheduled",
          status: "current",
          title: "Scheduled",
          at: t.next_process_at,
          atLabel: durationBefore(t.next_process_at),
          body: "moves to pending when it is due",
        },
        { key: "pending-next", tone: "pending", status: "future", title: "Pending" },
        { key: "active-next", tone: "active", status: "future", title: "Active" },
        completedNext
      );
      break;
    case "pending":
      if (failed) s.push(failure("past"));
      s.push(
        {
          key: "pending",
          tone: "pending",
          status: "current",
          title: "Pending",
          body: "waiting for a free worker",
        },
        { key: "active-next", tone: "active", status: "future", title: "Active" },
        completedNext
      );
      break;
    case "active":
      if (failed) s.push(failure("past"));
      s.push(
        {
          key: "active",
          tone: "active",
          status: "current",
          title: t.retried > 0 ? `Active, retry ${t.retried} of ${t.max_retry}` : "Active",
          at: hasTime(t.start_time) ? t.start_time : undefined,
          atLabel: hasTime(t.start_time) ? `since ${timeAgo(t.start_time).replace(" ago", "")}` : undefined,
          body: (
            <>
              {t.is_orphaned
                ? "orphaned: its worker stopped reporting; it will be recovered when its lease expires"
                : "a worker is processing it"}
              {t.timeout_seconds > 0 && <> · times out after <M>{dur(t.timeout_seconds)}</M></>}
              {hasTime(t.deadline) && <> · deadline <M>{durationBefore(t.deadline)}</M></>}
            </>
          ),
        },
        completedNext,
        {
          key: "retry-next",
          tone: "retry",
          status: "future",
          title: left > 0 ? "or Retry" : "or Archived",
          body: left > 0 ? `on failure, ${left} retries left` : "on failure, no retries left",
        }
      );
      break;
    case "retry":
      s.push({ key: "active-past", tone: "active", status: "past", title: "Active", body: "ran and returned an error" });
      if (failed) s.push(failure("past"));
      s.push(
        {
          key: "retry",
          tone: "retry",
          status: "current",
          title: (
            <>
              Retry <M>{t.retried}</M> of <M>{t.max_retry}</M>
            </>
          ),
          at: t.next_process_at,
          atLabel: durationBefore(t.next_process_at),
          body: `runs again when it is due; ${left > 0 ? `${left} more ${left === 1 ? "retry" : "retries"} after this one` : "this is the last retry"}`,
        },
        { key: "active-next", tone: "active", status: "future", title: "Active", body: `attempt ${t.retried + 1}` },
        completedNext,
        {
          key: "archived-next",
          tone: "archived",
          status: "future",
          title: "or Archived",
          body: "if every retry fails",
        }
      );
      break;
    case "archived":
      s.push({ key: "active-past", tone: "active", status: "past", title: "Active", body: "ran and returned an error" });
      if (failed) s.push(failure("past"));
      s.push(
        {
          key: "archived",
          tone: "archived",
          status: "current",
          title: "Archived",
          at: failed ? t.last_failed_at : undefined,
          atLabel: failed ? timeAgo(t.last_failed_at) : undefined,
          body:
            t.retried >= t.max_retry
              ? `gave up after ${t.retried} of ${t.max_retry} retries`
              : `gave up after ${t.retried} of ${t.max_retry} retries: the handler asked to skip retrying`,
        },
        {
          key: "trimmed",
          tone: "neutral",
          status: "future",
          title: "Removed from the archive",
          body: "after 90 days or when the archive is full, unless run or deleted first",
        }
      );
      break;
    case "completed": {
      const expires = new Date(Date.now() + t.ttl_seconds * 1000).toISOString();
      s.push(
        { key: "active-past", tone: "active", status: "past", title: "Active" },
        {
          key: "completed",
          tone: "completed",
          status: "current",
          title: "Completed",
          at: t.completed_at,
          atLabel: timeAgo(t.completed_at),
          body: "the handler returned without an error; its result is below",
        },
        {
          key: "expires",
          tone: "neutral",
          status: "future",
          title: t.ttl_seconds > 0 ? "Deleted" : "Expired",
          at: t.ttl_seconds > 0 ? expires : undefined,
          atLabel: t.ttl_seconds > 0 ? `in ${dur(t.ttl_seconds)}` : undefined,
          body: t.ttl_seconds > 0 ? "when its retention ends" : "retention has ended",
        }
      );
      break;
    }
  }
  return s;
}

function M({ children }: { children: ReactNode }) {
  return (
    <Box component="span" sx={{ fontFamily: monoFont, fontSize: "0.95em", color: "text.primary" }}>
      {children}
    </Box>
  );
}

const actionsOf: Record<TaskState, ("run" | "archive" | "delete" | "cancel")[]> = {
  active: ["cancel"],
  pending: ["archive", "delete"],
  aggregating: ["run", "archive", "delete"],
  scheduled: ["run", "archive", "delete"],
  retry: ["run", "archive", "delete"],
  archived: ["run", "delete"],
  completed: ["delete"],
};
const actionMeta = {
  run: { label: "Run now", icon: <PlayArrowIcon sx={{ fontSize: 16 }} /> },
  archive: { label: "Archive", icon: <ArchiveOutlinedIcon sx={{ fontSize: 16 }} /> },
  delete: { label: "Delete", icon: <DeleteOutlineIcon sx={{ fontSize: 16 }} /> },
  cancel: { label: "Cancel", icon: <CancelOutlinedIcon sx={{ fontSize: 16 }} /> },
};

export default function TaskDetails() {
  const { qname, taskId } = useParams() as TaskDetailsRouteParams;
  const { data: task, error, isPending } = useTask(qname, taskId);
  const notFound = (error as AxiosError | null)?.response?.status === 404;

  if (notFound) {
    return (
      <Column>
        <Box
          sx={{
            mt: 4,
            py: 7,
            px: 3,
            textAlign: "center",
            border: 1,
            borderStyle: "dashed",
            borderColor: "divider",
            borderRadius: "8px",
          }}
        >
          <Box sx={{ fontFamily: monoFont, fontSize: 22, fontWeight: 600, mb: 1 }}>{taskId}</Box>
          <Box sx={{ fontSize: 15, fontWeight: 600, mb: 0.5 }}>Task not found</Box>
          <Box sx={{ color: "text.secondary", maxWidth: 460, mx: "auto", lineHeight: 1.6 }}>
            It no longer exists in <M>{qname}</M>. It may have been processed, expired or deleted while you
            were looking.
          </Box>
          <Button
            component={ProtoLink}
            to={queueDetailsPath(qname)}
            variant="outlined"
            color="inherit"
            sx={{ mt: 2.5, borderColor: "divider" }}
          >
            Back to {qname}
          </Button>
        </Box>
      </Column>
    );
  }
  if (error) {
    return (
      <Column>
        <Box sx={{ color: "error.main", py: 4 }}>Could not load the task: {(error as AxiosError).message}</Box>
      </Column>
    );
  }
  if (isPending || !task) {
    return (
      <Column>
        <Skeleton width={160} />
        <Skeleton width={260} sx={{ fontSize: 28 }} />
        <Skeleton variant="rectangular" height={36} sx={{ mt: 2, borderRadius: "6px" }} />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} variant="rectangular" height={56} sx={{ mt: 2, ml: 5, borderRadius: "6px" }} />
        ))}
      </Column>
    );
  }
  return <Details task={task} />;
}

function Details({ task: t }: { task: TaskInfo }) {
  const stub = useStubAction();
  const destroy = useDestructive();
  const state = t.state as TaskState;
  const stages = stagesOf(t);
  const payload = t.payload === NON_PRINTABLE ? null : prettifyPayload(t.payload);
  return (
    <Column>
      {/* header */}
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ fontSize: 12.5, color: "text.secondary", mb: 0.5 }}>
            <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary", fontWeight: 500 }}>
              {t.type}
            </Box>{" "}
            task
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <Box
              component="h1"
              sx={{ m: 0, fontFamily: monoFont, fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em" }}
            >
              {t.id}
            </Box>
            <StateChip state={state} sx={{ height: 22, fontSize: 12.5 }} />
          </Box>
        </Box>
        <Box sx={{ display: "flex", gap: 1, pt: 2.25 }}>
          {actionsOf[state].map((k) => (
            <Button
              key={k}
              variant={k === "run" ? "contained" : "outlined"}
              color={k === "delete" ? "error" : k === "run" ? "primary" : "inherit"}
              startIcon={actionMeta[k].icon}
              onClick={
                k === "delete"
                  ? destroy(
                      `Delete ${t.id}`,
                      `Delete task ${t.id}?`,
                      <>
                        The {state} <Box component="span" sx={{ fontFamily: monoFont }}>{t.type}</Box> task
                        is removed from <Box component="span" sx={{ fontFamily: monoFont }}>{t.queue}</Box>{" "}
                        for good. It cannot be run again.
                      </>
                    )
                  : stub(`${actionMeta[k].label} ${t.id}`)
              }
              sx={k === "archive" || k === "cancel" ? { borderColor: "divider" } : undefined}
            >
              {actionMeta[k].label}
            </Button>
          ))}
        </Box>
      </Box>

      <Facts task={t} />

      <SectionLabel>Lifecycle</SectionLabel>
      <Timeline stages={stages} />

      <SectionLabel>Payload</SectionLabel>
      {payload === null ? (
        <CodeBlock>
          <Box component="span" sx={{ color: "text.secondary" }}>
            Binary payload, not printable.
          </Box>
        </CodeBlock>
      ) : (
        <CodeBlock>{payload}</CodeBlock>
      )}

      {state === "completed" && (
        <>
          <SectionLabel>Result</SectionLabel>
          {t.result === NON_PRINTABLE || !t.result ? (
            <CodeBlock>
              <Box component="span" sx={{ color: "text.secondary" }}>
                {t.result ? "Binary result, not printable." : "No result was written."}
              </Box>
            </CodeBlock>
          ) : (
            <CodeBlock maxHeight={480}>{prettifyPayload(t.result)}</CodeBlock>
          )}
        </>
      )}
    </Column>
  );
}

function Facts({ task: t }: { task: TaskInfo }) {
  const facts: [string, ReactNode][] = [
    [
      "Queue",
      <Box
        component={ProtoLink}
        to={queueDetailsPath(t.queue)}
        sx={{ color: "primary.main", textDecoration: "none", "&:hover": { textDecoration: "underline" } }}
      >
        {t.queue}
      </Box>,
    ],
    ["Group", t.group || "–"],
    ["Timeout", t.timeout_seconds > 0 ? dur(t.timeout_seconds) : "–"],
    ["Deadline", hasTime(t.deadline) ? fmtTime(t.deadline) : "–"],
    ["Retried", `${t.retried} / ${t.max_retry}`],
  ];
  return (
    <Box
      sx={{
        mt: 2.5,
        display: "flex",
        border: 1,
        borderColor: "divider",
        borderRadius: "6px",
        bgcolor: "background.paper",
      }}
    >
      {facts.map(([k, v], i) => (
        <Box
          key={k}
          sx={{
            flex: k === "Group" ? 1.6 : 1,
            minWidth: 0,
            px: 1.75,
            py: 1,
            borderLeft: i === 0 ? 0 : 1,
            borderColor: "divider",
          }}
        >
          <Box sx={{ fontSize: 11, color: "text.secondary", mb: 0.25 }}>{k}</Box>
          <Box
            sx={{
              fontFamily: monoFont,
              fontSize: 12.5,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              color: v === "–" ? "text.disabled" : "text.primary",
            }}
          >
            {v}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

const RAIL = 36; // px: the timeline's left rail

function Timeline({ stages }: { stages: Stage[] }) {
  const { mode, tokens } = useProto();
  return (
    <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
      {stages.map((st, i) => {
        const last = i === stages.length - 1;
        const next = stages[i + 1];
        const tone = st.tone === "neutral" ? null : stateTone(st.tone, mode);
        const solid = tone?.solid ?? tokens.textFaint;
        const isCur = st.status === "current";
        const isFut = st.status === "future";
        // the line below this node: solid while the next stage is reached,
        // dashed into the future
        const lineFuture = next?.status === "future";
        return (
          <Box component="li" key={st.key} sx={{ display: "flex", position: "relative" }}>
            {/* rail */}
            <Box sx={{ width: RAIL, flexShrink: 0, position: "relative" }}>
              {!last && (
                <Box
                  sx={{
                    position: "absolute",
                    left: RAIL / 2 - 1,
                    top: isCur ? 30 : 22,
                    bottom: -(isCur ? 0 : 0),
                    height: "calc(100% - 14px)",
                    borderLeft: `2px ${lineFuture ? "dashed" : "solid"} ${lineFuture ? tokens.border : tokens.borderStrong}`,
                  }}
                />
              )}
              <Box
                sx={{
                  position: "absolute",
                  left: RAIL / 2,
                  top: isCur ? 22 : 14,
                  transform: "translate(-50%, -50%)",
                  width: isCur ? 14 : 10,
                  height: isCur ? 14 : 10,
                  borderRadius: "50%",
                  bgcolor: isFut ? "background.default" : solid,
                  border: isFut ? `1.5px solid ${tokens.borderStrong}` : "none",
                  boxShadow: isCur ? `0 0 0 4px ${tone?.bg ?? tokens.sunken}, 0 0 0 5px ${tone?.border ?? tokens.border}` : "none",
                  boxSizing: "border-box",
                }}
              />
            </Box>
            {/* content */}
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                mb: isCur ? 2 : 1,
                mt: isCur ? 0.5 : 0,
                ...(isCur
                  ? {
                      border: 1,
                      borderColor: tone?.border ?? tokens.border,
                      bgcolor: tone?.bg ?? tokens.sunken,
                      borderRadius: "8px",
                      px: 2,
                      py: 1.5,
                    }
                  : { px: 0.25, py: 0.5 }),
              }}
            >
              <Box sx={{ display: "flex", alignItems: "baseline", gap: 2 }}>
                <Box
                  sx={{
                    fontSize: isCur ? 15 : 13.5,
                    fontWeight: isCur ? 600 : 500,
                    color: isFut ? "text.disabled" : isCur && tone ? tone.fg : "text.primary",
                  }}
                >
                  {st.title}
                </Box>
                {st.body && (
                  <Box
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: 12.5,
                      color: isFut ? "text.disabled" : "text.secondary",
                    }}
                  >
                    {st.body}
                  </Box>
                )}
                {!st.body && <Box sx={{ flex: 1 }} />}
                {st.atLabel && (
                  <Box sx={{ textAlign: "right", whiteSpace: "nowrap", fontFamily: monoFont }}>
                    <Box
                      component="span"
                      sx={{
                        fontSize: isCur ? 14 : 12.5,
                        fontWeight: isCur ? 600 : 400,
                        color: isFut ? "text.disabled" : isCur && tone ? tone.fg : "text.primary",
                      }}
                    >
                      {st.atLabel}
                    </Box>
                    {st.at && (
                      <Box
                        component="span"
                        sx={{ fontSize: 11.5, color: isFut ? "text.disabled" : "text.secondary", ml: 1 }}
                      >
                        {fmtTime(st.at)}
                      </Box>
                    )}
                  </Box>
                )}
              </Box>
              {st.error && (
                <Box sx={{ mt: 1 }}>
                  <ErrorBlock text={st.error} />
                </Box>
              )}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

function ErrorBlock({ text }: { text: string }) {
  const { tokens } = useProto();
  return (
    <Box
      component="pre"
      sx={{
        m: 0,
        p: 1.5,
        pl: 1.75,
        fontFamily: monoFont,
        fontSize: 12,
        lineHeight: 1.65,
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
        borderRadius: "6px",
        border: 1,
        borderColor: "divider",
        borderLeft: 3,
        borderLeftColor: "error.main",
        bgcolor: tokens.sunken,
        color: "text.primary",
        maxHeight: 260,
        overflow: "auto",
      }}
    >
      {text}
    </Box>
  );
}

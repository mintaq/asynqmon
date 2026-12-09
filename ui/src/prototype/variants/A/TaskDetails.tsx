// PROTOTYPE (#29), throwaway: variant A's Task details. Header with the
// state's actions, then a definition list on the left and the payload and
// result as code panels on the right.
import { ReactNode } from "react";
import { useParams } from "react-router";
import { AxiosError } from "axios";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import SearchOffIcon from "@mui/icons-material/SearchOff";
import { TaskInfo } from "../../../api";
import { TaskState } from "../../../types/taskState";
import {
  durationFromSeconds,
  monoFont,
  paths,
  prettifyPayload,
  ProtoLink,
  queueDetailsPath,
  stateLabel,
  StateChip,
  stringifyDuration,
  useProto,
  useTask,
  useToast,
} from "../../shared";
import { useAct } from "./Feedback";
import {
  absTime,
  actionMeta,
  BINARY,
  isUnset,
  Panel,
  PanelHeader,
  relTime,
  KV_H,
  SectionLabel,
  stateActions,
} from "./ui";

function useCopy() {
  const toast = useToast();
  return (text: string, what: string) => () => {
    if (!navigator.clipboard) {
      toast(`Could not copy ${what.toLowerCase()}: the clipboard needs a secure (https) page`, { error: true });
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => toast(`${what} copied`),
      (e: Error) => toast(`Could not copy ${what.toLowerCase()}: ${e.message}`, { error: true })
    );
  };
}

function CopyButton({ text, what }: { text: string; what: string }) {
  const copy = useCopy();
  return (
    <Tooltip title={`Copy ${what.toLowerCase()}`}>
      <IconButton size="small" onClick={copy(text, what)} sx={{ p: 0.5, color: "text.secondary", borderRadius: "4px" }}>
        <ContentCopyIcon sx={{ fontSize: 15 }} />
      </IconButton>
    </Tooltip>
  );
}

// ---------- definition list ----------

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <>
      <Box component="dt" sx={{ color: "text.secondary", fontSize: 12, minHeight: KV_H, display: "flex", alignItems: "center" }}>
        {k}
      </Box>
      <Box component="dd" sx={{ m: 0, minHeight: KV_H, py: 0.5, display: "flex", alignItems: "center", flexWrap: "wrap", fontFamily: monoFont, fontSize: 12, minWidth: 0, wordBreak: "break-all" }}>
        {children}
      </Box>
    </>
  );
}

const none = <Box component="span" sx={{ color: "text.secondary" }}>—</Box>;

function Time({ ts }: { ts: string }) {
  if (isUnset(ts)) return none;
  return (
    <>
      {absTime(ts)}
      <Box component="span" sx={{ color: "text.secondary", ml: 1, fontFamily: "inherit" }}>
        {relTime(ts)}
      </Box>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box sx={{ px: 2, py: 1.5, "& + &": { borderTop: 1, borderColor: "divider" } }}>
      <SectionLabel>{title}</SectionLabel>
      <Box component="dl" sx={{ m: 0, mt: 0.75, display: "grid", gridTemplateColumns: "128px 1fr", columnGap: 1.5 }}>
        {children}
      </Box>
    </Box>
  );
}

function RetryMeter({ retried, max }: { retried: number; max: number }) {
  const { tokens } = useProto();
  const pct = max > 0 ? Math.min(1, retried / max) : 0;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
      <span>
        {retried}
        <Box component="span" sx={{ color: "text.secondary" }}> / {max}</Box>
      </span>
      <Box sx={{ flex: 1, maxWidth: 120, height: 4, borderRadius: 2, bgcolor: tokens.border, overflow: "hidden" }}>
        <Box sx={{ width: `${pct * 100}%`, height: "100%", bgcolor: retried >= max ? "error.main" : tokens.textMuted }} />
      </Box>
    </Box>
  );
}

function Facts({ task, qname }: { task: TaskInfo; qname: string }) {
  const st = task.state;
  const dur = (s: number) => (s > 0 ? stringifyDuration(durationFromSeconds(s)) : none);
  return (
    <Panel>
      <Section title="Identity">
        <Row k="ID">{task.id}</Row>
        <Row k="Type">{task.type}</Row>
        <Row k="Queue">
          <Box component={ProtoLink} to={queueDetailsPath(qname)} sx={{ color: "primary.main", textDecoration: "none", "&:hover": { textDecoration: "underline" } }}>
            {task.queue}
          </Box>
        </Row>
        <Row k="Group">{task.group || none}</Row>
      </Section>
      <Section title="Timing">
        {/* Only the times that apply to the task's state. */}
        {st !== "active" && st !== "completed" && (
          <Row k="Next process at">
            <Time ts={task.next_process_at} />
          </Row>
        )}
        {/* The task API returns no start time (only the list does). */}
        {st === "active" && !isUnset(task.start_time) && (
          <Row k="Started at">
            <Time ts={task.start_time} />
          </Row>
        )}
        {st === "completed" && (
          <Row k="Completed at">
            <Time ts={task.completed_at} />
          </Row>
        )}
        <Row k="Timeout">{dur(task.timeout_seconds)}</Row>
        <Row k="Deadline">
          <Time ts={task.deadline} />
        </Row>
        {st === "completed" && (
          <Row k="TTL">
            {task.ttl_seconds > 0
              ? `${stringifyDuration(durationFromSeconds(task.ttl_seconds))} left`
              : "expired"}
          </Row>
        )}
      </Section>
      <Section title="Retries">
        <Row k="Retried">
          <RetryMeter retried={task.retried} max={task.max_retry} />
        </Row>
        <Row k="Last failed at">
          <Time ts={task.last_failed_at} />
        </Row>
      </Section>
    </Panel>
  );
}

// ---------- code panels ----------

function CodePanel({ title, value }: { title: string; value: string }) {
  const { tokens } = useProto();
  const binary = value === BINARY || value === "";
  const pretty = binary ? "" : prettifyPayload(value);
  return (
    <Panel>
      <PanelHeader title={title}>
        {!binary && (
          <>
            <Box sx={{ fontFamily: monoFont, fontSize: 11, color: "text.secondary" }}>
              {new Blob([value]).size.toLocaleString()} B · {pretty === value ? "text" : "json"}
            </Box>
            <CopyButton text={pretty} what={title} />
          </>
        )}
      </PanelHeader>
      {binary ? (
        <Box sx={{ px: 2, py: 2.5, fontSize: 12, color: "text.secondary", bgcolor: tokens.sunken }}>
          {value === "" ? "Empty." : "Binary data: not printable as text."}
        </Box>
      ) : (
        <Box
          component="pre"
          sx={{
            m: 0,
            px: 2,
            py: 1.5,
            maxHeight: 420,
            overflow: "auto",
            bgcolor: tokens.sunken,
            fontFamily: monoFont,
            fontSize: 12,
            lineHeight: 1.6,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {pretty}
        </Box>
      )}
    </Panel>
  );
}

function ErrorBlock({ message, at }: { message: string; at: string }) {
  return (
    <Box
      sx={(theme) => ({
        border: 1,
        borderColor: alpha(theme.palette.error.main, 0.35),
        bgcolor: alpha(theme.palette.error.main, theme.palette.mode === "dark" ? 0.1 : 0.05),
        borderRadius: "6px",
        overflow: "hidden",
        mb: 2,
      })}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, height: 36, color: "error.main", fontSize: 13, fontWeight: 600 }}>
        <ErrorOutlineIcon sx={{ fontSize: 17 }} />
        Last error
        {!isUnset(at) && (
          <Box component="span" sx={{ color: "text.secondary", fontWeight: 400, fontSize: 12 }}>
            {relTime(at)}
          </Box>
        )}
        <Box sx={{ flex: 1 }} />
        <CopyButton text={message} what="Error" />
      </Box>
      <Box
        component="pre"
        sx={{ m: 0, px: 1.5, pb: 1.5, fontFamily: monoFont, fontSize: 12, lineHeight: 1.6, whiteSpace: "pre-wrap", wordBreak: "break-word", color: "text.primary" }}
      >
        {message}
      </Box>
    </Box>
  );
}

// ---------- page ----------

function BackLink({ qname, state }: { qname: string; state?: TaskState }) {
  return (
    <Box
      component={ProtoLink}
      to={queueDetailsPath(qname, state)}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        fontSize: 12,
        color: "text.secondary",
        textDecoration: "none",
        mb: 1,
        "&:hover": { color: "text.primary" },
      }}
    >
      <ArrowBackIcon sx={{ fontSize: 14 }} />
      <Box component="span" sx={{ fontFamily: monoFont }}>{qname}</Box>
      {state && <span>· {stateLabel[state]}</span>}
    </Box>
  );
}

export default function TaskDetails() {
  const { qname, taskId } = useParams() as { qname: string; taskId: string };
  const { data: task, error, isPending } = useTask(qname, taskId);
  const act = useAct();
  const notFound = (error as AxiosError | null)?.response?.status === 404;
  const state = task?.state as TaskState | undefined;

  if (notFound) {
    return (
      <Box sx={{ px: 3.5, py: 3, maxWidth: 1480, mx: "auto" }}>
        <BackLink qname={qname} />
        <Panel sx={{ mt: 1, py: 7, textAlign: "center" }}>
          <SearchOffIcon aria-hidden sx={{ fontSize: 28, color: "text.secondary" }} />
          <Box sx={{ fontSize: 15, fontWeight: 600, mt: 1 }}>Task not found</Box>
          <Box sx={{ color: "text.secondary", mt: 0.75, maxWidth: 460, mx: "auto" }}>
            <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>{taskId}</Box> no longer exists in{" "}
            <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>{qname}</Box>. It may have been processed, expired or deleted.
          </Box>
          <Box sx={{ display: "flex", gap: 1, justifyContent: "center", mt: 2.5 }}>
            <Button variant="outlined" color="inherit" component={ProtoLink} to={queueDetailsPath(qname)}>
              Back to {qname}
            </Button>
            <Button color="inherit" component={ProtoLink} to={paths.HOME}>
              All queues
            </Button>
          </Box>
        </Panel>
      </Box>
    );
  }

  return (
    <Box sx={{ px: 3.5, py: 3, maxWidth: 1480, mx: "auto" }}>
      <BackLink qname={qname} state={state} />

      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 3, minHeight: 34 }}>
        <Box component="h1" sx={{ m: 0, fontFamily: monoFont, fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em" }}>
          {taskId}
        </Box>
        <CopyButton text={taskId} what="Task ID" />
        {state ? <StateChip state={state} /> : isPending && <Skeleton width={80} height={24} />}
        {task && (
          <Box component="span" sx={{ color: "text.secondary", fontFamily: monoFont, fontSize: 12 }}>
            {task.type}
          </Box>
        )}
        <Box sx={{ flex: 1 }} />
        {state &&
          stateActions[state].map((k) => {
            const { label, Icon, danger } = actionMeta[k];
            return (
              <Button
                key={k}
                variant="outlined"
                color={danger ? "error" : "inherit"}
                startIcon={<Icon />}
                onClick={act(
                  `${label} ${state} task ${taskId}`,
                  k === "delete" ? { title: `Delete task \`${taskId}\`?`, body: "The task is removed from the queue. This can't be undone." } : undefined
                )}
                sx={danger ? undefined : { borderColor: "divider" }}
              >
                {label}
              </Button>
            );
          })}
      </Box>

      {error && !notFound ? (
        <Panel sx={{ p: 3, color: "error.main" }}>Could not load the task: {String(error.message)}</Panel>
      ) : !task ? (
        <Box sx={{ display: "grid", gridTemplateColumns: "minmax(340px, 420px) 1fr", gap: 2 }}>
          <Skeleton variant="rounded" height={420} />
          <Skeleton variant="rounded" height={260} />
        </Box>
      ) : (
        <>
          {task.error_message && <ErrorBlock message={task.error_message} at={task.last_failed_at} />}
          <Box sx={{ display: "grid", gridTemplateColumns: "minmax(340px, 420px) minmax(0, 1fr)", gap: 2, alignItems: "start" }}>
            <Facts task={task} qname={qname} />
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <CodePanel title="Payload" value={task.payload} />
              {task.state === "completed" && <CodePanel title="Result" value={task.result} />}
            </Box>
          </Box>
        </>
      )}
    </Box>
  );
}

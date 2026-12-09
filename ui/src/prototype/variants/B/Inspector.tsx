// PROTOTYPE (#29), throwaway: variant B's task inspector. One component, two
// layouts: "pane" is the right pane of the queue page (everything stacked,
// so triage needs no clicks), "page" is the Task details route (a header with
// the breadcrumb, then tabs).
import { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { AxiosError } from "axios";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import CloseIcon from "@mui/icons-material/Close";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { TaskInfo } from "../../../api";
import { TaskState } from "../../../types/taskState";
import {
  durationBefore,
  durationFromSeconds,
  monoFont,
  paths,
  ProtoLink,
  queueDetailsPath,
  StateChip,
  stateLabel,
  stringifyDuration,
  taskDetailsPath,
  timeAgo,
  useProto,
  useTask,
} from "../../shared";
import { useGuarded } from "./Feedback";
import {
  ActionButton,
  actionLabel,
  CodeBlock,
  CopyButton,
  Hint,
  KV,
  KVGrid,
  Label,
  PaneBody,
  Section,
  absTime,
  stateActions,
} from "./ui";

const BINARY = "non-printable bytes";
const ZERO = "0001-01-01T00:00:00Z";

export function hasTime(ts: string | undefined): ts is string {
  return !!ts && ts !== "-" && ts !== ZERO;
}

export function firstLine(s: string): string {
  return s.split("\n", 1)[0];
}

type InspectorTab = "overview" | "payload" | "result" | "error";

export default function TaskInspector({
  qname,
  taskId,
  layout,
  onClose,
}: {
  qname: string;
  taskId: string;
  layout: "pane" | "page";
  onClose?: () => void;
}) {
  const { data: task, error, isPending } = useTask(qname, taskId);
  const notFound = (error as AxiosError | null)?.response?.status === 404;

  const body = notFound ? (
    <NotFound qname={qname} taskId={taskId} />
  ) : error ? (
    <Hint>Could not load the task: {String((error as AxiosError).message)}</Hint>
  ) : isPending || !task ? (
    <Hint>Loading task…</Hint>
  ) : layout === "pane" ? (
    <StackedBody task={task} />
  ) : (
    <TabbedBody task={task} />
  );

  return (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
      {layout === "pane" ? (
        <PaneHead qname={qname} taskId={taskId} task={task} onClose={onClose} />
      ) : (
        <PageHead qname={qname} taskId={taskId} task={task} />
      )}
      {layout === "pane" ? <PaneBody sx={{ p: 2 }}>{body}</PaneBody> : body}
    </Box>
  );
}

/* --------------------------------------------------------------- headers */

function Actions({ task }: { task: TaskInfo }) {
  const guarded = useGuarded();
  const kinds = stateActions[task.state as TaskState] ?? [];
  return (
    <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
      {kinds.map((k, i) => (
        <ActionButton
          key={k}
          kind={k}
          primary={i === 0 && k === "run"}
          disabled={k === "cancel" && task.is_orphaned}
          onClick={guarded(
            `${actionLabel[k]} ${task.state} task ${task.id}`,
            k === "delete"
              ? {
                  title: `Delete task ${task.id}?`,
                  body: `The ${task.state} task is removed from ${task.queue} for good.`,
                  confirmLabel: "Delete task",
                }
              : undefined
          )}
        />
      ))}
    </Box>
  );
}

function PaneHead({
  qname,
  taskId,
  task,
  onClose,
}: {
  qname: string;
  taskId: string;
  task?: TaskInfo;
  onClose?: () => void;
}) {
  const { tokens } = useProto();
  return (
    <Box
      sx={{
        flexShrink: 0,
        px: 2,
        pt: 1.25,
        pb: 1.5,
        borderBottom: `1px solid ${tokens.border}`,
        display: "flex",
        flexDirection: "column",
        gap: 1,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, minHeight: 28 }}>
        {task && <StateChip state={task.state} />}
        <Box
          sx={{
            fontFamily: monoFont,
            fontSize: 14,
            fontWeight: 600,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {taskId}
        </Box>
        <CopyButton text={taskId} title="Copy task ID" />
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Open as a page">
          <IconButton
            size="small"
            component={ProtoLink}
            to={taskDetailsPath(qname, taskId)}
            sx={{ color: tokens.textMuted }}
          >
            <OpenInFullIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
        {onClose && (
          <Tooltip title="Close (Esc)">
            <IconButton size="small" onClick={onClose} sx={{ color: tokens.textMuted }}>
              <CloseIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        )}
      </Box>
      {task && (
        <>
          <Box sx={{ fontFamily: monoFont, fontSize: 12.5, color: tokens.textMuted }}>
            {task.type}
          </Box>
          <Actions task={task} />
        </>
      )}
    </Box>
  );
}

function PageHead({
  qname,
  taskId,
  task,
}: {
  qname: string;
  taskId: string;
  task?: TaskInfo;
}) {
  const { tokens } = useProto();
  const crumbSx = {
    color: tokens.textMuted,
    textDecoration: "none",
    "&:hover": { color: tokens.text },
  };
  const sep = <ChevronRightIcon sx={{ fontSize: 16, color: tokens.textFaint }} />;
  return (
    <Box
      sx={{
        flexShrink: 0,
        px: 3,
        pt: 1.75,
        bgcolor: tokens.surface,
        borderBottom: `1px solid ${tokens.border}`,
      }}
    >
      <Box
        component="nav"
        sx={{ display: "flex", alignItems: "center", gap: 0.5, fontSize: 12.5 }}
      >
        <Box component={ProtoLink} to={`${paths.HOME}?q=${qname}`} sx={crumbSx}>
          Queues
        </Box>
        {sep}
        <Box
          component={ProtoLink}
          to={queueDetailsPath(qname)}
          sx={{ ...crumbSx, fontFamily: monoFont, fontSize: 12 }}
        >
          {qname}
        </Box>
        {task && (
          <>
            {sep}
            <Box
              component={ProtoLink}
              to={`${queueDetailsPath(qname, task.state)}&task=${encodeURIComponent(taskId)}`}
              sx={crumbSx}
            >
              {stateLabel[task.state as TaskState] ?? task.state}
            </Box>
          </>
        )}
        {sep}
        <Box component="span" sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.text }}>
          {taskId}
        </Box>
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mt: 1.25, mb: 1.5 }}>
        <Box component="h1" sx={{ m: 0, fontFamily: monoFont, fontSize: 20, fontWeight: 600 }}>
          {taskId}
        </Box>
        <CopyButton text={taskId} title="Copy task ID" />
        {task && <StateChip state={task.state} />}
        {task && (
          <Box sx={{ fontFamily: monoFont, fontSize: 13, color: tokens.textMuted }}>
            {task.type}
          </Box>
        )}
        <Box sx={{ flex: 1 }} />
        {task && <Actions task={task} />}
      </Box>
    </Box>
  );
}

/* ------------------------------------------------------------ the bodies */

function overviewRows(task: TaskInfo): KV[] {
  const rows: KV[] = [
    { k: "ID", v: task.id, mono: true },
    { k: "Type", v: task.type, mono: true },
    {
      k: "Queue",
      v: <ProtoLink to={queueDetailsPath(task.queue)}>{task.queue}</ProtoLink>,
      mono: true,
    },
    { k: "State", v: <StateChip state={task.state} /> },
  ];
  if (task.group) rows.push({ k: "Group", v: task.group, mono: true });
  rows.push({ k: "Retried", v: `${task.retried} / ${task.max_retry}`, mono: true });
  if (task.state === "active") {
    if (hasTime(task.start_time))
      rows.push({ k: "Started", v: when(timeAgo(task.start_time), task.start_time), mono: true });
    if (task.is_orphaned) rows.push({ k: "Orphaned", v: "yes: its worker is gone" });
  }
  if (hasTime(task.next_process_at) && task.state !== "active" && task.state !== "completed")
    rows.push({
      k: task.state === "retry" ? "Next retry" : "Process at",
      v: when(durationBefore(task.next_process_at), task.next_process_at),
      mono: true,
    });
  if (hasTime(task.last_failed_at))
    rows.push({ k: "Last failed", v: when(timeAgo(task.last_failed_at), task.last_failed_at), mono: true });
  rows.push({
    k: "Timeout",
    v: task.timeout_seconds
      ? stringifyDuration(durationFromSeconds(task.timeout_seconds))
      : "–",
    mono: true,
  });
  rows.push({
    k: "Deadline",
    v: hasTime(task.deadline) ? when(durationBefore(task.deadline), task.deadline) : "–",
    mono: true,
  });
  if (task.state === "completed") {
    rows.push({ k: "Completed", v: when(timeAgo(task.completed_at), task.completed_at), mono: true });
    rows.push({
      k: "Retention",
      v:
        task.ttl_seconds > 0
          ? `${stringifyDuration(durationFromSeconds(task.ttl_seconds))} left`
          : "expired",
      mono: true,
    });
  }
  return rows;
}

function when(rel: string, ts: string): ReactNode {
  return (
    <>
      {rel}
      <Box component="span" sx={{ opacity: 0.6, ml: 1 }}>
        {absTime(ts)}
      </Box>
    </>
  );
}

function Payload({ text, maxHeight }: { text: string; maxHeight?: number | string }) {
  const { tokens } = useProto();
  if (text === BINARY)
    return (
      <Box
        sx={{
          p: 1.5,
          fontSize: 12.5,
          color: tokens.textMuted,
          border: `1px dashed ${tokens.borderStrong}`,
          borderRadius: "6px",
        }}
      >
        Binary payload: not printable as text.
      </Box>
    );
  if (!text) return <Hint sx={{ p: 0 }}>Empty.</Hint>;
  return <CodeBlock text={text} maxHeight={maxHeight} />;
}

function errorCaption(task: TaskInfo): string {
  const parts: string[] = [];
  if (hasTime(task.last_failed_at)) parts.push(`failed ${timeAgo(task.last_failed_at)}`);
  if (task.state === "retry") {
    parts.push(`attempt ${task.retried} of ${task.max_retry}`);
    if (hasTime(task.next_process_at)) parts.push(`next ${durationBefore(task.next_process_at)}`);
  }
  if (task.state === "archived") parts.push(`gave up after ${task.retried} retries`);
  return parts.join(" · ");
}

function StackedBody({ task }: { task: TaskInfo }) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.25 }}>
      {task.error_message && (
        <Section title="Last error" aside={errorCaption(task)}>
          <CodeBlock text={task.error_message} tone="error" maxHeight={180} />
        </Section>
      )}
      {task.state === "completed" && (
        <Section title="Result">
          <Payload text={task.result} maxHeight={220} />
        </Section>
      )}
      <Section title="Payload">
        <Payload text={task.payload} maxHeight={320} />
      </Section>
      <Section title="Details">
        <KVGrid rows={overviewRows(task)} />
      </Section>
    </Box>
  );
}

function TabbedBody({ task }: { task: TaskInfo }) {
  const { tokens } = useProto();
  const [params, setParams] = useSearchParams();
  const available: { id: InspectorTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "payload", label: "Payload" },
    ...(task.state === "completed" ? [{ id: "result" as const, label: "Result" }] : []),
    ...(task.error_message ? [{ id: "error" as const, label: "Error" }] : []),
  ];
  const requested = params.get("tab") as InspectorTab | null;
  const tab = available.some((t) => t.id === requested) ? requested! : "overview";
  const setTab = (t: InspectorTab) => {
    const next = new URLSearchParams(params);
    if (t === "overview") next.delete("tab");
    else next.set("tab", t);
    setParams(next, { replace: true });
  };

  return (
    <>
      <Box
        sx={{
          flexShrink: 0,
          px: 3,
          bgcolor: tokens.surface,
          borderBottom: `1px solid ${tokens.border}`,
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          sx={{
            minHeight: 36,
            "& .MuiTab-root": {
              minHeight: 36,
              minWidth: 0,
              px: 1.25,
              mr: 1,
              fontSize: 13,
              color: tokens.textMuted,
            },
            "& .Mui-selected": { color: `${tokens.text} !important` },
            "& .MuiTabs-indicator": { height: 2 },
          }}
        >
          {available.map((t) => (
            <Tab
              key={t.id}
              value={t.id}
              label={
                t.id === "error" ? (
                  <Box component="span" sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                    Error
                    <Box
                      component="span"
                      sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: "error.main" }}
                    />
                  </Box>
                ) : (
                  t.label
                )
              }
            />
          ))}
        </Tabs>
      </Box>
      <PaneBody sx={{ px: 3, py: 2.5, bgcolor: tokens.canvas }}>
        <Box sx={{ maxWidth: 1280 }}>
          {tab === "overview" && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "minmax(380px, 460px) minmax(0, 1fr)",
                gap: 3,
                alignItems: "start",
              }}
            >
              <Section title="Details">
                <Box sx={{ bgcolor: tokens.surface, borderRadius: "6px" }}>
                  <KVGrid rows={overviewRows(task)} />
                </Box>
              </Section>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5, minWidth: 0 }}>
                {task.error_message && (
                  <Section
                    title="Last error"
                    aside={<PeekLink onClick={() => setTab("error")}>{errorCaption(task)}</PeekLink>}
                  >
                    <CodeBlock text={task.error_message} tone="error" maxHeight={200} />
                  </Section>
                )}
                {task.state === "completed" && (
                  <Section
                    title="Result"
                    aside={<PeekLink onClick={() => setTab("result")}>full result</PeekLink>}
                  >
                    <Payload text={task.result} maxHeight={240} />
                  </Section>
                )}
                <Section
                  title="Payload"
                  aside={<PeekLink onClick={() => setTab("payload")}>full payload</PeekLink>}
                >
                  <Payload text={task.payload} maxHeight={240} />
                </Section>
              </Box>
            </Box>
          )}
          {tab === "payload" && <Payload text={task.payload} />}
          {tab === "result" && <Payload text={task.result} />}
          {tab === "error" && (
            <Section title="Last error" aside={errorCaption(task)}>
              <CodeBlock text={task.error_message} tone="error" />
            </Section>
          )}
        </Box>
      </PaneBody>
    </>
  );
}

function PeekLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  const { tokens } = useProto();
  return (
    <Box
      component="button"
      onClick={onClick}
      sx={{
        all: "unset",
        cursor: "pointer",
        fontSize: 12,
        color: tokens.textMuted,
        "&:hover": { color: tokens.accent },
      }}
    >
      {children} →
    </Box>
  );
}

function NotFound({ qname, taskId }: { qname: string; taskId: string }) {
  const { tokens } = useProto();
  return (
    <Box sx={{ p: 3, maxWidth: 520 }}>
      <Box sx={{ fontSize: 15, fontWeight: 600, mb: 0.75 }}>Task not found</Box>
      <Box sx={{ fontSize: 13, color: tokens.textMuted, lineHeight: 1.6 }}>
        <Box component="span" sx={{ fontFamily: monoFont, color: tokens.text }}>
          {taskId}
        </Box>{" "}
        no longer exists in{" "}
        <Box component="span" sx={{ fontFamily: monoFont, color: tokens.text }}>
          {qname}
        </Box>
        . It may have been processed, expired or deleted.
      </Box>
      <Box sx={{ mt: 2, fontSize: 13 }}>
        <ProtoLink to={queueDetailsPath(qname)}>Back to {qname}</ProtoLink>
      </Box>
    </Box>
  );
}

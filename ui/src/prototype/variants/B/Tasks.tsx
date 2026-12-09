// PROTOTYPE (#29), throwaway: variant B's queue page. Three panes: a rail of
// states (and aggregation groups), the selected state's tasks as compact
// two-line rows, and an inspector of the selected row (?task=), so you
// triage without leaving the list.
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import { TaskInfo } from "../../../api";
import { QueueDetailsRouteParams } from "../../../paths";
import { TaskState } from "../../../types/taskState";
import {
  durationBefore,
  durationFromSeconds,
  monoFont,
  paths,
  ProtoLink,
  queueDetailsPath,
  StateDot,
  stateLabel,
  stringifyDuration,
  taskStates,
  timeAgo,
  useGroups,
  useProto,
  useQueueInfo,
  useStubAction,
  useSettings,
  useTasksPage,
  useUpdateSettings,
} from "../../shared";
import TaskInspector, { firstLine, hasTime } from "./Inspector";
import { deleteQueueAsk, useGuarded } from "./Feedback";
import {
  ActionButton,
  actionLabel,
  Hint,
  Kbd,
  num,
  Pane,
  PaneBody,
  PaneHeader,
  PausedMark,
  stateActions,
  useParamSetter,
} from "./ui";

export default function Tasks() {
  const { qname } = useParams() as QueueDetailsRouteParams;
  const [params, setParam] = useParamSetter();
  const status = params.get("status");
  const state: TaskState = taskStates.includes(status as TaskState)
    ? (status as TaskState)
    : "active";
  const { data: groupsData } = useGroups(qname);
  const groups = groupsData?.groups ?? [];
  const group =
    state === "aggregating" ? (params.get("group") ?? groups[0]?.group ?? "") : "";
  const taskId = params.get("task");

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: "flex" }}>
      <Pane sx={{ width: 232, flexShrink: 0 }}>
        <Rail qname={qname} state={state} group={group} />
      </Pane>
      <Pane sx={{ flex: 1 }}>
        <TaskList
          key={`${qname}:${state}:${group}`}
          qname={qname}
          state={state}
          group={group}
          groupsLoaded={!!groupsData}
          selectedId={taskId}
          onSelect={(id) => setParam({ task: id })}
        />
      </Pane>
      <Pane sx={{ width: "44%", flexShrink: 0 }}>
        {taskId ? (
          <TaskInspector
            key={taskId}
            qname={qname}
            taskId={taskId}
            layout="pane"
            onClose={() => setParam({ task: null })}
          />
        ) : (
          <InspectorEmpty />
        )}
      </Pane>
    </Box>
  );
}

function InspectorEmpty() {
  const { tokens } = useProto();
  return (
    <Box
      sx={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 1,
        color: tokens.textMuted,
        fontSize: 13,
        bgcolor: tokens.canvas,
      }}
    >
      <Box sx={{ fontWeight: 500, color: tokens.text }}>No task selected</Box>
      <Box>Pick a row to inspect its payload, error and details here.</Box>
      <Box sx={{ display: "flex", gap: 0.5, alignItems: "center", mt: 1, fontSize: 12 }}>
        <Kbd>j</Kbd>
        <Kbd>k</Kbd> move · <Kbd>x</Kbd> select · <Kbd>Esc</Kbd> close ·{" "}
        <Kbd>/</Kbd> jump to an ID
      </Box>
    </Box>
  );
}

/* ------------------------------------------------------------------ rail */

function Rail({ qname, state, group }: { qname: string; state: TaskState; group: string }) {
  const { tokens } = useProto();
  const { data: queue, isPending } = useQueueInfo(qname);
  const { data: groupsData } = useGroups(qname);
  const stub = useStubAction();
  const guarded = useGuarded();
  return (
    <>
      <Box sx={{ px: 1.5, pt: 1.25, pb: 1.5, borderBottom: `1px solid ${tokens.border}` }}>
        <Box
          component={ProtoLink}
          to={`${paths.HOME}?q=${encodeURIComponent(qname)}`}
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 0.5,
            fontSize: 12,
            color: tokens.textMuted,
            textDecoration: "none",
            "&:hover": { color: tokens.text },
          }}
        >
          <ArrowBackIcon sx={{ fontSize: 14 }} /> Queues
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mt: 0.75 }}>
          <Box
            sx={{
              fontFamily: monoFont,
              fontSize: 15,
              fontWeight: 600,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {qname}
          </Box>
          {queue?.paused && <PausedMark />}
        </Box>
        {queue && (
          <Box sx={{ fontSize: 12, color: tokens.textMuted, mt: 0.25 }}>
            <Box component="span" sx={{ fontFamily: monoFont }}>
              {num(queue.size)}
            </Box>{" "}
            tasks · latency{" "}
            <Box component="span" sx={{ fontFamily: monoFont }}>
              {queue.display_latency}
            </Box>
          </Box>
        )}
        {!isPending && !queue && (
          <Box sx={{ fontSize: 12, color: tokens.textMuted, mt: 0.5 }}>
            This queue doesn't exist (any more).
          </Box>
        )}
      </Box>
      <PaneBody sx={{ py: 0.75 }}>
        {taskStates.map((s) => (
          <Box key={s}>
            <RailItem
              to={queueDetailsPath(qname, s)}
              selected={s === state && !(s === "aggregating" && group)}
              softSelected={s === state}
              count={queue?.[s]}
            >
              <StateDot state={s} size={7} />
              {stateLabel[s]}
            </RailItem>
            {s === "aggregating" &&
              (groupsData?.groups ?? []).map((g) => (
                <RailItem
                  key={g.group}
                  to={`${queueDetailsPath(qname, "aggregating")}&group=${encodeURIComponent(g.group)}`}
                  selected={state === "aggregating" && group === g.group}
                  count={g.size}
                  nested
                >
                  <Box
                    component="span"
                    title={g.group}
                    sx={{
                      fontFamily: monoFont,
                      fontSize: 11.5,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {g.group}
                  </Box>
                </RailItem>
              ))}
          </Box>
        ))}
      </PaneBody>
      {queue && (
        <Box
          sx={{
            p: 1.25,
            borderTop: `1px solid ${tokens.border}`,
            display: "flex",
            gap: 0.75,
          }}
        >
          {queue.paused ? (
            <ActionButton
              label="Resume"
              icon={<PlayArrowIcon />}
              onClick={stub(`Resume queue ${qname}`)}
            />
          ) : (
            <ActionButton
              label="Pause"
              icon={<PauseIcon />}
              onClick={stub(`Pause queue ${qname}`)}
            />
          )}
          <ActionButton
            kind="delete"
            label="Delete"
            icon={<DeleteOutlineIcon />}
            onClick={guarded(`Delete queue ${qname}`, deleteQueueAsk(qname, queue.size))}
          />
        </Box>
      )}
    </>
  );
}

function RailItem({
  to,
  selected,
  softSelected,
  count,
  nested,
  children,
}: {
  to: string;
  selected: boolean;
  softSelected?: boolean;
  count?: number;
  nested?: boolean;
  children: React.ReactNode;
}) {
  const { tokens } = useProto();
  return (
    <Box
      component={ProtoLink}
      to={to}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        height: nested ? 26 : 30,
        pl: nested ? 3.75 : 1.5,
        pr: 1.5,
        fontSize: 13,
        textDecoration: "none",
        color: selected || softSelected ? tokens.text : tokens.textMuted,
        fontWeight: selected ? 600 : 400,
        borderLeft: `2px solid ${selected ? tokens.accent : "transparent"}`,
        bgcolor: selected ? tokens.sunken : "transparent",
        "&:hover": { bgcolor: tokens.sunken, color: tokens.text },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flex: 1, minWidth: 0 }}>
        {children}
      </Box>
      <Box
        component="span"
        sx={{
          fontFamily: monoFont,
          fontSize: 12,
          fontWeight: 400,
          color: count ? (selected ? tokens.text : tokens.textMuted) : tokens.textFaint,
        }}
      >
        {count === undefined ? "" : num(count)}
      </Box>
    </Box>
  );
}

/* ------------------------------------------------------------- the list */

const pageSizes = [10, 20, 30, 60, 100];

function TaskList({
  qname,
  state,
  group,
  groupsLoaded,
  selectedId,
  onSelect,
}: {
  qname: string;
  state: TaskState;
  group: string;
  groupsLoaded: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const { tokens } = useProto();
  const guarded = useGuarded();
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const { data: queue } = useQueueInfo(qname);
  const { data: groupsData } = useGroups(qname);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(settings.taskRowsPerPage);
  const [checked, setChecked] = useState<string[]>([]);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const waitingForGroup = state === "aggregating" && !group;
  const { data, isPending } = useTasksPage(qname, state, { size, page }, group);
  const tasks = useMemo(() => (waitingForGroup ? [] : (data?.tasks ?? [])), [data, waitingForGroup]);
  const total =
    state === "aggregating"
      ? (groupsData?.groups.find((g) => g.group === group)?.size ?? 0)
      : (queue?.[state] ?? data?.stats?.[state] ?? 0);
  const kinds = stateActions[state];
  const scope = state === "aggregating" ? `${state} tasks in ${group}` : `${state} tasks`;

  // Keyboard triage: j/k (or ↑/↓) move the inspected row, x ticks it, Esc
  // closes the inspector.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      const i = tasks.findIndex((t) => t.id === selectedId);
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        const t = tasks[Math.min(i + 1, tasks.length - 1)];
        if (t) onSelect(t.id);
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        const t = tasks[Math.max(i - 1, 0)];
        if (t) onSelect(t.id);
      } else if (e.key === "x" && selectedId) {
        setChecked((c) =>
          c.includes(selectedId) ? c.filter((x) => x !== selectedId) : [...c, selectedId]
        );
      } else if (e.key === "Escape" && selectedId) {
        onSelect(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tasks, selectedId, onSelect]);

  const pageIds = tasks.map((t) => t.id);
  const allChecked = pageIds.length > 0 && pageIds.every((id) => checked.includes(id));
  const someChecked = checked.length > 0;
  const lastPage = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(page * size, total);

  return (
    <>
      <PaneHeader
        sx={{
          pl: 0.5,
          bgcolor: someChecked ? tokens.sunken : undefined,
        }}
      >
        <Checkbox
          size="small"
          checked={allChecked}
          indeterminate={someChecked && !allChecked}
          disabled={pageIds.length === 0}
          onChange={() => setChecked(allChecked ? [] : pageIds)}
          sx={{ p: 0.75 }}
        />
        {someChecked ? (
          <>
            <Box sx={{ fontSize: 13, fontWeight: 600, mr: 0.5 }}>
              <Box component="span" sx={{ fontFamily: monoFont, color: tokens.accent }}>
                {checked.length}
              </Box>{" "}
              selected
            </Box>
            {kinds.map((k) => (
              <ActionButton
                key={k}
                kind={k}
                onClick={guarded(
                  `${actionLabel[k]} ${checked.length} ${state} tasks`,
                  k === "delete"
                    ? {
                        title: `Delete ${checked.length} ${state} task${checked.length === 1 ? "" : "s"}?`,
                        body: "The selected tasks are removed from the queue for good.",
                        confirmLabel: "Delete",
                      }
                    : undefined
                )}
              />
            ))}
            <Box sx={{ flex: 1 }} />
            <ButtonBase
              onClick={() => setChecked([])}
              sx={{ fontSize: 12, color: tokens.textMuted, px: 1, "&:hover": { color: tokens.text } }}
            >
              Clear
            </ButtonBase>
          </>
        ) : (
          <>
            <StateDot state={state} size={8} />
            <Box sx={{ fontSize: 13, fontWeight: 600 }}>{stateLabel[state]}</Box>
            {state === "aggregating" && group && (
              <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>
                {group}
              </Box>
            )}
            <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>
              {num(total)}
            </Box>
            <Box sx={{ flex: 1 }} />
            <IconButton
              size="small"
              disabled={total === 0}
              onClick={(e) => setMenu(e.currentTarget)}
              sx={{ color: tokens.textMuted }}
              aria-label="Actions on every task"
            >
              <MoreHorizIcon sx={{ fontSize: 18 }} />
            </IconButton>
            <Menu
              anchorEl={menu}
              open={!!menu}
              onClose={() => setMenu(null)}
              slotProps={{ paper: { sx: { minWidth: 200 } } }}
            >
              {kinds.map((k) => (
                <MenuItem
                  key={k}
                  dense
                  onClick={() => {
                    setMenu(null);
                    guarded(
                      `${actionLabel[k]} all ${scope}`,
                      k === "delete"
                        ? {
                            title: `Delete all ${num(total)} ${scope}?`,
                            body: `Every ${state} task${state === "aggregating" ? " in this group" : ""} in ${qname} is removed, not only this page. This can't be undone.`,
                            confirmLabel: `Delete ${num(total)}`,
                          }
                        : undefined
                    )();
                  }}
                  sx={{ fontSize: 13, color: k === "delete" ? "error.main" : undefined }}
                >
                  {actionLabel[k]} all {num(total)}
                </MenuItem>
              ))}
            </Menu>
          </>
        )}
      </PaneHeader>

      {queue?.paused && (state === "pending" || state === "active") && (
        <Box
          sx={{
            px: 1.5,
            py: 0.75,
            fontSize: 12,
            color: tokens.text,
            bgcolor: tokens.sunken,
            borderBottom: `1px solid ${tokens.border}`,
            display: "flex",
            alignItems: "center",
            gap: 1,
          }}
        >
          <PausedMark /> Pending tasks wait here until the queue is resumed.
        </Box>
      )}

      <PaneBody>
        {(isPending && !waitingForGroup) || (waitingForGroup && !groupsLoaded) ? null : tasks.length === 0 ? (
          <Hint>
            {state === "aggregating" && !group
              ? "No aggregation groups in this queue."
              : `No ${stateLabel[state].toLowerCase()} tasks${state === "aggregating" ? " in this group" : ""}.`}
          </Hint>
        ) : (
          tasks.map((t) => (
            <TaskRow
              key={t.id}
              task={t}
              state={state}
              selected={t.id === selectedId}
              checked={checked.includes(t.id)}
              onCheck={() =>
                setChecked((c) => (c.includes(t.id) ? c.filter((x) => x !== t.id) : [...c, t.id]))
              }
              onClick={() => onSelect(t.id)}
            />
          ))
        )}
      </PaneBody>

      <Box
        sx={{
          flexShrink: 0,
          height: 36,
          px: 1,
          display: "flex",
          alignItems: "center",
          gap: 0.5,
          borderTop: `1px solid ${tokens.border}`,
          fontSize: 12,
          color: tokens.textMuted,
        }}
      >
        <IconButton size="small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          <ChevronLeftIcon sx={{ fontSize: 18 }} />
        </IconButton>
        <IconButton size="small" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
          <ChevronRightIcon sx={{ fontSize: 18 }} />
        </IconButton>
        <Box sx={{ fontFamily: monoFont, mx: 0.5 }}>
          {from}–{to} of {num(total)}
        </Box>
        <Box sx={{ mx: 0.5 }}>·</Box>
        <Select
          variant="standard"
          disableUnderline
          value={size}
          onChange={(e) => {
            setSize(Number(e.target.value));
            updateSettings({ taskRowsPerPage: Number(e.target.value) });
            setPage(1);
          }}
          sx={{ fontSize: 12, fontFamily: monoFont, color: tokens.textMuted }}
        >
          {pageSizes.map((n) => (
            <MenuItem key={n} value={n} sx={{ fontSize: 12, fontFamily: monoFont }}>
              {n}
            </MenuItem>
          ))}
        </Select>
        <Box>per page</Box>
      </Box>
    </>
  );
}

/* --------------------------------------------------------------- a row */

interface Seg {
  text: string;
  tone?: "error" | "faint" | "mono";
}

function compact(s: string): string {
  return s.replace(/\s+/g, " ");
}

// summary is the row's second line: what matters for that state.
function summary(t: TaskInfo, state: TaskState): Seg[] {
  const payload: Seg = { text: compact(t.payload), tone: "faint" };
  switch (state) {
    case "active":
      if (t.is_orphaned) return [{ text: "orphaned: its worker is gone", tone: "error" }, payload];
      return [
        { text: hasTime(t.start_time) ? `started ${timeAgo(t.start_time)}` : "starting" },
        ...(hasTime(t.deadline) ? [{ text: `deadline ${durationBefore(t.deadline)}` }] : []),
        payload,
      ];
    case "pending":
      return [
        ...(t.retried ? [{ text: `retried ${t.retried}/${t.max_retry}` }] : []),
        payload,
      ];
    case "aggregating":
      return [{ text: t.group, tone: "mono" }, payload];
    case "scheduled":
      return [{ text: `runs ${durationBefore(t.next_process_at)}` }, payload];
    case "retry":
      return [
        { text: `retry ${t.retried}/${t.max_retry}` },
        { text: `next ${durationBefore(t.next_process_at)}` },
        { text: firstLine(t.error_message), tone: "error" },
      ];
    case "archived":
      return [
        { text: `failed ${timeAgo(t.last_failed_at)}` },
        { text: firstLine(t.error_message), tone: "error" },
      ];
    case "completed":
      return [
        { text: `completed ${timeAgo(t.completed_at)}` },
        {
          text:
            t.ttl_seconds > 0
              ? `kept ${stringifyDuration(durationFromSeconds(t.ttl_seconds))}`
              : "expired",
        },
        { text: compact(t.result), tone: "faint" },
      ];
  }
}

function TaskRow({
  task,
  state,
  selected,
  checked,
  onCheck,
  onClick,
}: {
  task: TaskInfo;
  state: TaskState;
  selected: boolean;
  checked: boolean;
  onCheck: () => void;
  onClick: () => void;
}) {
  const { tokens } = useProto();
  const segs = summary(task, state).filter((s) => s.text);
  return (
    <Box
      onClick={onClick}
      sx={{
        display: "flex",
        alignItems: "flex-start",
        gap: 0.25,
        pl: "2px",
        pr: 1.5,
        py: 0.75,
        cursor: "pointer",
        borderBottom: `1px solid ${tokens.border}`,
        borderLeft: `2px solid ${selected ? tokens.accent : "transparent"}`,
        bgcolor: selected ? tokens.sunken : checked ? tokens.sunken : "transparent",
        "&:hover": { bgcolor: tokens.sunken },
      }}
    >
      <Checkbox
        size="small"
        checked={checked}
        onClick={(e) => e.stopPropagation()}
        onChange={onCheck}
        sx={{ p: 0.5, mt: "-2px" }}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 1.25, minWidth: 0 }}>
          <Box
            sx={{
              fontFamily: monoFont,
              fontSize: 12.5,
              fontWeight: 600,
              color: tokens.text,
              whiteSpace: "nowrap",
            }}
          >
            {task.id}
          </Box>
          <Box
            sx={{
              fontFamily: monoFont,
              fontSize: 12,
              color: tokens.textMuted,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {task.type}
          </Box>
        </Box>
        <Box
          sx={{
            mt: 0.25,
            fontSize: 12,
            color: tokens.textMuted,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {segs.map((s, i) => (
            <Box
              component="span"
              key={i}
              sx={{
                fontFamily: s.tone ? monoFont : undefined,
                fontSize: s.tone ? 11.5 : 12,
                color:
                  s.tone === "error"
                    ? tokens.text
                    : s.tone === "faint"
                      ? tokens.textFaint
                      : undefined,
              }}
            >
              {i > 0 && (
                <Box component="span" sx={{ color: tokens.textFaint, fontFamily: "inherit", mx: 0.75 }}>
                  ·
                </Box>
              )}
              {s.text}
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}

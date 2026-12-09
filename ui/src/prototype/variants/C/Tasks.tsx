// PROTOTYPE (#29), throwaway: variant C's queue page. The queue's shape is the
// state selector (the Dashboard's bar, large), and the list below is grouped
// by task type, so "what kind of work is stuck here" reads before the rows.
import { Fragment, KeyboardEvent, MouseEvent, ReactNode, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import Button from "@mui/material/Button";
import { keyframes } from "@mui/material/styles";
import SearchIcon from "@mui/icons-material/Search";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import PauseIcon from "@mui/icons-material/Pause";
import CloseIcon from "@mui/icons-material/Close";
import { Queue, TaskInfo } from "../../../api";
import { QueueDetailsRouteParams } from "../../../paths";
import { TaskState } from "../../../types/taskState";
import {
  durationBefore,
  durationFromSeconds,
  monoFont,
  ProtoLink,
  stateLabel,
  stateTone,
  stringifyDuration,
  taskDetailsPath,
  taskStates,
  timeAgo,
  useGroups,
  useProto,
  useQueueInfo,
  useStubAction,
  useTasksPage,
  uuidPrefix,
  useSettings,
  useUpdateSettings,
} from "../../shared";
import { StateSelector } from "./StateBar";
import { Column, fmtBytes, fmtNum, hasTime, Pill, useDestructive } from "./ui";

type ActionKind = "run" | "archive" | "delete" | "cancel";

const actionsOf: Record<TaskState, ActionKind[]> = {
  active: ["cancel"],
  pending: ["archive", "delete"],
  aggregating: ["run", "archive", "delete"],
  scheduled: ["run", "archive", "delete"],
  retry: ["run", "archive", "delete"],
  archived: ["run", "delete"],
  completed: ["delete"],
};

const actionMeta: Record<ActionKind, { label: string; icon: ReactNode }> = {
  run: { label: "Run", icon: <PlayArrowIcon sx={{ fontSize: 16 }} /> },
  archive: { label: "Archive", icon: <ArchiveOutlinedIcon sx={{ fontSize: 16 }} /> },
  delete: { label: "Delete", icon: <DeleteOutlineIcon sx={{ fontSize: 16 }} /> },
  cancel: { label: "Cancel", icon: <CancelOutlinedIcon sx={{ fontSize: 16 }} /> },
};

const emptyText: Record<TaskState, string> = {
  active: "No task is running right now.",
  pending: "Nothing is waiting for a worker.",
  aggregating: "No task is waiting to be aggregated.",
  scheduled: "Nothing is scheduled for later.",
  retry: "No task is waiting to retry.",
  archived: "No task has been archived.",
  completed: "No completed task is retained.",
};

function isTaskState(s: string | null): s is TaskState {
  return !!s && (taskStates as string[]).includes(s);
}

export default function Tasks() {
  const { qname } = useParams() as QueueDetailsRouteParams;
  const [params] = useSearchParams();
  const status = params.get("status");
  const state: TaskState = isTaskState(status) ? status : "active";
  const info = useQueueInfo(qname);

  if (info.isPending) {
    return (
      <Column>
        <Skeleton width={200} sx={{ fontSize: 26 }} />
        <Skeleton width={420} />
        <Skeleton variant="rectangular" height={52} sx={{ mt: 3, borderRadius: "6px" }} />
      </Column>
    );
  }
  if (!info.data) {
    return (
      <Column>
        <Box sx={{ py: 6, textAlign: "center", color: "text.secondary" }}>
          There is no queue named{" "}
          <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>
            {qname}
          </Box>
          .
        </Box>
      </Column>
    );
  }
  const queue = info.data;
  return (
    <Column>
      <QueueHeader queue={queue} />
      <Box sx={{ mt: 3 }}>
        <StateSelector queue={queue} selected={state} />
      </Box>
      {state === "aggregating" ? (
        <AggregatingList key={qname} queue={queue} />
      ) : (
        <TaskList key={`${qname}/${state}`} queue={queue} state={state} />
      )}
    </Column>
  );
}

function QueueHeader({ queue: q }: { queue: Queue }) {
  const stub = useStubAction();
  const navigate = useNavigate();
  const { link, tokens } = useProto();
  const [id, setId] = useState("");
  const go = (e: KeyboardEvent) => {
    if (e.key === "Enter" && id.trim()) navigate(link(taskDetailsPath(q.queue, id.trim())));
  };
  const stat = (v: ReactNode, label: string, color?: string) => (
    <Box component="span" sx={{ whiteSpace: "nowrap" }}>
      <Box component="span" sx={{ fontFamily: monoFont, color: color ?? "text.primary" }}>
        {v}
      </Box>{" "}
      {label}
    </Box>
  );
  const dot = (
    <Box component="span" sx={{ color: "text.disabled", px: 1 }}>
      ·
    </Box>
  );
  return (
    <Box sx={{ display: "flex", alignItems: "flex-start", gap: 3 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
          <Box
            component="h1"
            sx={{ m: 0, fontFamily: monoFont, fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em" }}
          >
            {q.queue}
          </Box>
          {q.paused && (
            <Pill sx={{ color: "text.primary", borderColor: "text.secondary" }}>
              <PauseIcon sx={{ fontSize: 12 }} />
              Paused
            </Pill>
          )}
        </Box>
        <Box sx={{ mt: 0.75, fontSize: 13, color: "text.secondary", display: "flex", flexWrap: "wrap" }}>
          {stat(fmtNum(q.size), "tasks")}
          {dot}
          {stat(q.display_latency, "latency")}
          {dot}
          {stat(fmtBytes(q.memory_usage_bytes), "memory")}
          {dot}
          {stat(fmtNum(q.processed), "processed today")}
          {dot}
          {stat(fmtNum(q.failed), "failed", q.failed > 0 ? "error.main" : undefined)}
        </Box>
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, pt: 0.25 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 0.75,
            height: 30,
            px: 1,
            width: 240,
            border: 1,
            borderColor: "divider",
            borderRadius: "6px",
            bgcolor: "background.paper",
            "&:focus-within": { borderColor: "primary.main" },
          }}
        >
          <SearchIcon sx={{ fontSize: 16, color: "text.secondary" }} />
          <InputBase
            value={id}
            onChange={(e) => setId(e.target.value)}
            onKeyDown={go}
            placeholder="Go to task ID"
            sx={{ flex: 1, fontFamily: monoFont, fontSize: 12.5 }}
          />
          <Box
            component="kbd"
            sx={{
              fontSize: 10.5,
              color: "text.secondary",
              border: 1,
              borderColor: "divider",
              borderRadius: "3px",
              px: 0.5,
              bgcolor: tokens.sunken,
            }}
          >
            ↵
          </Box>
        </Box>
        <Button
          variant="outlined"
          color="inherit"
          sx={{ borderColor: "divider", height: 30 }}
          onClick={stub(q.paused ? "Resume queue" : "Pause queue")}
        >
          {q.paused ? "Resume" : "Pause"}
        </Button>
      </Box>
    </Box>
  );
}

function AggregatingList({ queue }: { queue: Queue }) {
  const groups = useGroups(queue.queue);
  const { tokens } = useProto();
  const [picked, setPicked] = useState<string | null>(null);
  const list = groups.data?.groups ?? [];
  const group = picked ?? list[0]?.group ?? "";
  return (
    <>
      <Box sx={{ mt: 3, display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Box sx={{ fontSize: 12, color: "text.secondary", mr: 0.5 }}>Group</Box>
        {groups.isPending && <Skeleton width={300} height={28} />}
        {!groups.isPending && list.length === 0 && (
          <Box sx={{ fontSize: 12, color: "text.secondary" }}>No groups</Box>
        )}
        {list.map((g) => {
          const sel = g.group === group;
          return (
            <Box
              key={g.group}
              component="button"
              onClick={() => setPicked(g.group)}
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 1,
                height: 28,
                px: 1.25,
                borderRadius: 999,
                cursor: "pointer",
                fontFamily: monoFont,
                fontSize: 12,
                border: 1,
                borderColor: sel ? "primary.main" : "divider",
                bgcolor: sel ? "background.paper" : tokens.sunken,
                color: sel ? "text.primary" : "text.secondary",
                outline: sel ? `1px solid ${tokens.accent}` : "none",
                "&:hover": { borderColor: sel ? "primary.main" : tokens.borderStrong },
              }}
            >
              {g.group}
              <Box component="span" sx={{ color: sel ? "primary.main" : "text.disabled", fontWeight: 600 }}>
                {g.size}
              </Box>
            </Box>
          );
        })}
      </Box>
      {group && <TaskList key={group} queue={queue} state="aggregating" group={group} />}
      {!groups.isPending && list.length === 0 && <Empty state="aggregating" />}
    </>
  );
}

const PAGE_SIZES = [10, 20, 50, 100];

function TaskList({
  queue,
  state,
  group = "",
}: {
  queue: Queue;
  state: TaskState;
  group?: string;
}) {
  const { taskRowsPerPage } = useSettings();
  const updateSettings = useUpdateSettings();
  const size = taskRowsPerPage;
  const setSize = (n: number) => updateSettings({ taskRowsPerPage: n });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [allAnchor, setAllAnchor] = useState<HTMLElement | null>(null);
  const stub = useStubAction();
  const destroy = useDestructive();
  const { mode, tokens } = useProto();
  const tasksQuery = useTasksPage(queue.queue, state, { size, page }, group);
  const tasks = tasksQuery.data?.tasks;
  const total =
    state === "aggregating"
      ? (tasksQuery.data as { groups?: { group: string; size: number }[] } | undefined)?.groups?.find(
          (g) => g.group === group
        )?.size ?? tasks?.length ?? 0
      : queue[state];
  const pages = Math.max(1, Math.ceil(total / size));

  const byType = new Map<string, TaskInfo[]>();
  for (const t of tasks ?? []) {
    const list = byType.get(t.type) ?? [];
    list.push(t);
    byType.set(t.type, list);
  }
  const types = Array.from(byType.keys()).sort();

  const cols = columnsOf(state);
  const kinds = actionsOf[state];
  const colCount = 3 + cols.length + 1; // checkbox, id, payload, ...cols, actions

  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    setSelected(next);
  };
  const changePage = (p: number) => {
    setPage(p);
    setSelected(new Set());
  };

  const tone = stateTone(state, mode);

  return (
    <Box sx={{ mt: 3 }}>
      {/* the table's own toolbar */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
        <Box sx={{ fontSize: 13, color: "text.secondary" }}>
          <Box component="span" sx={{ color: "text.primary", fontWeight: 600 }}>
            {stateLabel[state]}
          </Box>
          {group && (
            <>
              {" in "}
              <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>
                {group}
              </Box>
            </>
          )}
          {tasks && types.length > 0 && (
            <>
              {" · "}
              <Box component="span" sx={{ fontFamily: monoFont }}>
                {types.length}
              </Box>{" "}
              {types.length === 1 ? "type" : "types"} on this page
            </>
          )}
        </Box>
        <Box sx={{ flex: 1 }} />
        {tasks && types.length > 1 && (
          <Button
            color="inherit"
            sx={{ color: "text.secondary", fontSize: 12 }}
            onClick={() => setCollapsed(collapsed.size === types.length ? new Set() : new Set(types))}
          >
            {collapsed.size === types.length ? "Expand all" : "Collapse all"}
          </Button>
        )}
        {total > 0 && (
          <>
            <Tooltip title="Actions on every task in this list">
              <IconButton size="small" onClick={(e: MouseEvent<HTMLElement>) => setAllAnchor(e.currentTarget)}>
                <MoreHorizIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Menu
              anchorEl={allAnchor}
              open={!!allAnchor}
              onClose={() => setAllAnchor(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
            >
              {kinds.map((k) => (
                <MenuItem
                  key={k}
                  sx={{ fontSize: 13, gap: 1, color: k === "delete" ? "error.main" : undefined }}
                  onClick={() => {
                    setAllAnchor(null);
                    const label = `${actionMeta[k].label} all ${fmtNum(total)} ${stateLabel[state].toLowerCase()} tasks`;
                    if (k === "delete")
                      destroy(
                        label,
                        `Delete all ${fmtNum(total)} ${stateLabel[state].toLowerCase()} tasks?`,
                        <>
                          Every {stateLabel[state].toLowerCase()} task in{" "}
                          <Box component="span" sx={{ fontFamily: monoFont }}>{group || queue.queue}</Box> is
                          deleted, not just this page.
                        </>,
                        "Delete all"
                      )();
                    else stub(label)();
                  }}
                >
                  {actionMeta[k].icon}
                  {actionMeta[k].label} all{" "}
                  <Box component="span" sx={{ fontFamily: monoFont, color: "text.secondary" }}>
                    {fmtNum(total)}
                  </Box>
                </MenuItem>
              ))}
            </Menu>
          </>
        )}
      </Box>

      {!tasks ? (
        <Box sx={{ border: 1, borderColor: "divider", borderRadius: "6px", p: 1.5 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={28} />
          ))}
        </Box>
      ) : tasks.length === 0 ? (
        <Empty state={state} />
      ) : (
        <Box
          sx={{
            border: 1,
            borderColor: "divider",
            borderRadius: "6px",
            overflow: "hidden",
            bgcolor: "background.paper",
          }}
        >
          <Box
            component="table"
            sx={{
              width: "100%",
              borderCollapse: "collapse",
              tableLayout: "fixed",
              "& td, & th": {
                px: 1.25,
                height: 34,
                fontSize: 12.5,
                textAlign: "left",
                borderBottom: 1,
                borderColor: "divider",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              },
              "& th": {
                height: 30,
                fontSize: 11.5,
                fontWeight: 500,
                color: "text.secondary",
                bgcolor: tokens.sunken,
              },
              "& tbody tr:last-of-type td": { borderBottom: 0 },
            }}
          >
            <colgroup>
              <col style={{ width: 40 }} />
              <col style={{ width: 132 }} />
              <col />
              {cols.map((c) => (
                <col key={c.key} style={{ width: c.width }} />
              ))}
              <col style={{ width: 28 * kinds.length + 16 }} />
            </colgroup>
            <thead>
              <tr>
                <th style={{ paddingRight: 0 }}>
                  <Checkbox
                    size="small"
                    sx={{ p: 0.25 }}
                    checked={selected.size === tasks.length}
                    indeterminate={selected.size > 0 && selected.size < tasks.length}
                    onChange={(e) => toggle(tasks.map((t) => t.id), e.target.checked)}
                  />
                </th>
                <th>ID</th>
                <th>Payload</th>
                {cols.map((c) => (
                  <Box component="th" key={c.key} sx={{ textAlign: c.align === "right" ? "right !important" : "left" }}>
                    {c.label}
                  </Box>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {types.map((type) => {
                const rows = byType.get(type) ?? [];
                const isCollapsed = collapsed.has(type);
                const ids = rows.map((t) => t.id);
                const selCount = ids.filter((id) => selected.has(id)).length;
                return (
                  <Fragment key={type}>
                    <Box
                      component="tr"
                      sx={{ "& td": { bgcolor: "background.default", height: 32 } }}
                    >
                      <td style={{ paddingRight: 0 }}>
                        <Checkbox
                          size="small"
                          sx={{ p: 0.25 }}
                          checked={selCount === ids.length}
                          indeterminate={selCount > 0 && selCount < ids.length}
                          onChange={(e) => toggle(ids, e.target.checked)}
                        />
                      </td>
                      <td colSpan={colCount - 1}>
                        <Box
                          component="button"
                          onClick={() => {
                            const next = new Set(collapsed);
                            if (isCollapsed) next.delete(type);
                            else next.add(type);
                            setCollapsed(next);
                          }}
                          sx={{
                            all: "unset",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 0.75,
                            color: "text.primary",
                          }}
                        >
                          <ExpandMoreIcon
                            sx={{
                              fontSize: 16,
                              color: "text.secondary",
                              transform: isCollapsed ? "rotate(-90deg)" : "none",
                              transition: "transform 120ms",
                            }}
                          />
                          <Box component="span" sx={{ fontFamily: monoFont, fontWeight: 600, fontSize: 12.5 }}>
                            {type}
                          </Box>
                          <Box
                            component="span"
                            sx={{
                              fontFamily: monoFont,
                              fontSize: 11,
                              px: 0.75,
                              borderRadius: "3px",
                              border: `1px solid ${tone.border}`,
                              bgcolor: tone.bg,
                              color: tone.fg,
                            }}
                          >
                            {rows.length}
                          </Box>
                        </Box>
                      </td>
                    </Box>
                    {!isCollapsed &&
                      rows.map((t) => (
                        <TaskRow
                          key={t.id}
                          task={t}
                          state={state}
                          cols={cols}
                          kinds={kinds}
                          checked={selected.has(t.id)}
                          onCheck={(on) => toggle([t.id], on)}
                        />
                      ))}
                  </Fragment>
                );
              })}
            </tbody>
          </Box>
          {/* pagination */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              px: 1.5,
              height: 38,
              borderTop: 1,
              borderColor: "divider",
              fontSize: 12,
              color: "text.secondary",
            }}
          >
            <Box sx={{ fontFamily: monoFont }}>
              {fmtNum((page - 1) * size + 1)}–{fmtNum(Math.min(page * size, total))} of {fmtNum(total)}
            </Box>
            <Box sx={{ flex: 1 }} />
            Rows
            {PAGE_SIZES.map((s) => (
              <Box
                key={s}
                component="button"
                onClick={() => {
                  setSize(s);
                  changePage(1);
                }}
                sx={{
                  all: "unset",
                  cursor: "pointer",
                  fontFamily: monoFont,
                  px: 0.5,
                  color: s === size ? "text.primary" : "text.secondary",
                  fontWeight: s === size ? 600 : 400,
                  textDecoration: s === size ? "underline" : "none",
                  textUnderlineOffset: 3,
                }}
              >
                {s}
              </Box>
            ))}
            <Box sx={{ width: "1px", height: 16, bgcolor: "divider", mx: 0.5 }} />
            <IconButton size="small" disabled={page <= 1} onClick={() => changePage(page - 1)}>
              <ChevronLeftIcon fontSize="small" />
            </IconButton>
            <Box sx={{ fontFamily: monoFont }}>
              {page}/{pages}
            </Box>
            <IconButton size="small" disabled={page >= pages} onClick={() => changePage(page + 1)}>
              <ChevronRightIcon fontSize="small" />
            </IconButton>
          </Box>
        </Box>
      )}

      {selected.size > 0 && (
        <BatchBar
          count={selected.size}
          kinds={kinds}
          state={state}
          onClear={() => setSelected(new Set())}
        />
      )}
    </Box>
  );
}

function Empty({ state }: { state: TaskState }) {
  return (
    <Box
      sx={{
        mt: 1,
        py: 6,
        textAlign: "center",
        border: 1,
        borderStyle: "dashed",
        borderColor: "divider",
        borderRadius: "6px",
        color: "text.secondary",
        fontSize: 13,
      }}
    >
      {emptyText[state]}
    </Box>
  );
}

const slideUp = keyframes`
  from { transform: translateY(24px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
`;

function BatchBar({
  count,
  kinds,
  state,
  onClear,
}: {
  count: number;
  kinds: ActionKind[];
  state: TaskState;
  onClear: () => void;
}) {
  const stub = useStubAction();
  const destroy = useDestructive();
  const { tokens } = useProto();
  return (
    <Box
      sx={{
        position: "sticky",
        // clear of the prototype switcher pinned at the bottom of the window
        bottom: 68,
        mt: 2,
        zIndex: 5,
        display: "flex",
        alignItems: "center",
        gap: 1,
        px: 1.5,
        height: 44,
        borderRadius: "8px",
        border: 1,
        borderColor: tokens.borderStrong,
        bgcolor: "text.primary",
        color: "background.paper",
        animation: `${slideUp} 160ms ease-out`,
      }}
    >
      <Box sx={{ fontSize: 13, fontWeight: 500 }}>
        <Box component="span" sx={{ fontFamily: monoFont, fontWeight: 700 }}>
          {count}
        </Box>{" "}
        {stateLabel[state].toLowerCase()} {count === 1 ? "task" : "tasks"} selected
      </Box>
      <Box sx={{ flex: 1 }} />
      {kinds.map((k) => (
        <Button
          key={k}
          startIcon={actionMeta[k].icon}
          onClick={
            k === "delete"
              ? destroy(
                  `Delete ${count} selected`,
                  `Delete ${count} ${stateLabel[state].toLowerCase()} ${count === 1 ? "task" : "tasks"}?`,
                  "The selected tasks are removed for good."
                )
              : stub(`${actionMeta[k].label} ${count} selected`)
          }
          sx={{
            color: "inherit",
            border: 1,
            borderColor: "currentColor",
            opacity: 0.92,
            height: 28,
            "&:hover": { opacity: 1, bgcolor: "transparent" },
          }}
        >
          {actionMeta[k].label}
        </Button>
      ))}
      <IconButton size="small" onClick={onClear} sx={{ color: "inherit", ml: 0.5 }} aria-label="Clear selection">
        <CloseIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}

interface Col {
  key: string;
  label: string;
  width: number;
  align?: "right";
  render: (t: TaskInfo) => ReactNode;
}

const muted = (s: ReactNode) => (
  <Box component="span" sx={{ color: "text.secondary" }}>
    {s}
  </Box>
);
const mono = (s: ReactNode, color?: string) => (
  <Box component="span" sx={{ fontFamily: monoFont, fontSize: 12, color }}>
    {s}
  </Box>
);
const firstLine = (s: string) => s.split("\n")[0];

function columnsOf(state: TaskState): Col[] {
  const retried: Col = {
    key: "retried",
    label: "Retried",
    width: 76,
    align: "right",
    render: (t) => mono(`${t.retried}/${t.max_retry}`),
  };
  const lastError: Col = {
    key: "error",
    label: "Last error",
    width: 260,
    render: (t) => (
      <Box component="span" title={t.error_message} sx={{ fontFamily: monoFont, fontSize: 12, color: "error.main" }}>
        {firstLine(t.error_message) || "-"}
      </Box>
    ),
  };
  switch (state) {
    case "active":
      return [
        {
          key: "started",
          label: "Started",
          width: 110,
          render: (t) => (hasTime(t.start_time) ? mono(timeAgo(t.start_time)) : muted("-")),
        },
        {
          key: "deadline",
          label: "Deadline",
          width: 110,
          render: (t) => (hasTime(t.deadline) ? mono(durationBefore(t.deadline)) : muted("-")),
        },
        {
          key: "status",
          label: "Status",
          width: 96,
          render: (t) => (t.is_orphaned ? mono("orphaned", "warning.main") : muted("running")),
        },
      ];
    case "pending":
      return [retried];
    case "aggregating":
      return []; // the group is the selected pill above the table
    case "scheduled":
      return [
        {
          key: "in",
          label: "Process in",
          width: 120,
          render: (t) => mono(durationBefore(t.next_process_at)),
        },
      ];
    case "retry":
      return [
        { key: "in", label: "Retry in", width: 96, render: (t) => mono(durationBefore(t.next_process_at)) },
        lastError,
        retried,
      ];
    case "archived":
      return [
        { key: "failed", label: "Last failed", width: 110, render: (t) => mono(timeAgo(t.last_failed_at)) },
        lastError,
      ];
    case "completed":
      return [
        { key: "done", label: "Completed", width: 104, render: (t) => mono(timeAgo(t.completed_at)) },
        { key: "result", label: "Result", width: 200, render: (t) => mono(t.result, "text.secondary") },
        {
          key: "ttl",
          label: "TTL",
          width: 72,
          render: (t) =>
            t.ttl_seconds > 0 ? mono(stringifyDuration(durationFromSeconds(t.ttl_seconds))) : muted("expired"),
        },
      ];
  }
}

function TaskRow({
  task: t,
  state,
  cols,
  kinds,
  checked,
  onCheck,
}: {
  task: TaskInfo;
  state: TaskState;
  cols: Col[];
  kinds: ActionKind[];
  checked: boolean;
  onCheck: (on: boolean) => void;
}) {
  const stub = useStubAction();
  const destroy = useDestructive();
  const { tokens } = useProto();
  return (
    <Box
      component="tr"
      sx={{
        bgcolor: checked ? "action.selected" : undefined,
        "&:hover": { bgcolor: checked ? "action.selected" : tokens.sunken },
        "&:hover .row-actions, &:focus-within .row-actions": { opacity: 1 },
      }}
    >
      <td style={{ paddingRight: 0 }}>
        <Checkbox size="small" sx={{ p: 0.25 }} checked={checked} onChange={(e) => onCheck(e.target.checked)} />
      </td>
      <td>
        <Box
          component={ProtoLink}
          to={taskDetailsPath(t.queue, t.id)}
          title={t.id}
          sx={{
            fontFamily: monoFont,
            fontSize: 12,
            fontWeight: 500,
            color: "primary.main",
            textDecoration: "none",
            "&:hover": { textDecoration: "underline" },
          }}
        >
          {uuidPrefix(t.id)}
        </Box>
      </td>
      <td title={t.payload}>{mono(t.payload, "text.secondary")}</td>
      {cols.map((c) => (
        <Box component="td" key={c.key} sx={{ textAlign: c.align === "right" ? "right !important" : "left" }}>
          {c.render(t)}
        </Box>
      ))}
      <td style={{ textAlign: "right", paddingRight: 6 }}>
        <Box className="row-actions" sx={{ opacity: 0, transition: "opacity 100ms", display: "inline-flex" }}>
          {kinds.map((k) => (
            <Tooltip key={k} title={actionMeta[k].label} disableInteractive>
              <IconButton
                size="small"
                sx={{ p: 0.5, color: k === "delete" ? "error.main" : "text.secondary" }}
                onClick={
                  k === "delete"
                    ? destroy(
                        `Delete task ${t.id}`,
                        `Delete task ${uuidPrefix(t.id)}?`,
                        <>
                          The {stateLabel[state].toLowerCase()}{" "}
                          <Box component="span" sx={{ fontFamily: monoFont }}>{t.type}</Box> task is removed for
                          good.
                        </>
                      )
                    : stub(`${actionMeta[k].label} ${stateLabel[state].toLowerCase()} task ${t.id}`)
                }
              >
                {actionMeta[k].icon}
              </IconButton>
            </Tooltip>
          ))}
        </Box>
      </td>
    </Box>
  );
}

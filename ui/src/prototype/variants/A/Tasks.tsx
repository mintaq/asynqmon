// PROTOTYPE (#29), throwaway: variant A's queue page. Header with the queue's
// numbers, a tab bar of the seven states, a toolbar, one dense table.
import { ReactNode, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import SearchIcon from "@mui/icons-material/Search";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import PauseCircleOutlineIcon from "@mui/icons-material/PauseCircleOutlineOutlined";
import PlayCircleOutlineIcon from "@mui/icons-material/PlayCircleOutlineOutlined";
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
  StateDot,
  stringifyDuration,
  taskDetailsPath,
  taskStates,
  useGroups,
  useProto,
  useQueueInfo,
  useStubAction,
  useTasksPage,
} from "../../shared";
import {
  absTime,
  actionMeta,
  ActionIcon,
  BINARY,
  bytes,
  errorRate,
  isUnset,
  num,
  Panel,
  PausedBadge,
  relTime,
  Retries,
  ROW_H,
  stateActions,
  StaleNotice,
  GridTable,
  HeadRow,
  BodyRow,
  cellSx,
  monoCellSx,
  LoadError,
  visuallyHidden,
  Page,
  SECTION_GAP,
  GAP,
} from "./ui";
import { useAct } from "./Feedback";
import { useSettings, useUpdateSettings } from "../../shared";

// ---------- columns ----------

interface Column {
  label: string;
  width: string; // a grid track
  align?: "right";
  render: (t: TaskInfo) => ReactNode;
}

const dim = (s: ReactNode) => (
  <Box component="span" sx={{ color: "text.secondary" }}>
    {s}
  </Box>
);

function Payload({ value }: { value: string }) {
  if (value === BINARY) return dim(<i>binary</i>);
  return (
    <Tooltip
      placement="bottom-start"
      enterDelay={400}
      title={
        <Box component="pre" sx={{ m: 0, fontFamily: monoFont, fontSize: 11, maxHeight: 320, overflow: "hidden", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
          {prettifyPayload(value)}
        </Box>
      }
      slotProps={{ tooltip: { sx: { maxWidth: 520 } } }}
    >
      <Box component="span" sx={{ color: "text.secondary", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {value}
      </Box>
    </Tooltip>
  );
}

const when = (ts: string) =>
  isUnset(ts) ? (
    dim("—")
  ) : (
    <Tooltip title={absTime(ts)}>
      <span>{relTime(ts)}</span>
    </Tooltip>
  );

const errorCell = (t: TaskInfo) => (
  <Tooltip
    enterDelay={400}
    title={<Box component="pre" sx={{ m: 0, fontFamily: monoFont, fontSize: 11, whiteSpace: "pre-wrap" }}>{t.error_message}</Box>}
    slotProps={{ tooltip: { sx: { maxWidth: 560 } } }}
  >
    <Box component="span" sx={{ color: "error.main", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
      {t.error_message.split("\n")[0]}
    </Box>
  </Tooltip>
);

const retries = (t: TaskInfo) => <Retries retried={t.retried} max={t.max_retry} />;

const idCol: Column = { label: "ID", width: "minmax(140px, 1fr)", render: () => null };
const typeCol: Column = { label: "Type", width: "minmax(130px, 0.9fr)", render: (t) => t.type };
const payloadCol: Column = { label: "Payload", width: "minmax(180px, 2fr)", render: (t) => <Payload value={t.payload} /> };

const columns: Record<TaskState, Column[]> = {
  active: [
    idCol,
    typeCol,
    payloadCol,
    { label: "Status", width: "100px", render: (t) => (t.is_orphaned ? <Box component="span" sx={{ color: "error.main" }}>orphaned</Box> : "running") },
    { label: "Started", width: "110px", render: (t) => when(t.start_time) },
    { label: "Deadline", width: "110px", render: (t) => when(t.deadline) },
  ],
  pending: [
    idCol,
    typeCol,
    payloadCol,
    { label: "Retried", width: "90px", align: "right", render: retries },
  ],
  aggregating: [
    idCol,
    typeCol,
    payloadCol,
    { label: "Group", width: "minmax(160px, 1fr)", render: (t) => t.group },
  ],
  scheduled: [
    idCol,
    typeCol,
    payloadCol,
    { label: "Process in", width: "120px", render: (t) => when(t.next_process_at) },
  ],
  retry: [
    idCol,
    typeCol,
    payloadCol,
    { label: "Retry in", width: "110px", render: (t) => when(t.next_process_at) },
    { label: "Last error", width: "minmax(180px, 1.6fr)", render: errorCell },
    { label: "Retried", width: "80px", align: "right", render: retries },
  ],
  archived: [
    idCol,
    typeCol,
    payloadCol,
    { label: "Last failed", width: "110px", render: (t) => when(t.last_failed_at) },
    { label: "Last error", width: "minmax(180px, 1.6fr)", render: errorCell },
  ],
  completed: [
    idCol,
    typeCol,
    payloadCol,
    { label: "Completed", width: "110px", render: (t) => when(t.completed_at) },
    { label: "Result", width: "minmax(140px, 1.2fr)", render: (t) => <Payload value={t.result} /> },
    {
      label: "TTL",
      width: "90px",
      align: "right",
      render: (t) => (t.ttl_seconds > 0 ? stringifyDuration(durationFromSeconds(t.ttl_seconds)) : dim("expired")),
    },
  ],
};

// ---------- header and tabs ----------

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box component="span" sx={{ display: "inline-flex", gap: 0.75, alignItems: "baseline" }}>
      <Box component="span" sx={{ color: "text.secondary" }}>{label}</Box>
      <Box component="span" sx={{ fontFamily: monoFont, fontSize: 12, color: "text.primary" }}>{children}</Box>
    </Box>
  );
}

function StateTabs({
  qname,
  current,
  counts,
}: {
  qname: string;
  current: TaskState;
  counts?: Record<TaskState, number>;
}) {
  const { tokens } = useProto();
  return (
    <Box sx={{ display: "flex", gap: 0.5, borderBottom: 1, borderColor: "divider", mb: 2, overflowX: "auto" }}>
      {taskStates.map((st) => {
        const active = st === current;
        const n = counts?.[st];
        return (
          <Box
            key={st}
            component={ProtoLink}
            to={queueDetailsPath(qname, st)}
            aria-current={active ? "page" : undefined}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.875,
              height: 38,
              px: 1.25,
              mb: "-1px",
              borderBottom: 2,
              borderColor: active ? tokens.accent : "transparent",
              color: active ? "text.primary" : "text.secondary",
              fontWeight: active ? 600 : 500,
              fontSize: 13,
              textDecoration: "none",
              whiteSpace: "nowrap",
              "&:hover": { color: "text.primary", borderColor: active ? tokens.accent : tokens.borderStrong },
            }}
          >
            <StateDot state={st} size={7} />
            {stateLabel[st]}
            <Box
              component="span"
              sx={{
                fontFamily: monoFont,
                fontSize: 11,
                fontWeight: 500,
                minWidth: 20,
                textAlign: "center",
                px: 0.625,
                py: 0.125,
                borderRadius: "4px",
                bgcolor: active ? tokens.sunken : "transparent",
                border: `1px solid ${active ? tokens.border : "transparent"}`,
                color: n ? "text.primary" : "text.secondary",
              }}
            >
              {n === undefined ? "·" : num(n)}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

// ---------- toolbar ----------

function SearchBox({ qname }: { qname: string }) {
  const navigate = useNavigate();
  const { link, tokens } = useProto();
  const [id, setId] = useState("");
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 0.75,
        height: 30,
        width: 260,
        px: 1,
        border: `1px solid ${tokens.border}`,
        borderRadius: "5px",
        bgcolor: "background.paper",
        "&:focus-within": { borderColor: tokens.accent },
        // The box shows focus; the input inside needs no second ring.
        "& input:focus-visible": { outline: "none" },
      }}
    >
      <SearchIcon sx={{ fontSize: 16, color: "text.secondary" }} />
      <InputBase
        value={id}
        onChange={(e) => setId(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && id.trim()) navigate(link(taskDetailsPath(qname, id.trim())));
        }}
        placeholder="Go to task ID"
        inputProps={{ "aria-label": "Go to task ID (Enter)" }}
        sx={{ flex: 1, fontSize: 12, fontFamily: monoFont, "& input": { p: 0 } }}
      />
      <Box component="kbd" aria-hidden sx={{ fontSize: 10, color: "text.secondary", border: `1px solid ${tokens.border}`, borderRadius: "3px", px: 0.5 }}>
        ↵
      </Box>
    </Box>
  );
}

function AllMenu({ state, qname, count }: { state: TaskState; qname: string; count: number }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const act = useAct();
  return (
    <>
      <Tooltip title="Actions on every task">
        <IconButton size="small" aria-label={`Actions on all ${state} tasks`} aria-haspopup="menu" onClick={(e) => setAnchor(e.currentTarget)} sx={{ borderRadius: "5px", border: 1, borderColor: "divider", p: 0.5 }}>
          <MoreHorizIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { mt: 0.5, minWidth: 200 } } }}
      >
        {stateActions[state].map((k) => (
          <MenuItem
            key={k}
            dense
            disabled={count === 0}
            onClick={() => {
              setAnchor(null);
              act(
                `${actionMeta[k].label} all ${state} tasks in ${qname}`,
                k === "delete"
                  ? {
                      title: `Delete all ${count.toLocaleString()} ${state} tasks in \`${qname}\`?`,
                      body: <>Every {state} task in <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>{qname}</Box>{state === "aggregating" ? " (this group)" : ""} is deleted. This can't be undone.</>,
                      confirmLabel: "Delete all",
                    }
                  : undefined
              )();
            }}
            sx={{ fontSize: 13, gap: 1, color: actionMeta[k].danger ? "error.main" : undefined }}
          >
            {(() => {
              const I = actionMeta[k].Icon;
              return <I sx={{ fontSize: 17 }} />;
            })()}
            {actionMeta[k].label} all{" "}
            <Box component="span" sx={{ fontFamily: monoFont, fontSize: 12, color: "text.secondary", ml: "auto" }}>
              {num(count)}
            </Box>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

// ---------- table ----------

export const pageSizes = [10, 20, 30, 60, 100];

function TaskTable({
  qname,
  state,
  group,
  total,
  selected,
  setSelected,
}: {
  qname: string;
  state: TaskState;
  group: string;
  total: number;
  selected: string[];
  setSelected: (ids: string[]) => void;
}) {
  const { link, tokens } = useProto();
  const navigate = useNavigate();
  const act = useAct();
  const { taskRowsPerPage } = useSettings();
  const updateSettings = useUpdateSettings();
  const [size, setSize] = useState(taskRowsPerPage);
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [qname, state, group]);
  const { data, isPending, error, dataUpdatedAt } = useTasksPage(qname, state, { size, page }, group);
  const tasks = data?.tasks ?? [];
  const cols = columns[state];
  const actions = stateActions[state];
  const grid = `40px ${cols.map((c) => c.width).join(" ")} ${actions.length * 30 + 16}px`;
  const allOnPage = tasks.length > 0 && tasks.every((t) => selected.includes(t.id));
  const listTotal = total;
  const from = listTotal === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(page * size, listTotal);
  const lastPage = Math.max(1, Math.ceil(listTotal / size));
  const toggle = (id: string) =>
    setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const checkboxSx = { p: 0.25, "& svg": { fontSize: 17 }, "&.Mui-focusVisible": { outline: `2px solid ${tokens.accent}`, outlineOffset: -2, borderRadius: "4px" } };

  return (
    <Panel>
      {data && <StaleNotice error={error} updatedAt={dataUpdatedAt} />}
      <GridTable label={`${stateLabel[state]} tasks in ${qname}`}>
        <HeadRow grid={grid}>
          <Box sx={{ ...cellSx, justifyContent: "center", px: 0 }}>
            <Checkbox
              size="small"
              sx={checkboxSx}
              checked={allOnPage}
              indeterminate={!allOnPage && selected.length > 0}
              disabled={tasks.length === 0}
              onChange={() => setSelected(allOnPage ? [] : tasks.map((t) => t.id))}
              slotProps={{ input: { "aria-label": "Select all on this page" } }}
            />
          </Box>
          {cols.map((c) => (
            <Box key={c.label} sx={{ ...cellSx, justifyContent: c.align === "right" ? "flex-end" : undefined }}>
              {c.label}
            </Box>
          ))}
          <Box sx={cellSx}>
            <Box component="span" sx={visuallyHidden}>Actions</Box>
          </Box>
        </HeadRow>

        {error && !data ? (
          <LoadError what="tasks" error={error} />
        ) : isPending ? (
          <Box sx={{ px: 1.5, py: 1 }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={ROW_H} />
            ))}
          </Box>
        ) : tasks.length === 0 ? (
          <Box sx={{ py: 6, textAlign: "center", color: "text.secondary" }}>
            <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1, fontWeight: 500, color: "text.primary" }}>
              <StateDot state={state} size={8} />
              No {stateLabel[state].toLowerCase()} tasks
            </Box>
            <Box sx={{ mt: 0.5, fontSize: 12 }}>
              Queue <Box component="span" sx={{ fontFamily: monoFont }}>{qname}</Box> has nothing in this state right now.
            </Box>
          </Box>
        ) : (
          tasks.map((t) => {
            const checked = selected.includes(t.id);
            return (
              <BodyRow
                key={t.id}
                grid={grid}
                selected={checked}
                onClick={() => navigate(link(taskDetailsPath(qname, t.id)))}
                sx={{ "&:last-of-type": { borderBottom: 0 } }}
              >
                <Box sx={{ ...cellSx, justifyContent: "center", px: 0 }} onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    size="small"
                    sx={checkboxSx}
                    checked={checked}
                    onChange={() => toggle(t.id)}
                    slotProps={{ input: { "aria-label": `Select task ${t.id}` } }}
                  />
                </Box>
                {cols.map((c, i) => (
                  <Box
                    key={c.label}
                    sx={{ ...monoCellSx, justifyContent: c.align === "right" ? "flex-end" : undefined, whiteSpace: "nowrap" }}
                  >
                    {i === 0 ? (
                      <Box
                        component={ProtoLink}
                        to={taskDetailsPath(qname, t.id)}
                        onClick={(e: React.MouseEvent) => e.stopPropagation()}
                        title={t.id}
                        sx={{ color: "text.primary", fontWeight: 500, textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", "&:hover": { color: "primary.main", textDecoration: "underline" } }}
                      >
                        {t.id}
                      </Box>
                    ) : (
                      c.render(t)
                    )}
                  </Box>
                ))}
                <Box sx={{ ...cellSx, justifyContent: "flex-end", gap: 0.25, px: 1 }}>
                  {actions.map((k) => (
                    <ActionIcon
                      key={k}
                      kind={k}
                      label={`${actionMeta[k].label} ${t.id}`}
                      onClick={act(
                        `${actionMeta[k].label} ${state} task ${t.id}`,
                        k === "delete"
                          ? { title: `Delete task \`${t.id}\`?`, body: "The task is removed from the queue. This can't be undone." }
                          : undefined
                      )}
                    />
                  ))}
                </Box>
              </BodyRow>
            );
          })
        )}
      </GridTable>

      {/* pagination */}
      <Box
        component="nav"
        aria-label="Pagination"
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          height: 40,
          px: 1.5,
          borderTop: 1,
          borderColor: "divider",
          fontSize: 12,
          color: "text.secondary",
        }}
      >
        <Box id="rows-per-page-label">Rows per page</Box>
        <Select
          size="small"
          variant="standard"
          disableUnderline
          value={size}
          onChange={(e) => {
            setSize(Number(e.target.value));
            updateSettings({ taskRowsPerPage: Number(e.target.value) });
            setPage(1);
          }}
          inputProps={{ "aria-labelledby": "rows-per-page-label" }}
          sx={{ fontSize: 12, fontFamily: monoFont, "& .MuiSelect-select": { py: 0 } }}
        >
          {pageSizes.map((s) => (
            <MenuItem key={s} value={s} dense sx={{ fontFamily: monoFont, fontSize: 12 }}>
              {s}
            </MenuItem>
          ))}
        </Select>
        <Box sx={{ flex: 1 }} />
        <Box sx={{ fontFamily: monoFont }} aria-live="polite">
          {num(from)}–{num(to)} of {num(listTotal)}
        </Box>
        <Box sx={{ display: "flex", gap: 0.25 }}>
          <IconButton size="small" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)} sx={{ p: 0.25 }}>
            <ChevronLeftIcon sx={{ fontSize: 18 }} />
          </IconButton>
          <IconButton size="small" aria-label="Next page" disabled={page >= lastPage} onClick={() => setPage(page + 1)} sx={{ p: 0.25 }}>
            <ChevronRightIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Box>
      </Box>
    </Panel>
  );
}

// ---------- page ----------

export default function Tasks() {
  const { qname } = useParams() as { qname: string };
  const [params] = useSearchParams();
  const status = params.get("status");
  const state: TaskState = taskStates.includes(status as TaskState) ? (status as TaskState) : "active";
  const { data: queue, isPending } = useQueueInfo(qname);
  const groupsQuery = useGroups(qname);
  const groups = state === "aggregating" ? groupsQuery.data?.groups ?? [] : [];
  const [group, setGroup] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const stub = useStubAction();
  const act = useAct();
  const { tokens } = useProto();

  useEffect(() => setSelected([]), [qname, state, group]);
  // The aggregating tab shows one group at a time: the first, until picked.
  const activeGroup = groups.some((g) => g.group === group) ? group : groups[0]?.group ?? "";

  const counts = queue
    ? (Object.fromEntries(taskStates.map((s) => [s, queue[s]])) as Record<TaskState, number>)
    : undefined;
  const total =
    state === "aggregating"
      ? groups.find((g) => g.group === activeGroup)?.size ?? 0
      : queue?.[state] ?? 0;

  return (
    <Page>
      <Box component="nav" aria-label="Breadcrumb" sx={{ fontSize: 12, color: "text.secondary", mb: 1, "& a": { color: "inherit", textDecoration: "none", "&:hover": { color: "text.primary" } } }}>
        <ProtoLink to={paths.HOME}>Queues</ProtoLink>
        <Box component="span" aria-hidden sx={{ mx: 0.75, color: "text.disabled" }}>/</Box>
        <Box component="span" sx={{ fontFamily: monoFont }}>{qname}</Box>
      </Box>

      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 2, mb: SECTION_GAP }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
            <Box component="h1" sx={{ m: 0, fontFamily: monoFont, fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em" }}>
              {qname}
            </Box>
            {queue?.paused && <PausedBadge />}
          </Box>
          <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 2.5, rowGap: 0.5, mt: 0.75, fontSize: 13, minHeight: 20 }}>
            {isPending ? (
              <Skeleton width={420} />
            ) : !queue ? (
              <Box sx={{ color: "text.secondary" }}>This queue does not exist (or has no tasks left).</Box>
            ) : (
              <>
                <Stat label="Size">{num(queue.size)}</Stat>
                <Stat label="Latency">{queue.display_latency}</Stat>
                <Stat label="Memory">{bytes(queue.memory_usage_bytes)}</Stat>
                <Stat label="Processed today">{num(queue.processed)}</Stat>
                <Stat label="Failed today">
                  <Box component="span" sx={{ color: queue.failed ? "error.main" : undefined }}>{num(queue.failed)}</Box>
                  <Box component="span" sx={{ color: "text.secondary" }}> ({errorRate(queue.processed, queue.failed)})</Box>
                </Stat>
              </>
            )}
          </Box>
        </Box>
        {queue && (
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={queue.paused ? <PlayCircleOutlineIcon /> : <PauseCircleOutlineIcon />}
              onClick={stub(`${queue.paused ? "Resume" : "Pause"} queue ${qname}`)}
              sx={{ borderColor: tokens.border }}
            >
              {queue.paused ? "Resume queue" : "Pause queue"}
            </Button>
          </Box>
        )}
      </Box>

      {queue?.paused && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            mb: GAP,
            px: 1.5,
            py: 1,
            border: `1px dashed ${tokens.borderStrong}`,
            borderRadius: "6px",
            fontSize: 13,
            color: "text.secondary",
          }}
        >
          <PauseCircleOutlineIcon sx={{ fontSize: 18 }} />
          This queue is paused: workers pick up none of its tasks until it is resumed. Tasks can still be enqueued.
        </Box>
      )}

      <StateTabs qname={qname} current={state} counts={counts} />

      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: GAP, minHeight: 30 }}>
        <SearchBox qname={qname} />
        {state === "aggregating" && groups.length > 0 && (
          <Select
            size="small"
            value={activeGroup}
            onChange={(e) => setGroup(String(e.target.value))}
            renderValue={(g) => (
              <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                <Box component="span" sx={{ color: "text.secondary", fontFamily: "inherit" }}>group</Box>
                <Box component="span" sx={{ fontFamily: monoFont }}>{g}</Box>
              </Box>
            )}
            sx={{ height: 30, fontSize: 12, minWidth: 260, "& fieldset": { borderColor: tokens.border } }}
          >
            {groups.map((g) => (
              <MenuItem key={g.group} value={g.group} dense sx={{ fontFamily: monoFont, fontSize: 12, gap: 2 }}>
                {g.group}
                <Box component="span" sx={{ ml: "auto", color: "text.secondary" }}>{num(g.size)}</Box>
              </MenuItem>
            ))}
          </Select>
        )}
        <Box sx={{ flex: 1 }} />
        {selected.length > 0 && (
          <Box
            role="toolbar"
            aria-label="Selected tasks"
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.75,
              pl: 1.25,
              pr: 0.5,
              height: 30,
              border: 1,
              borderColor: tokens.accent,
              borderRadius: "5px",
              fontSize: 12,
            }}
          >
            <Box sx={{ fontFamily: monoFont, color: "primary.main", fontWeight: 600 }}>{selected.length}</Box>
            <Box sx={{ color: "text.secondary", mr: 0.5 }}>selected</Box>
            {stateActions[state].map((k) => (
              <Button
                key={k}
                size="small"
                color={actionMeta[k].danger ? "error" : "inherit"}
                onClick={act(
                  `${actionMeta[k].label} ${selected.length} ${state} tasks`,
                  k === "delete"
                    ? { title: `Delete ${selected.length} selected task${selected.length === 1 ? "" : "s"} in \`${qname}\`?`, body: "The selected tasks are removed from the queue. This can't be undone." }
                    : undefined
                )}
                sx={{ minWidth: 0, px: 1, py: 0.125, fontSize: 12 }}
              >
                {actionMeta[k].label}
              </Button>
            ))}
            <Button size="small" color="inherit" onClick={() => setSelected([])} sx={{ minWidth: 0, px: 1, py: 0.125, fontSize: 12, color: "text.secondary" }}>
              Clear
            </Button>
          </Box>
        )}
        <AllMenu state={state} qname={qname} count={total} />
      </Box>

      {state === "aggregating" && !groupsQuery.isPending && groups.length === 0 ? (
        <Panel sx={{ py: 6, textAlign: "center", color: "text.secondary" }}>
          No aggregation groups in <Box component="span" sx={{ fontFamily: monoFont }}>{qname}</Box>.
        </Panel>
      ) : state === "aggregating" && !activeGroup ? (
        <Panel sx={{ p: 1.5 }}>
          <Skeleton height={ROW_H} />
        </Panel>
      ) : (
        <TaskTable
          key={`${state}:${activeGroup}`}
          qname={qname}
          state={state}
          group={activeGroup}
          total={total}
          selected={selected}
          setSelected={setSelected}
        />
      )}
    </Page>
  );
}

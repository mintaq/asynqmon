// TasksTable is one state's task list on the queue page (or one aggregation
// group's): the toolbar above it, the table, and the pagination below. It
// owns the page and the selection, and runs the task actions of
// hooks/taskActions.ts in their three forms: a row's buttons (single), the
// bar that shows while rows are selected (batch) and the ⋯ menu (all).
// Every delete asks first in a ConfirmDialog.
import React, { ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import FileCopyOutlinedIcon from "@mui/icons-material/FileCopyOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";
import ConfirmDialog from "./shared/ConfirmDialog";
import Mono from "./shared/Mono";
import { Panel } from "./shared/Panel";
import StaleDataNotice from "./shared/StaleDataNotice";
import { StateDot } from "./shared/StateChip";
import TasksPagination from "./TasksPagination";
import { TaskColumn } from "./taskColumns";
import { useTasksPage } from "../hooks/queueQueries";
import {
  TaskActionKind,
  TaskActionScope,
  taskActionKinds,
  useAllTasksAction,
  useBatchTaskAction,
  useTaskAction,
} from "../hooks/taskActions";
import { useSettings, useUpdateSettings } from "../settings";
import { TaskInfo } from "../api";
import { taskDetailsPath } from "../paths";
import { TaskState, taskStateLabel } from "../types/taskState";
import { toErrorString } from "../utils";
import { copyButtonClass, rowActionClass, taskRowSx } from "./tableStyles";
import { iconSize } from "../theme";

interface Props {
  queue: string;
  totalTaskCount: number; // tasks in the list (the state, or the group)
  taskState: TaskState;
  group?: string; // the selected group, for taskState "aggregating" only
  columns: TaskColumn[]; // the columns after the ID
  toolbarStart?: ReactNode; // the toolbar's left end (search, group select)
}

// How each action looks, in the order the toolbars list them. Delete and
// cancel turn red on hover.
const actionMeta: Record<
  TaskActionKind,
  { label: string; Icon: typeof DeleteOutlineIcon; danger: boolean }
> = {
  run: { label: "Run", Icon: PlayArrowOutlinedIcon, danger: false },
  archive: { label: "Archive", Icon: ArchiveOutlinedIcon, danger: false },
  delete: { label: "Delete", Icon: DeleteOutlineIcon, danger: true },
  cancel: { label: "Cancel", Icon: StopCircleOutlinedIcon, danger: true },
};
const displayOrder: TaskActionKind[] = ["run", "archive", "delete", "cancel"];

function actionsOf(state: TaskState): TaskActionKind[] {
  const kinds = taskActionKinds(state);
  return displayOrder.filter((k) => kinds.includes(k));
}

// A confirmation the table is asking for.
interface ConfirmRequest {
  title: ReactNode;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

export default function TasksTable(props: Props) {
  const { queue, taskState, columns } = props;
  const { taskRowsPerPage: pageSize } = useSettings();
  const updateSettings = useUpdateSettings();
  const [page, setPage] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const scope: TaskActionScope = {
    qname: queue,
    state: taskState,
    group: props.group ?? "",
  };
  const kinds = actionsOf(taskState);
  const batchAction = useBatchTaskAction(scope);
  const allAction = useAllTasksAction(scope);
  const readOnly = window.READ_ONLY;

  const query = useTasksPage(
    queue,
    taskState,
    { page: page + 1, size: pageSize },
    props.group
  );
  const tasks = query.data?.tasks ?? [];

  // inBulkAction tells whether a running batch or all action covers taskId,
  // which disables the row's own actions.
  const inBulkAction = (taskId: string) =>
    allAction.isPending ||
    (batchAction.isPending && batchAction.variables.taskIds.includes(taskId));

  // Deletes ask first; the other actions run at once.
  const confirmIfDelete = (
    kind: TaskActionKind,
    request: Omit<ConfirmRequest, "onConfirm">,
    run: () => void
  ) => {
    if (kind === "delete") {
      setConfirm({ ...request, onConfirm: run });
    } else {
      run();
    }
  };

  const listName =
    taskState === "aggregating" ? (
      <>
        group <Mono>{scope.group}</Mono>
      </>
    ) : (
      <Mono>{queue}</Mono>
    );

  // A successful batch action clears the selection; a failed one keeps it,
  // so the user can try again.
  const runBatch = (kind: TaskActionKind) => {
    const taskIds = selectedIds;
    confirmIfDelete(
      kind,
      {
        title: (
          <>
            Delete {plural(taskIds.length, "selected task", "selected tasks")}{" "}
            in {listName}?
          </>
        ),
        body: `${
          taskIds.length === 1
            ? "The selected task is"
            : `The ${taskIds.length.toLocaleString()} selected tasks are`
        } removed from the queue. This can't be undone.`,
        confirmLabel: "Delete",
      },
      () =>
        batchAction.mutate(
          { kind, taskIds },
          { onSuccess: () => setSelectedIds([]) }
        )
    );
  };

  const runAll = (kind: TaskActionKind) => {
    const count = props.totalTaskCount;
    confirmIfDelete(
      kind,
      {
        title:
          taskState === "aggregating" ? (
            <>
              Delete all {plural(count, "task", "tasks")} in {listName}?
            </>
          ) : (
            <>
              Delete all {plural(count, `${taskState} task`, `${taskState} tasks`)}{" "}
              in {listName}?
            </>
          ),
        body: "Every task in this list is removed from the queue. This can't be undone.",
        confirmLabel: "Delete all",
      },
      () => allAction.mutate({ kind })
    );
  };

  const confirmDeleteTask = (taskId: string, run: () => void) =>
    setConfirm({
      title: (
        <>
          Delete task <Mono>{taskId}</Mono>?
        </>
      ),
      body: "The task is removed from the queue. This can't be undone.",
      confirmLabel: "Delete",
      onConfirm: run,
    });

  const allOnPage =
    tasks.length > 0 && tasks.every((t) => selectedIds.includes(t.id));
  const someOnPage = tasks.some((t) => selectedIds.includes(t.id));
  const toggleAllOnPage = () => {
    const pageIds = tasks.map((t) => t.id);
    setSelectedIds(
      allOnPage
        ? selectedIds.filter((id) => !pageIds.includes(id))
        : [...selectedIds, ...pageIds.filter((id) => !selectedIds.includes(id))]
    );
  };

  const colSpan = columns.length + 1 + (readOnly ? 0 : 2);
  let body: ReactNode;
  if (query.isError && !query.data) {
    body = (
      <MessageRow colSpan={colSpan}>
        <Box role="alert" sx={{ color: "error.main" }}>
          Could not load tasks: {toErrorString(query.error)}
        </Box>
      </MessageRow>
    );
  } else if (query.isPending) {
    body = [0, 1, 2].map((i) => (
      <TableRow key={i}>
        <TableCell colSpan={colSpan}>
          <Skeleton />
        </TableCell>
      </TableRow>
    ));
  } else if (tasks.length === 0) {
    body = (
      <MessageRow colSpan={colSpan}>
        <EmptyState state={taskState} queue={queue} group={props.group} />
      </MessageRow>
    );
  } else {
    body = tasks.map((task) => (
      <TaskRow
        key={task.id}
        task={task}
        scope={scope}
        kinds={kinds}
        columns={columns}
        inBulkAction={inBulkAction(task.id)}
        isSelected={selectedIds.includes(task.id)}
        onSelectChange={(checked) =>
          setSelectedIds(
            checked
              ? selectedIds.concat(task.id)
              : selectedIds.filter((id) => id !== task.id)
          )
        }
        confirmDelete={confirmDeleteTask}
      />
    ));
  }

  return (
    <>
      <Box
        sx={(theme) => ({
          display: "flex",
          alignItems: "center",
          gap: 1,
          mb: theme.shell.gap,
          minHeight: 30,
        })}
      >
        {props.toolbarStart}
        <Box sx={{ flex: 1 }} />
        {!readOnly && selectedIds.length > 0 && (
          <SelectionBar
            count={selectedIds.length}
            kinds={kinds}
            pendingKind={batchAction.isPending ? batchAction.variables.kind : null}
            onAction={runBatch}
            onClear={() => setSelectedIds([])}
          />
        )}
        {!readOnly && (
          <AllActionsMenu
            state={taskState}
            kinds={kinds}
            count={props.totalTaskCount}
            pending={allAction.isPending}
            onAction={runAll}
          />
        )}
      </Box>
      <Panel>
        {query.data && (
          <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
        )}
        <Table
          size="small"
          aria-label={`${taskStateLabel[taskState]} tasks in ${queue}`}
          sx={{ tableLayout: "fixed" }}
        >
          <TableHead>
            <TableRow>
              {!readOnly && (
                <TableCell padding="none" sx={{ width: 40, textAlign: "center" }}>
                  <Checkbox
                    size="small"
                    sx={checkboxSx}
                    checked={allOnPage}
                    indeterminate={!allOnPage && someOnPage}
                    disabled={tasks.length === 0}
                    onChange={toggleAllOnPage}
                    slotProps={{
                      input: { "aria-label": "Select all on this page" },
                    }}
                  />
                </TableCell>
              )}
              {/* Narrower when the state has more columns to fit. */}
              <TableCell sx={{ width: columns.length >= 4 ? "15%" : "20%" }}>
                ID
              </TableCell>
              {columns.map((col) => (
                <TableCell
                  key={col.key}
                  align={col.align}
                  sx={{ width: col.width }}
                >
                  {col.label}
                </TableCell>
              ))}
              {!readOnly && (
                <TableCell sx={{ width: kinds.length * 30 + 24 }}>
                  <Box component="span" sx={visuallyHidden}>
                    Actions
                  </Box>
                </TableCell>
              )}
            </TableRow>
          </TableHead>
          <TableBody>{body}</TableBody>
        </Table>
        {tasks.length > 0 && (
          <TasksPagination
            count={props.totalTaskCount}
            page={page}
            rowsPerPage={pageSize}
            onPageChange={setPage}
            onRowsPerPageChange={(size) => {
              updateSettings({ taskRowsPerPage: size });
              setPage(0);
            }}
          />
        )}
      </Panel>
      <ConfirmDialog
        open={confirm !== null}
        destructive
        title={confirm?.title}
        confirmLabel={confirm?.confirmLabel ?? ""}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          confirm?.onConfirm();
          setConfirm(null);
        }}
      >
        {confirm?.body}
      </ConfirmDialog>
    </>
  );
}

const checkboxSx = { p: 0.25, "& svg": { fontSize: iconSize("md") } };

// Text for screen readers only (the actions column's header).
const visuallyHidden = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

// The action buttons and checkboxes sit inside a clickable row: a click on
// them must not open the task.
const stopPropagation = (e: React.MouseEvent) => e.stopPropagation();

function MessageRow({
  colSpan,
  children,
}: {
  colSpan: number;
  children: ReactNode;
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} sx={{ borderBottom: 0, py: 6, textAlign: "center" }}>
        {children}
      </TableCell>
    </TableRow>
  );
}

function EmptyState({
  state,
  queue,
  group,
}: {
  state: TaskState;
  queue: string;
  group?: string;
}) {
  return (
    <>
      <Box
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 1,
          fontWeight: 500,
        }}
      >
        <StateDot state={state} size={8} />
        {state === "aggregating" ? (
          <span>
            Group <Mono>{group}</Mono> is empty
          </span>
        ) : (
          `No ${state} tasks`
        )}
      </Box>
      <Box sx={{ mt: 0.5, typography: "caption", color: "text.secondary" }}>
        {state === "aggregating" ? (
          "Its tasks have been run, archived or deleted."
        ) : (
          <>
            Queue <Mono>{queue}</Mono> has nothing in this state right now.
          </>
        )}
      </Box>
    </>
  );
}

// SelectionBar shows while rows are selected: how many, the batch actions,
// and Clear. A running action shows a spinner in its button.
function SelectionBar({
  count,
  kinds,
  pendingKind,
  onAction,
  onClear,
}: {
  count: number;
  kinds: TaskActionKind[];
  pendingKind: TaskActionKind | null;
  onAction: (kind: TaskActionKind) => void;
  onClear: () => void;
}) {
  const buttonSx = { minWidth: 0, px: 1, py: 0.125, typography: "caption" };
  return (
    <Box
      role="toolbar"
      aria-label="Selected tasks"
      sx={(theme) => ({
        display: "flex",
        alignItems: "center",
        gap: 0.75,
        pl: 1.25,
        pr: 0.5,
        height: 30,
        border: 1,
        borderColor: "accent",
        borderRadius: `${theme.shape.borderRadius}px`,
        typography: "caption",
      })}
    >
      <Box sx={{ typography: "mono", color: "primary.main", fontWeight: 600 }}>
        {count.toLocaleString()}
      </Box>
      <Box sx={{ color: "text.secondary", mr: 0.5 }}>selected</Box>
      {kinds.map((kind) => (
        <Button
          key={kind}
          size="small"
          color={actionMeta[kind].danger ? "error" : "inherit"}
          disabled={pendingKind !== null}
          startIcon={
            pendingKind === kind ? (
              <CircularProgress size={12} color="inherit" />
            ) : undefined
          }
          onClick={() => onAction(kind)}
          sx={buttonSx}
        >
          {actionMeta[kind].label}
        </Button>
      ))}
      <Button
        size="small"
        color="inherit"
        onClick={onClear}
        sx={[buttonSx, { color: "text.secondary" }]}
      >
        Clear
      </Button>
    </Box>
  );
}

// AllActionsMenu is the ⋯ menu of the actions on every task in the list,
// each with the number of tasks it reaches. While one runs, a spinner
// replaces the ⋯ and the items are disabled.
function AllActionsMenu({
  state,
  kinds,
  count,
  pending,
  onAction,
}: {
  state: TaskState;
  kinds: TaskActionKind[];
  count: number;
  pending: boolean;
  onAction: (kind: TaskActionKind) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Tooltip title="Actions on every task">
        <IconButton
          size="small"
          aria-label={`Actions on all ${state} tasks`}
          aria-haspopup="menu"
          onClick={(e) => setAnchor(e.currentTarget)}
          sx={{ border: 1, borderColor: "divider", p: 0.5 }}
        >
          {pending ? (
            <CircularProgress size={18} color="inherit" />
          ) : (
            <MoreHorizIcon sx={{ fontSize: iconSize("lg") }} />
          )}
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { mt: 0.5, minWidth: 200 } } }}
      >
        {kinds.map((kind) => {
          const { label, Icon, danger } = actionMeta[kind];
          return (
            <MenuItem
              key={kind}
              dense
              disabled={pending || count === 0}
              onClick={() => {
                setAnchor(null);
                onAction(kind);
              }}
              sx={{ gap: 1, color: danger ? "error.main" : undefined }}
            >
              <Icon sx={{ fontSize: iconSize("md") }} />
              {label} all{" "}
              <Box
                component="span"
                sx={{ typography: "mono", color: "text.secondary", ml: "auto" }}
              >
                {count.toLocaleString()}
              </Box>
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}

interface TaskRowProps {
  task: TaskInfo;
  scope: TaskActionScope;
  kinds: TaskActionKind[];
  columns: TaskColumn[];
  inBulkAction: boolean; // a running batch or all action covers this task
  isSelected: boolean;
  onSelectChange: (checked: boolean) => void;
  confirmDelete: (taskId: string, run: () => void) => void;
}

// TaskRow owns the row's single-task action, so each row tracks its own
// pending state. While an action on the task runs (its own, or a batch or
// all action that covers it), RowActionProgress replaces its buttons.
function TaskRow({
  task,
  scope,
  kinds,
  columns,
  inBulkAction,
  isSelected,
  onSelectChange,
  confirmDelete,
}: TaskRowProps) {
  const navigate = useNavigate();
  const action = useTaskAction(scope, task.id);
  const actionPending = action.isPending || inBulkAction;
  const readOnly = window.READ_ONLY;
  const run = (kind: TaskActionKind) => {
    const mutate = () => action.mutate({ kind });
    if (kind === "delete") {
      confirmDelete(task.id, mutate);
    } else {
      mutate();
    }
  };
  const path = taskDetailsPath(task.queue, task.id);
  return (
    <TableRow
      hover={false}
      selected={isSelected}
      aria-selected={readOnly ? undefined : isSelected}
      onClick={() => navigate(path)}
      sx={taskRowSx}
    >
      {!readOnly && (
        <TableCell padding="none" sx={{ textAlign: "center" }} onClick={stopPropagation}>
          <Checkbox
            size="small"
            sx={checkboxSx}
            checked={isSelected}
            onChange={(e) => onSelectChange(e.target.checked)}
            slotProps={{ input: { "aria-label": `Select task ${task.id}` } }}
          />
        </TableCell>
      )}
      <TableCell component="th" scope="row" sx={{ typography: "mono" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <Box
            component={Link}
            to={path}
            title={task.id}
            onClick={stopPropagation}
            sx={{
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              color: "text.primary",
              fontWeight: 500,
              textDecoration: "none",
              "&:hover": { color: "primary.main", textDecoration: "underline" },
            }}
          >
            {task.id}
          </Box>
          <Tooltip title="Copy full ID to clipboard">
            <IconButton
              size="small"
              aria-label={`Copy ID ${task.id}`}
              className={copyButtonClass}
              onClick={(e) => {
                e.stopPropagation();
                navigator.clipboard.writeText(task.id);
              }}
              sx={{ p: 0.25, flexShrink: 0, color: "text.secondary" }}
            >
              <FileCopyOutlinedIcon sx={{ fontSize: iconSize("xs") }} />
            </IconButton>
          </Tooltip>
        </Box>
      </TableCell>
      {columns.map((col) => (
        <TableCell
          key={col.key}
          align={col.align}
          sx={{
            typography: "mono",
            overflow: "hidden",
            whiteSpace: "nowrap",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {col.render(task, { actionPending })}
        </TableCell>
      ))}
      {!readOnly && (
        <TableCell
          align="right"
          sx={{ px: 1, whiteSpace: "nowrap" }}
          onClick={stopPropagation}
        >
          {actionPending ? (
            <RowActionProgress />
          ) : (
            kinds.map((kind) => {
              const { label, Icon, danger } = actionMeta[kind];
              return (
                <Tooltip key={kind} title={label}>
                  {/* A disabled button fires no events; the span keeps the tooltip. */}
                  <span>
                    <IconButton
                      size="small"
                      className={rowActionClass}
                      aria-label={`${label} ${task.id}`}
                      disabled={kind === "cancel" && task.is_orphaned}
                      onClick={() => run(kind)}
                      sx={{
                        p: 0.5,
                        color: "text.secondary",
                        "&:hover": {
                          color: danger ? "error.main" : "text.primary",
                        },
                      }}
                    >
                      <Icon sx={{ fontSize: iconSize("md") }} />
                    </IconButton>
                  </span>
                </Tooltip>
              );
            })
          )}
        </TableCell>
      )}
    </TableRow>
  );
}

// RowActionProgress is what a row's action cell shows while an action on the
// task runs, in place of its buttons.
export function RowActionProgress() {
  return (
    <CircularProgress
      size={17}
      aria-label="Action in progress"
      sx={{ m: 0.5, verticalAlign: "middle" }}
    />
  );
}

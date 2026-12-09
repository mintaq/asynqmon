import React, { useState } from "react";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell, { tableCellClasses } from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TableFooter from "@mui/material/TableFooter";
import TablePagination, {
  LabelDisplayedRowsArgs,
} from "@mui/material/TablePagination";
import Paper from "@mui/material/Paper";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import { SxProps, Theme } from "@mui/material/styles";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import DeleteIcon from "@mui/icons-material/Delete";
import ArchiveIcon from "@mui/icons-material/Archive";
import CancelIcon from "@mui/icons-material/Cancel";
import TablePaginationActions, {
  rowsPerPageOptions,
} from "./TablePaginationActions";
import TableActions from "./TableActions";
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
import { TableColumn } from "../types/table";
import { TaskState } from "../types/taskState";
import { toErrorString } from "../utils";
import { flushAlertSx } from "./tableStyles";

// MUI v4's small table cells had 24px of right padding (16px on the last
// cell); MUI 9 uses 16px on both sides. Checkbox cells and the
// pagination cell (footer) are the same in both versions.
const cellSelector = [
  `.${tableCellClasses.sizeSmall}`,
  `:not(.${tableCellClasses.paddingCheckbox})`,
  `:not(.${tableCellClasses.footer})`,
].join("");
const tableSx: SxProps<Theme> = {
  minWidth: 650,
  [`& ${cellSelector}`]: {
    paddingRight: "24px",
    "&:last-child": { paddingRight: "16px" },
  },
};

// MUI v4's range label; MUI 9's default uses an en dash and locale number
// formatting.
const labelDisplayedRows = ({ from, to, count }: LabelDisplayedRowsArgs) =>
  `${from}-${to} of ${count !== -1 ? count : `more than ${to}`}`;

// Sticky header cells default to background.default.
const headerCellSx: SxProps<Theme> = { bgcolor: "background.paper" };

interface Props {
  queue: string; // name of the queue.
  totalTaskCount: number; // totoal number of tasks in the given state.
  taskState: TaskState;
  group?: string; // the selected group, for taskState "aggregating" only.
  columns: TableColumn[];
  renderRow: (rowProps: RowProps) => React.JSX.Element;
}

// How each action appears in the ⋯ menu (all form) and in the toolbar that
// shows while rows are selected (batch form).
const actionLabels: Record<
  TaskActionKind,
  { menu: string; tooltip: string; icon: React.JSX.Element }
> = {
  delete: { menu: "Delete All", tooltip: "Delete", icon: <DeleteIcon /> },
  archive: { menu: "Archive All", tooltip: "Archive", icon: <ArchiveIcon /> },
  run: { menu: "Run All", tooltip: "Run", icon: <PlayArrowIcon /> },
  cancel: { menu: "Cancel All", tooltip: "Cancel", icon: <CancelIcon /> },
};

export default function TasksTable(props: Props) {
  const { queue } = props;
  const { taskRowsPerPage: pageSize } = useSettings();
  const updateSettings = useUpdateSettings();
  const [page, setPage] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string>("");
  const scope: TaskActionScope = {
    qname: queue,
    state: props.taskState,
    group: props.group ?? "",
  };
  const kinds = taskActionKinds(props.taskState);
  const batchAction = useBatchTaskAction(scope);
  const allAction = useAllTasksAction(scope);

  const query = useTasksPage(
    queue,
    props.taskState,
    { page: page + 1, size: pageSize },
    props.group
  );
  const tasks = query.data?.tasks ?? [];

  // inBulkAction tells whether a running batch or all action covers taskId,
  // which disables the row's own actions.
  const inBulkAction = (taskId: string) =>
    allAction.isPending ||
    (batchAction.isPending && batchAction.variables.taskIds.includes(taskId));

  const handlePageChange = (
    event: React.MouseEvent<HTMLButtonElement> | null,
    newPage: number
  ) => {
    setPage(newPage);
  };

  const handleRowsPerPageChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    updateSettings({ taskRowsPerPage: parseInt(event.target.value, 10) });
    setPage(0);
  };

  const handleSelectAllClick = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.checked) {
      const newSelected = tasks.map((t) => t.id);
      setSelectedIds(newSelected);
    } else {
      setSelectedIds([]);
    }
  };

  const allActions = kinds.map((kind) => ({
    label: actionLabels[kind].menu,
    onClick: () => allAction.mutate({ kind }),
    disabled: allAction.isPending,
  }));

  // A successful batch action clears the selection; a failed one keeps it,
  // so the user can try again.
  const batchActions = kinds.map((kind) => ({
    tooltip: actionLabels[kind].tooltip,
    icon: actionLabels[kind].icon,
    disabled: batchAction.isPending,
    pending: batchAction.isPending && batchAction.variables.kind === kind,
    onClick: () =>
      batchAction.mutate(
        { kind, taskIds: selectedIds },
        { onSuccess: () => setSelectedIds([]) }
      ),
  }));

  if (query.isError) {
    return (
      <Alert severity="error" sx={flushAlertSx}>
        <AlertTitle>Error</AlertTitle>
        {toErrorString(query.error)}
      </Alert>
    );
  }
  // The list's first page is loading: it isn't known to be empty yet.
  if (query.isPending) {
    return null;
  }
  if (tasks.length === 0) {
    return (
      <Alert severity="info" sx={flushAlertSx}>
        <AlertTitle>Info</AlertTitle>
        {props.taskState === "aggregating" ? (
          <div>Selected group is empty.</div>
        ) : (
          <div>No {props.taskState} tasks at this time.</div>
        )}
      </Alert>
    );
  }

  const rowCount = tasks.length;
  const numSelected = selectedIds.length;
  return (
    <div>
      {!window.READ_ONLY && (
        <TableActions
          showIconButtons={numSelected > 0}
          menuPending={allAction.isPending}
          iconButtonActions={batchActions}
          menuItemActions={allActions}
        />
      )}
      <TableContainer component={Paper}>
        <Table
          stickyHeader={true}
          sx={tableSx}
          aria-label={`${props.taskState} tasks table`}
          size="small"
        >
          <TableHead>
            <TableRow>
              {!window.READ_ONLY && (
                <TableCell padding="checkbox" sx={headerCellSx}>
                  <IconButton>
                    <Checkbox
                      color="secondary"
                      indeterminate={numSelected > 0 && numSelected < rowCount}
                      checked={rowCount > 0 && numSelected === rowCount}
                      onChange={handleSelectAllClick}
                      slotProps={{
                        input: {
                          "aria-label": "select all tasks shown in the table",
                        },
                      }}
                    />
                  </IconButton>
                </TableCell>
              )}
              {props.columns
                .filter((col) => {
                  // Filter out actions column in readonly mode.
                  return !window.READ_ONLY || col.key !== "actions";
                })
                .map((col) => (
                  <TableCell
                    key={col.label}
                    align={col.align}
                    sx={headerCellSx}
                  >
                    {col.label}
                  </TableCell>
                ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                scope={scope}
                inBulkAction={inBulkAction(task.id)}
                isSelected={selectedIds.includes(task.id)}
                onSelectChange={(checked: boolean) => {
                  if (checked) {
                    setSelectedIds(selectedIds.concat(task.id));
                  } else {
                    setSelectedIds(selectedIds.filter((id) => id !== task.id));
                  }
                }}
                onActionCellEnter={() => setActiveTaskId(task.id)}
                onActionCellLeave={() => setActiveTaskId("")}
                showActions={activeTaskId === task.id}
                renderRow={props.renderRow}
              />
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TablePagination
                rowsPerPageOptions={rowsPerPageOptions}
                colSpan={props.columns.length + 1}
                count={props.totalTaskCount}
                rowsPerPage={pageSize}
                page={page}
                labelDisplayedRows={labelDisplayedRows}
                slotProps={{
                  select: {
                    inputProps: { "aria-label": "rows per page" },
                    native: true,
                  },
                }}
                onPageChange={handlePageChange}
                onRowsPerPageChange={handleRowsPerPageChange}
                ActionsComponent={TablePaginationActions}
                sx={{ border: "none" }}
              />
            </TableRow>
          </TableFooter>
        </Table>
      </TableContainer>
    </div>
  );
}

interface TaskRowProps
  extends Omit<
    RowProps,
    | "actionPending"
    | "onRunClick"
    | "onDeleteClick"
    | "onArchiveClick"
    | "onCancelClick"
  > {
  scope: TaskActionScope;
  inBulkAction: boolean; // a running batch or all action covers this task.
  renderRow: (rowProps: RowProps) => React.JSX.Element;
}

// TaskRow owns the row's single-task action, so each row tracks its own
// pending state.
function TaskRow({ scope, inBulkAction, renderRow, ...rest }: TaskRowProps) {
  const action = useTaskAction(scope, rest.task.id);
  const kinds = taskActionKinds(scope.state);
  const onClick = (kind: TaskActionKind) =>
    kinds.includes(kind) ? () => action.mutate({ kind }) : undefined;
  return renderRow({
    ...rest,
    actionPending: action.isPending || inBulkAction,
    onRunClick: onClick("run"),
    onDeleteClick: onClick("delete"),
    onArchiveClick: onClick("archive"),
    onCancelClick: onClick("cancel"),
  });
}

// RowActionProgress is what a row's action cell shows while an action on the
// task runs (#24), in place of its buttons and of the ⋯ button. 20px plus 3px
// of margin on each side is the size of a small IconButton, so the row keeps
// its height.
export function RowActionProgress() {
  return (
    <CircularProgress
      size={20}
      aria-label="Action in progress"
      sx={{ m: "3px", verticalAlign: "middle" }}
    />
  );
}

export interface RowProps {
  task: TaskInfo;
  isSelected: boolean;
  onSelectChange: (checked: boolean) => void;
  onRunClick?: () => void;
  onDeleteClick?: () => void;
  onArchiveClick?: () => void;
  onCancelClick?: () => void;
  // An action on this task is running, from the request until the list has
  // refetched: the row shows RowActionProgress in place of its action
  // buttons. For an active task, whose only action is cancel, the status
  // reads "Canceling".
  actionPending: boolean;
  showActions: boolean;
  onActionCellEnter: () => void;
  onActionCellLeave: () => void;
}

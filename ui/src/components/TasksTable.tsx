import React, { useState, useCallback } from "react";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell, { tableCellClasses } from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow, { tableRowClasses } from "@mui/material/TableRow";
import TableFooter from "@mui/material/TableFooter";
import TablePagination, {
  LabelDisplayedRowsArgs,
} from "@mui/material/TablePagination";
import Paper from "@mui/material/Paper";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import Alert, { AlertColor } from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import { alpha, darken, lighten, SxProps, Theme } from "@mui/material/styles";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import DeleteIcon from "@mui/icons-material/Delete";
import ArchiveIcon from "@mui/icons-material/Archive";
import CancelIcon from "@mui/icons-material/Cancel";
import TablePaginationActions, {
  rowsPerPageOptions,
} from "./TablePaginationActions";
import TableActions from "./TableActions";
import { usePolling } from "../hooks";
import { TaskInfoExtended } from "../reducers/tasksReducer";
import { TableColumn } from "../types/table";
import { PaginationOptions } from "../api";
import { TaskState } from "../types/taskState";
import { isDarkTheme } from "../theme";

// MUI v4's small table cells had 24px of right padding (16px on the last
// cell); the new MUI uses 16px on both sides. Checkbox cells and the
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

// MUI v4's range label; the new default uses an en dash and locale number
// formatting.
const labelDisplayedRows = ({ from, to, count }: LabelDisplayedRowsArgs) =>
  `${from}-${to} of ${count !== -1 ? count : `more than ${to}`}`;

// Sticky header cells default to background.default.
const headerCellSx: SxProps<Theme> = { bgcolor: "background.paper" };

// MUI v4's standard Alert took its colours from palette[severity].main, the
// new one takes them from .light. The alert sits flush under the table
// header, so its top corners are square.
export function alertSx(severity: AlertColor): SxProps<Theme> {
  return (theme: Theme) => {
    const main = theme.palette[severity].main;
    const dark = isDarkTheme(theme);
    return {
      color: dark ? lighten(main, 0.6) : darken(main, 0.6),
      bgcolor: dark ? darken(main, 0.9) : lighten(main, 0.9),
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,
    };
  };
}

// A count in a small rounded badge: task counts in the state chips, group
// sizes in the group selector.
export const countBadgeSx = (theme: Theme) => ({
  fontSize: "12px",
  color: "text.secondary",
  bgcolor: isDarkTheme(theme) ? "grey.A400" : "background.default",
  textAlign: "center",
  padding: "3px 6px",
  borderRadius: "10px",
});

interface Props {
  queue: string; // name of the queue.
  totalTaskCount: number; // totoal number of tasks in the given state.
  taskState: TaskState;
  loading: boolean;
  error: string;
  tasks: TaskInfoExtended[];
  batchActionPending: boolean;
  allActionPending: boolean;
  pollInterval: number;
  pageSize: number;
  columns: TableColumn[];

  // actions
  listTasks: (qname: string, pgn: PaginationOptions) => void;
  batchDeleteTasks?: (qname: string, taskIds: string[]) => Promise<void>;
  batchRunTasks?: (qname: string, taskIds: string[]) => Promise<void>;
  batchArchiveTasks?: (qname: string, taskIds: string[]) => Promise<void>;
  batchCancelTasks?: (qname: string, taskIds: string[]) => Promise<void>;
  deleteAllTasks?: (qname: string) => Promise<void>;
  runAllTasks?: (qname: string) => Promise<void>;
  archiveAllTasks?: (qname: string) => Promise<void>;
  cancelAllTasks?: (qname: string) => Promise<void>;
  deleteTask?: (qname: string, taskId: string) => Promise<void>;
  runTask?: (qname: string, taskId: string) => Promise<void>;
  archiveTask?: (qname: string, taskId: string) => Promise<void>;
  cancelTask?: (qname: string, taskId: string) => Promise<void>;
  taskRowsPerPageChange: (n: number) => void;

  renderRow: (rowProps: RowProps) => React.JSX.Element;
}

export default function TasksTable(props: Props) {
  const { pollInterval, listTasks, queue, pageSize } = props;
  const [page, setPage] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string>("");

  const handlePageChange = (
    event: React.MouseEvent<HTMLButtonElement> | null,
    newPage: number
  ) => {
    setPage(newPage);
  };

  const handleRowsPerPageChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    props.taskRowsPerPageChange(parseInt(event.target.value, 10));
    setPage(0);
  };

  const handleSelectAllClick = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.checked) {
      const newSelected = props.tasks.map((t) => t.id);
      setSelectedIds(newSelected);
    } else {
      setSelectedIds([]);
    }
  };

  function createAllActionHandler(action: (qname: string) => Promise<void>) {
    return () => action(queue);
  }

  function createBatchActionHandler(
    action: (qname: string, taskIds: string[]) => Promise<void>
  ) {
    return () => action(queue, selectedIds).then(() => setSelectedIds([]));
  }

  function createSingleActionHandler(
    action: (qname: string, taskId: string) => Promise<void>,
    taskId: string
  ) {
    return () => action(queue, taskId);
  }

  let allActions = [];
  if (props.deleteAllTasks) {
    allActions.push({
      label: "Delete All",
      onClick: createAllActionHandler(props.deleteAllTasks),
      disabled: props.allActionPending,
    });
  }
  if (props.archiveAllTasks) {
    allActions.push({
      label: "Archive All",
      onClick: createAllActionHandler(props.archiveAllTasks),
      disabled: props.allActionPending,
    });
  }
  if (props.runAllTasks) {
    allActions.push({
      label: "Run All",
      onClick: createAllActionHandler(props.runAllTasks),
      disabled: props.allActionPending,
    });
  }
  if (props.cancelAllTasks) {
    allActions.push({
      label: "Cancel All",
      onClick: createAllActionHandler(props.cancelAllTasks),
      disabled: props.allActionPending,
    });
  }

  let batchActions = [];
  if (props.batchDeleteTasks) {
    batchActions.push({
      tooltip: "Delete",
      icon: <DeleteIcon />,
      disabled: props.batchActionPending,
      onClick: createBatchActionHandler(props.batchDeleteTasks),
    });
  }
  if (props.batchArchiveTasks) {
    batchActions.push({
      tooltip: "Archive",
      icon: <ArchiveIcon />,
      disabled: props.batchActionPending,
      onClick: createBatchActionHandler(props.batchArchiveTasks),
    });
  }
  if (props.batchRunTasks) {
    batchActions.push({
      tooltip: "Run",
      icon: <PlayArrowIcon />,
      disabled: props.batchActionPending,
      onClick: createBatchActionHandler(props.batchRunTasks),
    });
  }
  if (props.batchCancelTasks) {
    batchActions.push({
      tooltip: "Cancel",
      icon: <CancelIcon />,
      disabled: props.batchActionPending,
      onClick: createBatchActionHandler(props.batchCancelTasks),
    });
  }

  const fetchData = useCallback(() => {
    const pageOpts = { page: page + 1, size: pageSize };
    listTasks(queue, pageOpts);
  }, [page, pageSize, queue, listTasks]);

  usePolling(fetchData, pollInterval);

  if (props.error.length > 0) {
    return (
      <Alert severity="error" sx={alertSx("error")}>
        <AlertTitle>Error</AlertTitle>
        {props.error}
      </Alert>
    );
  }
  if (props.tasks.length === 0) {
    return (
      <Alert severity="info" sx={alertSx("info")}>
        <AlertTitle>Info</AlertTitle>
        {props.taskState === "aggregating" ? (
          <div>Selected group is empty.</div>
        ) : (
          <div>No {props.taskState} tasks at this time.</div>
        )}
      </Alert>
    );
  }

  const rowCount = props.tasks.length;
  const numSelected = selectedIds.length;
  return (
    <div>
      {!window.READ_ONLY && (
        <TableActions
          showIconButtons={numSelected > 0}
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
            {props.tasks.map((task) => (
              // The key can't travel inside rowProps: React 19 warns when a
              // props object holding "key" is spread into JSX.
              <React.Fragment key={task.id}>
                {props.renderRow({
                  task: task,
                  allActionPending: props.allActionPending,
                  isSelected: selectedIds.includes(task.id),
                  onSelectChange: (checked: boolean) => {
                    if (checked) {
                      setSelectedIds(selectedIds.concat(task.id));
                    } else {
                      setSelectedIds(
                        selectedIds.filter((id) => id !== task.id)
                      );
                    }
                  },
                  onRunClick: props.runTask
                    ? createSingleActionHandler(props.runTask, task.id)
                    : undefined,
                  onDeleteClick: props.deleteTask
                    ? createSingleActionHandler(props.deleteTask, task.id)
                    : undefined,
                  onArchiveClick: props.archiveTask
                    ? createSingleActionHandler(props.archiveTask, task.id)
                    : undefined,
                  onCancelClick: props.cancelTask
                    ? createSingleActionHandler(props.cancelTask, task.id)
                    : undefined,
                  onActionCellEnter: () => setActiveTaskId(task.id),
                  onActionCellLeave: () => setActiveTaskId(""),
                  showActions: activeTaskId === task.id,
                })}
              </React.Fragment>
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

// Class name of the "copy full ID" button in a row's ID cell. The row's
// styles hide the button until the row is hovered.
export const copyButtonClass = "TaskRow-copyButton";

// Styles shared by the rows of every task table (see each table's Row).
export const rowSx: Record<
  "root" | "actionCell" | "actionButton" | "smallButton" | "idCell" | "idGroup",
  SxProps<Theme>
> = {
  root: (theme: Theme) => ({
    cursor: "pointer",
    [`& .${copyButtonClass}`]: {
      display: "none",
    },
    "&:hover": {
      boxShadow: theme.shadows[2],
      [`& .${copyButtonClass}`]: {
        display: "inline-block",
      },
    },
    [`&:hover .${tableCellClasses.root}`]: {
      borderBottomColor: theme.palette.background.paper,
    },
    // MUI v4 shaded a selected row with the secondary colour, the new MUI
    // uses the primary one.
    [`&.${tableRowClasses.selected}, &.${tableRowClasses.selected}:hover`]: {
      backgroundColor: alpha(
        theme.palette.secondary.main,
        theme.palette.action.selectedOpacity
      ),
    },
  }),
  actionCell: { width: "140px" },
  // v4's small IconButton had 3px of padding, the new one has 5px.
  actionButton: { mx: "3px", p: "3px" },
  smallButton: { p: "3px" },
  idCell: { width: "200px" },
  idGroup: { display: "flex", alignItems: "center" },
};

export interface RowProps {
  task: TaskInfoExtended;
  isSelected: boolean;
  onSelectChange: (checked: boolean) => void;
  onRunClick?: () => void;
  onDeleteClick?: () => void;
  onArchiveClick?: () => void;
  onCancelClick?: () => void;
  allActionPending: boolean;
  showActions: boolean;
  onActionCellEnter: () => void;
  onActionCellLeave: () => void;
}

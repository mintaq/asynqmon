import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import CancelIcon from "@mui/icons-material/Cancel";
import FileCopyOutlinedIcon from "@mui/icons-material/FileCopyOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import React from "react";
import { useNavigate } from "react-router";
import { taskDetailsPath } from "../paths";
import { TableColumn } from "../types/table";
import { durationBefore, prettifyPayload, timeAgo, uuidPrefix } from "../utils";
import SyntaxHighlighter from "./SyntaxHighlighter";
import TasksTable, { RowActionProgress, RowProps } from "./TasksTable";
import { copyButtonClass, taskRowSx } from "./tableStyles";

const columns: TableColumn[] = [
  { key: "id", label: "ID", align: "left" },
  { key: "type", label: "Type", align: "left" },
  { key: "payload", label: "Payload", align: "left" },
  { key: "status", label: "Status", align: "left" },
  { key: "start-time", label: "Started", align: "left" },
  { key: "deadline", label: "Deadline", align: "left" },
  { key: "actions", label: "Actions", align: "center" },
];

interface Props {
  queue: string; // name of the queue
  totalTaskCount: number; // total number of active tasks
}

function Row(props: RowProps) {
  const { task } = props;
  const navigate = useNavigate();
  return (
    <TableRow
      key={task.id}
      sx={taskRowSx.root}
      selected={props.isSelected}
      onClick={() => navigate(taskDetailsPath(task.queue, task.id))}
    >
      {!window.READ_ONLY && (
        <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
          <IconButton>
            <Checkbox
              color="secondary"
              onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                props.onSelectChange(event.target.checked)
              }
              checked={props.isSelected}
            />
          </IconButton>
        </TableCell>
      )}
      <TableCell component="th" scope="row" sx={taskRowSx.idCell}>
        <Box sx={taskRowSx.idGroup}>
          {uuidPrefix(task.id)}
          <Tooltip title="Copy full ID to clipboard">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                navigator.clipboard.writeText(task.id);
              }}
              size="small"
              className={copyButtonClass}
            >
              <FileCopyOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </TableCell>
      <TableCell>{task.type}</TableCell>
      <TableCell>
        <SyntaxHighlighter
          language="json"
          customStyle={{ margin: 0, maxWidth: 400 }}
        >
          {prettifyPayload(task.payload)}
        </SyntaxHighlighter>
      </TableCell>
      <TableCell>
        {/* Cancel is the only action on an active task. */}
        {props.actionPending
          ? "Canceling"
          : task.is_orphaned
          ? "Orphaned"
          : "Running"}
      </TableCell>
      <TableCell>
        {task.is_orphaned
          ? "-"
          : task.start_time === "-"
          ? "just now"
          : timeAgo(task.start_time)}
      </TableCell>
      <TableCell>
        {task.deadline === "-" ? "-" : durationBefore(task.deadline)}
      </TableCell>
      {!window.READ_ONLY && (
        <TableCell
          align="center"
          onMouseEnter={props.onActionCellEnter}
          onMouseLeave={props.onActionCellLeave}
          onClick={(e) => e.stopPropagation()}
        >
          {props.actionPending ? (
            <RowActionProgress />
          ) : props.showActions ? (
            <React.Fragment>
              <Tooltip title="Cancel">
                <IconButton
                  onClick={props.onCancelClick}
                  disabled={task.is_orphaned}
                  size="small"
                >
                  <CancelIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </React.Fragment>
          ) : (
            <IconButton
              size="small"
              onClick={props.onActionCellEnter}
            >
              <MoreHorizIcon fontSize="small" />
            </IconButton>
          )}
        </TableCell>
      )}
    </TableRow>
  );
}

export default function ActiveTasksTable(props: Props) {
  return (
    <TasksTable
      taskState="active"
      columns={columns}
      renderRow={(rowProps: RowProps) => <Row {...rowProps} />}
      {...props}
    />
  );
}

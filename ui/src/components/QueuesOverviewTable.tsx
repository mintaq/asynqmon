import React, { useState } from "react";
import { Link } from "react-router";
import { styled } from "@mui/material/styles";
import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TableSortLabel from "@mui/material/TableSortLabel";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import PauseCircleFilledIcon from "@mui/icons-material/PauseCircleFilled";
import PlayCircleFilledIcon from "@mui/icons-material/PlayCircleFilled";
import DeleteIcon from "@mui/icons-material/Delete";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import DeleteQueueConfirmationDialog from "./DeleteQueueConfirmationDialog";
import { Queue } from "../api";
import { queueDetailsPath } from "../paths";
import { SortDirection, SortableTableColumn } from "../types/table";
import prettyBytes from "pretty-bytes";
import { percentage } from "../utils";

const fixedCellSx = {
  position: "sticky",
  zIndex: 1,
  left: 0,
  bgcolor: "background.paper",
} as const;

const QueueLink = styled(Link)(({ theme }) => ({
  textDecoration: "none",
  color: theme.palette.text.primary,
  "&:hover": {
    textDecoration: "underline",
  },
}));

interface QueueWithMetadata extends Queue {
  requestPending: boolean; // indicates pause/resume/delete request is pending for the queue.
}

interface Props {
  queues: Queue[];
  // Queues with a pause, resume or delete request in flight; their buttons
  // are disabled until it settles.
  pendingQueues: string[];
  onPauseClick: (qname: string) => void;
  onResumeClick: (qname: string) => void;
  // Called once the user confirms the delete in the dialog.
  onDeleteClick: (qname: string) => void;
}

enum SortBy {
  Queue,
  State,
  Size,
  MemoryUsage,
  Latency,
  Processed,
  Failed,
  ErrorRate,

  None, // no sort support
}

const colConfigs: SortableTableColumn<SortBy>[] = [
  { label: "Queue", key: "queue", sortBy: SortBy.Queue, align: "left" },
  { label: "State", key: "state", sortBy: SortBy.State, align: "left" },
  {
    label: "Size",
    key: "size",
    sortBy: SortBy.Size,
    align: "right",
  },
  {
    label: "Memory usage",
    key: "memory_usage",
    sortBy: SortBy.MemoryUsage,
    align: "right",
  },
  {
    label: "Latency",
    key: "latency",
    sortBy: SortBy.Latency,
    align: "right",
  },
  {
    label: "Processed",
    key: "processed",
    sortBy: SortBy.Processed,
    align: "right",
  },
  { label: "Failed", key: "failed", sortBy: SortBy.Failed, align: "right" },
  {
    label: "Error rate",
    key: "error_rate",
    sortBy: SortBy.ErrorRate,
    align: "right",
  },
  { label: "Actions", key: "actions", sortBy: SortBy.None, align: "center" },
];

// sortQueues takes a array of queues and return a sorted array.
// It returns a new array and leave the original array untouched.
function sortQueues(
  queues: QueueWithMetadata[],
  cmpFn: (first: QueueWithMetadata, second: QueueWithMetadata) => number
): QueueWithMetadata[] {
  let copy = [...queues];
  copy.sort(cmpFn);
  return copy;
}

export default function QueuesOverviewTable(props: Props) {
  const [sortBy, setSortBy] = useState<SortBy>(SortBy.Queue);
  const [sortDir, setSortDir] = useState<SortDirection>(SortDirection.Asc);
  const [queueToDelete, setQueueToDelete] = useState<QueueWithMetadata | null>(
    null
  );
  const createSortClickHandler = (sortKey: SortBy) => (e: React.MouseEvent) => {
    if (sortKey === sortBy) {
      // Toggle sort direction.
      const nextSortDir =
        sortDir === SortDirection.Asc ? SortDirection.Desc : SortDirection.Asc;
      setSortDir(nextSortDir);
    } else {
      // Change the sort key.
      setSortBy(sortKey);
    }
  };

  const cmpFunc = (q1: QueueWithMetadata, q2: QueueWithMetadata): number => {
    let isQ1Smaller: boolean;
    switch (sortBy) {
      case SortBy.Queue:
        if (q1.queue === q2.queue) return 0;
        isQ1Smaller = q1.queue < q2.queue;
        break;
      case SortBy.State:
        if (q1.paused === q2.paused) return 0;
        isQ1Smaller = !q1.paused;
        break;
      case SortBy.Size:
        if (q1.size === q2.size) return 0;
        isQ1Smaller = q1.size < q2.size;
        break;
      case SortBy.MemoryUsage:
        if (q1.memory_usage_bytes === q2.memory_usage_bytes) return 0;
        isQ1Smaller = q1.memory_usage_bytes < q2.memory_usage_bytes;
        break;
      case SortBy.Latency:
        if (q1.latency_msec === q2.latency_msec) return 0;
        isQ1Smaller = q1.latency_msec < q2.latency_msec;
        break;
      case SortBy.Processed:
        if (q1.processed === q2.processed) return 0;
        isQ1Smaller = q1.processed < q2.processed;
        break;
      case SortBy.Failed:
        if (q1.failed === q2.failed) return 0;
        isQ1Smaller = q1.failed < q2.failed;
        break;
      case SortBy.ErrorRate:
        const q1ErrorRate = q1.failed / q1.processed;
        const q2ErrorRate = q2.failed / q2.processed;
        if (q1ErrorRate === q2ErrorRate) return 0;
        isQ1Smaller = q1ErrorRate < q2ErrorRate;
        break;
      default:
        // eslint-disable-next-line no-throw-literal
        throw `Unexpected order by value: ${sortBy}`;
    }
    if (sortDir === SortDirection.Asc) {
      return isQ1Smaller ? -1 : 1;
    } else {
      return isQ1Smaller ? 1 : -1;
    }
  };

  const handleDialogClose = () => {
    setQueueToDelete(null);
  };

  return (
    <React.Fragment>
      <TableContainer>
        <Table sx={{ minWidth: 650 }} aria-label="queues overview table">
          <TableHead>
            <TableRow>
              {colConfigs
                .filter((cfg) => {
                  // Filter out actions column in readonly mode.
                  return !window.READ_ONLY || cfg.key !== "actions";
                })
                .map((cfg, i) => (
                  <TableCell
                    key={cfg.key}
                    align={cfg.align}
                    sx={i === 0 ? fixedCellSx : undefined}
                  >
                    {cfg.sortBy !== SortBy.None ? (
                      <TableSortLabel
                        active={sortBy === cfg.sortBy}
                        direction={sortDir}
                        onClick={createSortClickHandler(cfg.sortBy)}
                      >
                        {cfg.label}
                      </TableSortLabel>
                    ) : (
                      <div>{cfg.label}</div>
                    )}
                  </TableCell>
                ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {sortQueues(
              props.queues.map((q) => ({
                ...q,
                requestPending: props.pendingQueues.includes(q.queue),
              })),
              cmpFunc
            ).map((q) => (
              <Row
                key={q.queue}
                queue={q}
                onPauseClick={() => props.onPauseClick(q.queue)}
                onResumeClick={() => props.onResumeClick(q.queue)}
                onDeleteClick={() => setQueueToDelete(q)}
              />
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <DeleteQueueConfirmationDialog
        onClose={handleDialogClose}
        queue={queueToDelete}
        requestPending={
          queueToDelete !== null &&
          props.pendingQueues.includes(queueToDelete.queue)
        }
        onDeleteClick={props.onDeleteClick}
      />
    </React.Fragment>
  );
}

// The last row has no bottom border.
const rowSx = {
  "&:last-child td, &:last-child th": { borderBottomWidth: 0 },
} as const;

interface RowProps {
  queue: QueueWithMetadata;
  onPauseClick: () => void;
  onResumeClick: () => void;
  onDeleteClick: () => void;
}

function Row(props: RowProps) {
  const { queue: q } = props;
  const [showIcons, setShowIcons] = useState<boolean>(false);
  return (
    <TableRow key={q.queue} sx={rowSx}>
      <TableCell
        component="th"
        scope="row"
        sx={{ ...fixedCellSx, fontWeight: 600 }}
      >
        <QueueLink to={queueDetailsPath(q.queue)}>{q.queue}</QueueLink>
      </TableCell>
      <TableCell>
        {q.paused ? (
          <Box component="span" sx={{ color: "error.dark" }}>
            paused
          </Box>
        ) : (
          <Box component="span" sx={{ color: "success.dark" }}>
            run
          </Box>
        )}
      </TableCell>
      <TableCell align="right">{q.size}</TableCell>
      <TableCell align="right">{prettyBytes(q.memory_usage_bytes)}</TableCell>
      <TableCell align="right">{q.display_latency}</TableCell>
      <TableCell align="right">{q.processed}</TableCell>
      <TableCell align="right">{q.failed}</TableCell>
      <TableCell align="right">{percentage(q.failed, q.processed)}</TableCell>
      {!window.READ_ONLY && (
        <TableCell
          align="center"
          onMouseEnter={() => setShowIcons(true)}
          onMouseLeave={() => setShowIcons(false)}
        >
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              minWidth: "100px",
            }}
          >
            {showIcons ? (
              <React.Fragment>
                {q.paused ? (
                  <Tooltip title="Resume">
                    <IconButton
                      color="secondary"
                      onClick={props.onResumeClick}
                      disabled={q.requestPending}
                      size="small"
                    >
                      <PlayCircleFilledIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                ) : (
                  <Tooltip title="Pause">
                    <IconButton
                      color="primary"
                      onClick={props.onPauseClick}
                      disabled={q.requestPending}
                      size="small"
                    >
                      <PauseCircleFilledIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
                <Tooltip title="Delete">
                  <IconButton
                    onClick={props.onDeleteClick}
                    size="small"
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </React.Fragment>
            ) : (
              <IconButton size="small">
                <MoreHorizIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        </TableCell>
      )}
    </TableRow>
  );
}

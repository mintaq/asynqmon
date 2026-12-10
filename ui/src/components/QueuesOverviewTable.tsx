// QueuesOverviewTable is the Dashboard's main element: one dense row per
// queue (name, state distribution, size, latency, memory, today's processed
// and failed, error rate, actions) and a total row. Sortable by any column
// but the distribution, as in v0.7.2. The Dashboard holds the sort
// (useQueueTableSort), so its charts list the queues in the table's order.
import { useState } from "react";
import { Link } from "react-router";
import prettyBytes from "pretty-bytes";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell, { tableCellClasses } from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import { SxProps, Theme } from "@mui/material/styles";
import PauseCircleOutlineIcon from "@mui/icons-material/PauseCircleOutlineOutlined";
import PlayCircleOutlineIcon from "@mui/icons-material/PlayCircleOutlineOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import { Queue } from "../api";
import { queueDetailsPath } from "../paths";
import DeleteQueueConfirmationDialog from "./DeleteQueueConfirmationDialog";
import PausedBadge from "./shared/PausedBadge";
import {
  SortableHeaderCell,
  SortValues,
  TableSort,
  useTableSort,
} from "./shared/SortableTable";
import StateDistribution from "./shared/StateDistribution";
import { errorRate, formatCount } from "./queueFormat";
import { numCellSx, visuallyHiddenSx } from "./tableStyles";
import { iconSize } from "../theme";

interface Props {
  queues: Queue[];
  sort: QueueTableSort;
  // Queues with a pause, resume or delete request in flight; their buttons
  // are disabled until it settles.
  pendingQueues: string[];
  onPauseClick: (qname: string) => void;
  onResumeClick: (qname: string) => void;
  // Called once the user confirms the delete in the dialog.
  onDeleteClick: (qname: string) => void;
}

type SortKey =
  | "queue"
  | "size"
  | "latency"
  | "memory"
  | "processed"
  | "failed"
  | "errorRate";

// The value each column sorts by. A queue that processed nothing has no
// error rate and sorts below 0%.
const sortValues: SortValues<SortKey, Queue> = {
  queue: (q) => q.queue,
  size: (q) => q.size,
  latency: (q) => q.latency_msec,
  memory: (q) => q.memory_usage_bytes,
  processed: (q) => q.processed,
  failed: (q) => q.failed,
  errorRate: (q) => (q.processed ? q.failed / q.processed : -1),
};

export type QueueTableSort = TableSort<SortKey, Queue>;

// The queue table's sort, sorted by queue name at first, as in v0.7.2.
export function useQueueTableSort(): QueueTableSort {
  return useTableSort(sortValues, "queue");
}

// The columns after the distribution: numbers, right-aligned.
const numberColumns: { key: SortKey; label: string; width: number }[] = [
  { key: "size", label: "Size", width: 80 },
  { key: "latency", label: "Latency", width: 104 },
  { key: "memory", label: "Memory", width: 96 },
  { key: "processed", label: "Processed", width: 100 },
  { key: "failed", label: "Failed", width: 80 },
  { key: "errorRate", label: "Err %", width: 80 },
];

const totalNumSx = { ...numCellSx, color: "text.secondary" } as const;

const tableSx: SxProps<Theme> = {
  minWidth: 960,
  tableLayout: "fixed",
  [`& .${tableCellClasses.root}`]: { px: 1.5, py: 0, whiteSpace: "nowrap" },
  // The total row closes the table: no border under it.
  "& tbody tr:last-of-type > *": { borderBottom: 0 },
};

const iconButtonSx = {
  p: 0.5,
  color: "text.secondary",
  "&:hover": { color: "text.primary" },
} as const;

export default function QueuesOverviewTable(props: Props) {
  const { sort } = props;
  const [queueToDelete, setQueueToDelete] = useState<Queue | null>(null);
  const sorted = sort.sort(props.queues);
  const sum = (f: (q: Queue) => number) =>
    props.queues.reduce((total, q) => total + f(q), 0);
  const total = {
    size: sum((q) => q.size),
    memory: sum((q) => q.memory_usage_bytes),
    processed: sum((q) => q.processed),
    failed: sum((q) => q.failed),
  };

  return (
    <>
      <TableContainer>
        <Table aria-label="Queues" sx={tableSx}>
          <TableHead>
            <TableRow>
              <SortableHeaderCell sort={sort} sortKey="queue" sx={{ width: "24%" }}>
                Queue
              </SortableHeaderCell>
              <TableCell sx={{ width: "36%" }}>State distribution</TableCell>
              {numberColumns.map((col) => (
                <SortableHeaderCell
                  key={col.key}
                  sort={sort}
                  sortKey={col.key}
                  align="right"
                  sx={{ width: col.width }}
                >
                  {col.label}
                </SortableHeaderCell>
              ))}
              {!window.READ_ONLY && (
                <TableCell sx={{ width: 80 }}>
                  <Box component="span" sx={visuallyHiddenSx}>
                    Actions
                  </Box>
                </TableCell>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {sorted.map((q) => (
              <QueueRow
                key={q.queue}
                queue={q}
                requestPending={props.pendingQueues.includes(q.queue)}
                onPauseClick={() => props.onPauseClick(q.queue)}
                onResumeClick={() => props.onResumeClick(q.queue)}
                onDeleteClick={() => setQueueToDelete(q)}
              />
            ))}
            <TableRow>
              <TableCell
                component="th"
                scope="row"
                sx={{ typography: "caption", color: "text.secondary" }}
              >
                Total
              </TableCell>
              <TableCell />
              <TableCell sx={{ ...numCellSx, fontWeight: 500 }}>
                {formatCount(total.size)}
              </TableCell>
              <TableCell />
              <TableCell sx={totalNumSx}>{prettyBytes(total.memory)}</TableCell>
              <TableCell sx={totalNumSx}>
                {formatCount(total.processed)}
              </TableCell>
              <TableCell sx={totalNumSx}>{formatCount(total.failed)}</TableCell>
              <TableCell sx={totalNumSx}>
                {errorRate(total.failed, total.processed)}
              </TableCell>
              {!window.READ_ONLY && <TableCell />}
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
      <DeleteQueueConfirmationDialog
        onClose={() => setQueueToDelete(null)}
        queue={queueToDelete}
        requestPending={
          queueToDelete !== null &&
          props.pendingQueues.includes(queueToDelete.queue)
        }
        onDeleteClick={props.onDeleteClick}
      />
    </>
  );
}

interface QueueRowProps {
  queue: Queue;
  requestPending: boolean;
  onPauseClick: () => void;
  onResumeClick: () => void;
  onDeleteClick: () => void;
}

function QueueRow({
  queue: q,
  requestPending,
  onPauseClick,
  onResumeClick,
  onDeleteClick,
}: QueueRowProps) {
  return (
    <TableRow sx={{ "&:hover": { bgcolor: "background.sunken" } }}>
      <TableCell component="th" scope="row">
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Box
            component={Link}
            to={queueDetailsPath(q.queue)}
            sx={{
              typography: "mono",
              fontWeight: 500,
              color: "text.primary",
              textDecoration: "none",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              "&:hover": { color: "primary.main", textDecoration: "underline" },
            }}
          >
            {q.queue}
          </Box>
          {q.paused && <PausedBadge />}
        </Box>
      </TableCell>
      <TableCell>
        <StateDistribution queue={q} />
      </TableCell>
      <TableCell sx={{ ...numCellSx, fontWeight: 500 }}>
        {formatCount(q.size)}
      </TableCell>
      <TableCell sx={{ ...numCellSx, color: "text.secondary" }}>
        {q.display_latency}
      </TableCell>
      <TableCell sx={{ ...numCellSx, color: "text.secondary" }}>
        {prettyBytes(q.memory_usage_bytes)}
      </TableCell>
      <TableCell sx={numCellSx}>{formatCount(q.processed)}</TableCell>
      <TableCell
        sx={{ ...numCellSx, color: q.failed ? "error.main" : "text.secondary" }}
      >
        {formatCount(q.failed)}
      </TableCell>
      <TableCell sx={{ ...numCellSx, color: "text.secondary" }}>
        {errorRate(q.failed, q.processed)}
      </TableCell>
      {!window.READ_ONLY && (
        <TableCell align="right">
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 0.25 }}>
            {q.paused ? (
              <Tooltip title="Resume">
                <span>
                  <IconButton
                    size="small"
                    aria-label={`Resume queue ${q.queue}`}
                    onClick={onResumeClick}
                    disabled={requestPending}
                    sx={iconButtonSx}
                  >
                    <PlayCircleOutlineIcon sx={{ fontSize: iconSize("md") }} />
                  </IconButton>
                </span>
              </Tooltip>
            ) : (
              <Tooltip title="Pause">
                <span>
                  <IconButton
                    size="small"
                    aria-label={`Pause queue ${q.queue}`}
                    onClick={onPauseClick}
                    disabled={requestPending}
                    sx={iconButtonSx}
                  >
                    <PauseCircleOutlineIcon sx={{ fontSize: iconSize("md") }} />
                  </IconButton>
                </span>
              </Tooltip>
            )}
            <Tooltip title="Delete">
              <span>
                <IconButton
                  size="small"
                  aria-label={`Delete queue ${q.queue}`}
                  onClick={onDeleteClick}
                  disabled={requestPending}
                  sx={{ ...iconButtonSx, "&:hover": { color: "error.main" } }}
                >
                  <DeleteOutlineIcon sx={{ fontSize: iconSize("md") }} />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        </TableCell>
      )}
    </TableRow>
  );
}

// QueuesOverviewTable is the Dashboard's main element: one dense row per
// queue (name, state distribution, size, latency, memory, today's processed
// and failed, error rate, actions) and a total row. Sortable by any column
// but the distribution, as in v0.7.2.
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
import TableSortLabel from "@mui/material/TableSortLabel";
import Tooltip from "@mui/material/Tooltip";
import { SxProps, Theme } from "@mui/material/styles";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import PauseCircleOutlineIcon from "@mui/icons-material/PauseCircleOutlineOutlined";
import PlayCircleOutlineIcon from "@mui/icons-material/PlayCircleOutlineOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import { Queue } from "../api";
import { queueDetailsPath } from "../paths";
import { SortDirection } from "../types/table";
import DeleteQueueConfirmationDialog from "./DeleteQueueConfirmationDialog";
import StateDistribution from "./shared/StateDistribution";
import { errorRate, formatCount } from "./queueFormat";
import { iconSize, microFontSize } from "../theme";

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
const sortValue: Record<SortKey, (q: Queue) => number | string> = {
  queue: (q) => q.queue,
  size: (q) => q.size,
  latency: (q) => q.latency_msec,
  memory: (q) => q.memory_usage_bytes,
  processed: (q) => q.processed,
  failed: (q) => q.failed,
  errorRate: (q) => (q.processed ? q.failed / q.processed : -1),
};

function compareBy(key: SortKey, dir: SortDirection) {
  return (q1: Queue, q2: Queue) => {
    const a = sortValue[key](q1);
    const b = sortValue[key](q2);
    const cmp = a < b ? -1 : a > b ? 1 : 0;
    return dir === SortDirection.Asc ? cmp : -cmp;
  };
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

// A number cell: mono, right-aligned so the digits line up (as numCellSx in
// tableStyles.ts, as an object so a cell can add its colour).
const numSx = {
  typography: "mono",
  textAlign: "right",
  fontVariantNumeric: "tabular-nums",
} as const;

const totalNumSx = { ...numSx, color: "text.secondary" } as const;

const visuallyHiddenSx = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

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
  // v0.7.2's sort: by queue name at first; clicking the sorted column flips
  // the direction, clicking another sorts by it in the same direction.
  const [sortBy, setSortBy] = useState<SortKey>("queue");
  const [sortDir, setSortDir] = useState<SortDirection>(SortDirection.Asc);
  const [queueToDelete, setQueueToDelete] = useState<Queue | null>(null);

  const sortClick = (key: SortKey) => () => {
    if (key === sortBy) {
      setSortDir(
        sortDir === SortDirection.Asc ? SortDirection.Desc : SortDirection.Asc
      );
    } else {
      setSortBy(key);
    }
  };
  const sortHeader = (key: SortKey, label: string) => (
    <TableSortLabel
      active={sortBy === key}
      direction={sortBy === key ? sortDir : SortDirection.Asc}
      onClick={sortClick(key)}
      IconComponent={KeyboardArrowDownIcon}
      // Only the sorted column shows its arrow, so no header wraps.
      hideSortIcon
    >
      {label}
    </TableSortLabel>
  );

  const sorted = [...props.queues].sort(compareBy(sortBy, sortDir));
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
              <TableCell
                sortDirection={sortBy === "queue" ? sortDir : false}
                sx={{ width: "24%" }}
              >
                {sortHeader("queue", "Queue")}
              </TableCell>
              <TableCell sx={{ width: "36%" }}>State distribution</TableCell>
              {numberColumns.map((col) => (
                <TableCell
                  key={col.key}
                  align="right"
                  sortDirection={sortBy === col.key ? sortDir : false}
                  sx={{ width: col.width }}
                >
                  {sortHeader(col.key, col.label)}
                </TableCell>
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
              <TableCell sx={{ ...numSx, fontWeight: 500 }}>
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

// PausedBadge marks a paused queue next to its name.
function PausedBadge() {
  return (
    <Box
      component="span"
      sx={(theme) => ({
        display: "inline-flex",
        alignItems: "center",
        flexShrink: 0,
        height: 18,
        px: 0.75,
        borderRadius: `${theme.shell.radius.chip}px`,
        border: 1,
        borderColor: "borderStrong",
        color: "text.secondary",
        fontFamily: theme.typography.fontFamily,
        fontSize: microFontSize,
        fontWeight: 600,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        lineHeight: 1,
      })}
    >
      Paused
    </Box>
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
              fontSize: (theme) => theme.typography.body1.fontSize,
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
      <TableCell sx={{ ...numSx, fontWeight: 500 }}>
        {formatCount(q.size)}
      </TableCell>
      <TableCell sx={{ ...numSx, color: "text.secondary" }}>
        {q.display_latency}
      </TableCell>
      <TableCell sx={{ ...numSx, color: "text.secondary" }}>
        {prettyBytes(q.memory_usage_bytes)}
      </TableCell>
      <TableCell sx={numSx}>{formatCount(q.processed)}</TableCell>
      <TableCell
        sx={{ ...numSx, color: q.failed ? "error.main" : "text.secondary" }}
      >
        {formatCount(q.failed)}
      </TableCell>
      <TableCell sx={{ ...numSx, color: "text.secondary" }}>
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

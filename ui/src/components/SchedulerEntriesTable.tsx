import React, { useState } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TableSortLabel from "@mui/material/TableSortLabel";
import Modal from "@mui/material/Modal";
import Typography from "@mui/material/Typography";
import Tooltip from "@mui/material/Tooltip";
import HistoryIcon from "@mui/icons-material/History";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import { SortDirection, SortableTableColumn } from "../types/table";
import SyntaxHighlighter from "./SyntaxHighlighter";
import { SchedulerEntry } from "../api";
import { timeAgo, durationBefore, prettifyPayload } from "../utils";
import SchedulerEnqueueEventsTable from "./SchedulerEnqueueEventsTable";

// Rows have no bottom border. Naming the cell elements makes the rule more
// specific than TableCell's own border.
const rowSx = { "& > td, & > th": { borderBottom: "unset" } } as const;

const fixedCellSx = {
  position: "sticky",
  zIndex: 1,
  left: 0,
  bgcolor: "background.paper",
} as const;

enum SortBy {
  EntryId,
  Spec,
  Type,
  Payload,
  Options,
  NextEnqueue,
  PrevEnqueue,

  None,
}

const colConfigs: SortableTableColumn<SortBy>[] = [
  {
    label: "Entry ID",
    key: "entry_id",
    sortBy: SortBy.EntryId,
    align: "left",
  },
  {
    label: "Spec",
    key: "spec",
    sortBy: SortBy.Spec,
    align: "left",
  },
  {
    label: "Type",
    key: "type",
    sortBy: SortBy.Type,
    align: "left",
  },
  {
    label: "Payload",
    key: "task_payload",
    sortBy: SortBy.Payload,
    align: "left",
  },
  {
    label: "Options",
    key: "options",
    sortBy: SortBy.Options,
    align: "left",
  },
  {
    label: "Next Enqueue",
    key: "next_enqueue",
    sortBy: SortBy.NextEnqueue,
    align: "left",
  },
  {
    label: "Prev Enqueue",
    key: "prev_enqueue",
    sortBy: SortBy.PrevEnqueue,
    align: "left",
  },
  {
    label: "",
    key: "show_history",
    sortBy: SortBy.None,
    align: "left",
  },
];

// sortEntries takes a array of entries and return a sorted array.
// It returns a new array and leave the original array untouched.
function sortEntries(
  entries: SchedulerEntry[],
  cmpFn: (first: SchedulerEntry, second: SchedulerEntry) => number
): SchedulerEntry[] {
  let copy = [...entries];
  copy.sort(cmpFn);
  return copy;
}

interface Props {
  entries: SchedulerEntry[];
}

export default function SchedulerEntriesTable(props: Props) {
  const [sortBy, setSortBy] = useState<SortBy>(SortBy.EntryId);
  const [sortDir, setSortDir] = useState<SortDirection>(SortDirection.Asc);
  const [activeEntryId, setActiveEntryId] = useState<string>("");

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

  const cmpFunc = (e1: SchedulerEntry, e2: SchedulerEntry): number => {
    let isE1Smaller: boolean;
    switch (sortBy) {
      case SortBy.EntryId:
        if (e1.id === e2.id) return 0;
        isE1Smaller = e1.id < e2.id;
        break;
      case SortBy.Spec:
        if (e1.spec === e2.spec) return 0;
        isE1Smaller = e1.spec < e2.spec;
        break;
      case SortBy.Type:
        if (e1.task_type === e2.task_type) return 0;
        isE1Smaller = e1.task_type < e2.task_type;
        break;
      case SortBy.Payload:
        if (e1.task_payload === e2.task_payload) return 0;
        isE1Smaller = e1.task_payload < e2.task_payload;
        break;
      case SortBy.Options:
        if (e1.options === e2.options) return 0;
        isE1Smaller = e1.options < e2.options;
        break;
      case SortBy.NextEnqueue:
        if (e1.next_enqueue_at === e2.next_enqueue_at) return 0;
        isE1Smaller = e1.next_enqueue_at < e2.next_enqueue_at;
        break;
      case SortBy.PrevEnqueue:
        const e1PrevEnqueueAt = e1.prev_enqueue_at || "";
        const e2PrevEnqueueAt = e2.prev_enqueue_at || "";
        if (e1PrevEnqueueAt === e2PrevEnqueueAt) return 0;
        isE1Smaller = e1PrevEnqueueAt < e2PrevEnqueueAt;
        break;
      default:
        // eslint-disable-next-line no-throw-literal
        throw `Unexpected order by value: ${sortBy}`;
    }
    if (sortDir === SortDirection.Asc) {
      return isE1Smaller ? -1 : 1;
    } else {
      return isE1Smaller ? 1 : -1;
    }
  };

  if (props.entries.length === 0) {
    return (
      <Alert severity="info">
        <AlertTitle>Info</AlertTitle>
        No entries found at this time.
      </Alert>
    );
  }

  return (
    <>
      <TableContainer>
        <Table sx={{ minWidth: 650 }} aria-label="scheduler entries table">
          <TableHead>
            <TableRow>
              {colConfigs.map((cfg, i) => (
                <TableCell
                  key={cfg.key}
                  align={cfg.align}
                  sx={i === 0 ? fixedCellSx : undefined}
                >
                  <TableSortLabel
                    active={cfg.sortBy === sortBy}
                    direction={sortDir}
                    onClick={createSortClickHandler(cfg.sortBy)}
                  >
                    {cfg.label}
                  </TableSortLabel>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {sortEntries(props.entries, cmpFunc).map((entry, idx) => (
              <Row
                key={entry.id}
                entry={entry}
                isLastRow={idx === props.entries.length - 1}
                onShowHistoryClick={() => setActiveEntryId(entry.id)}
              />
            ))}
          </TableBody>
        </Table>
        <Modal
          open={activeEntryId !== ""}
          onClose={() => setActiveEntryId("")}
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Box
            sx={{
              bgcolor: "background.paper",
              p: 2,
              width: "540px",
              outline: "none",
              borderRadius: 1,
            }}
          >
            <Typography variant="h6" gutterBottom color="textPrimary">
              Recent History
            </Typography>
            <SchedulerEnqueueEventsTable entryId={activeEntryId} />
          </Box>
        </Modal>
      </TableContainer>
    </>
  );
}

interface RowProps {
  entry: SchedulerEntry;
  isLastRow: boolean;
  onShowHistoryClick: () => void;
}

function Row(props: RowProps) {
  const { entry, isLastRow } = props;
  const cellSx = isLastRow ? { border: "none" } : undefined;
  return (
    <TableRow sx={rowSx}>
      <TableCell component="th" scope="row" sx={cellSx}>
        {entry.id}
      </TableCell>
      <TableCell sx={cellSx}>{entry.spec}</TableCell>
      <TableCell sx={cellSx}>{entry.task_type}</TableCell>
      <TableCell sx={cellSx}>
        <SyntaxHighlighter language="json">
          {prettifyPayload(entry.task_payload)}
        </SyntaxHighlighter>
      </TableCell>
      <TableCell sx={cellSx}>
        <SyntaxHighlighter language="go">
          {entry.options.length > 0 ? entry.options.join(", ") : "No options"}
        </SyntaxHighlighter>
      </TableCell>
      <TableCell sx={cellSx}>{durationBefore(entry.next_enqueue_at)}</TableCell>
      <TableCell sx={cellSx}>
        {entry.prev_enqueue_at ? timeAgo(entry.prev_enqueue_at) : "N/A"}
      </TableCell>
      <TableCell>
        <Tooltip title="See History">
          <IconButton
            aria-label="expand row"
            size="small"
            sx={{ p: "3px" }} // MUI v4's small padding
            onClick={props.onShowHistoryClick}
          >
            <HistoryIcon />
          </IconButton>
        </Tooltip>
      </TableCell>
    </TableRow>
  );
}

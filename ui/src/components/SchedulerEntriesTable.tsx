// The scheduler entries, soonest next enqueue first, or sorted by any
// other column as in v0.7.2. A row opens in place to
// the entry's definition and its enqueue history; which entry is open is the
// caller's (SchedulersView keeps it in ?entry=).
import { Fragment, MouseEvent, ReactNode } from "react";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import { SchedulerEntry } from "../api";
import { describeCronSpec } from "../cronSpec";
import {
  durationBefore,
  localTime,
  prettifyPayload,
  timeAgo,
  uuidPrefix,
} from "../utils";
import { Panel } from "./shared/Panel";
import Mono from "./shared/Mono";
import SchedulerEnqueueEventsTable from "./SchedulerEnqueueEventsTable";
import {
  ExpandedRow,
  ExpandToggle,
  SectionLabel,
  expandableRowSx,
  toggleCellSx,
} from "./shared/ExpandableRow";
import { MessageRow } from "./shared/Message";
import {
  SortableHeaderCell,
  SortValues,
  useTableSort,
} from "./shared/SortableTable";

const COLUMNS = 8;

// A spec runs in the scheduler's time zone; a date and time the UI writes
// out is in the browser's.
const CRON_TIME_HINT = "cron time: the scheduler's time zone";

const monoCellSx = { typography: "mono", whiteSpace: "nowrap" } as const;
const mutedMonoCellSx = { ...monoCellSx, color: "text.secondary" } as const;
const ellipsisCellSx = {
  ...mutedMonoCellSx,
  maxWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
} as const;

export function sortByNextEnqueue(entries: SchedulerEntry[]): SchedulerEntry[] {
  return [...entries].sort(
    (e1, e2) =>
      Date.parse(e1.next_enqueue_at) - Date.parse(e2.next_enqueue_at) ||
      e1.id.localeCompare(e2.id)
  );
}

type SortKey =
  | "id"
  | "spec"
  | "type"
  | "payload"
  | "options"
  | "next"
  | "prev";

// The value each column sorts by. An entry never enqueued sorts before any
// previous enqueue time.
const sortValues: SortValues<SortKey, SchedulerEntry> = {
  id: (e) => e.id,
  spec: (e) => e.spec,
  type: (e) => e.task_type,
  payload: (e) => e.task_payload,
  options: (e) => e.options.join(", "),
  next: (e) => Date.parse(e.next_enqueue_at),
  prev: (e) => (e.prev_enqueue_at ? Date.parse(e.prev_enqueue_at) : -1),
};

// TimeTag is the small "cron time" or "local" label after a time.
function TimeTag({ children }: { children: ReactNode }) {
  return (
    <Box
      component="span"
      sx={(theme) => ({
        typography: "caption",
        color: "text.secondary",
        border: 1,
        borderColor: "divider",
        borderRadius: `${theme.shell.radius.chip}px`,
        px: 0.5,
        ml: 0.75,
        whiteSpace: "nowrap",
      })}
    >
      {children}
    </Box>
  );
}

// SpecWords is a spec's description in words, after the spec.
function SpecWords({ spec }: { spec: string }) {
  const words = describeCronSpec(spec);
  if (!words) return null;
  return (
    <Box
      component="span"
      sx={{ typography: "caption", color: "text.secondary", ml: 1 }}
    >
      {words}
    </Box>
  );
}

function Definition({ entry }: { entry: SchedulerEntry }) {
  const fields: [string, ReactNode][] = [
    ["Entry ID", <Mono>{entry.id}</Mono>],
    [
      "Spec",
      <>
        <Mono>{entry.spec}</Mono>
        <SpecWords spec={entry.spec} />
        <TimeTag>cron time</TimeTag>
      </>,
    ],
    [
      "Options",
      entry.options.length > 0 ? (
        <Mono>{entry.options.join(", ")}</Mono>
      ) : (
        <Box component="span" sx={{ color: "text.secondary" }}>
          none
        </Box>
      ),
    ],
    [
      "Next enqueue",
      <>
        <Mono>{localTime(entry.next_enqueue_at)}</Mono>
        <TimeTag>local</TimeTag>{" "}
        <Box component="span" sx={{ color: "text.secondary", ml: 0.5 }}>
          {durationBefore(entry.next_enqueue_at)}
        </Box>
      </>,
    ],
    [
      "Prev enqueue",
      entry.prev_enqueue_at ? (
        <>
          <Mono>{localTime(entry.prev_enqueue_at)}</Mono>
          <TimeTag>local</TimeTag>{" "}
          <Box component="span" sx={{ color: "text.secondary", ml: 0.5 }}>
            {timeAgo(entry.prev_enqueue_at)}
          </Box>
        </>
      ) : (
        <Box component="span" sx={{ color: "text.secondary" }}>
          never
        </Box>
      ),
    ],
  ];
  return (
    <Box component="section" aria-label={`Definition of ${entry.task_type}`}>
      <SectionLabel>Definition</SectionLabel>
      <Panel>
        <Box
          component="dl"
          sx={(theme) => ({
            m: 0,
            px: 1.5,
            py: 0.5,
            typography: "caption",
            display: "grid",
            gridTemplateColumns: "104px minmax(0, 1fr)",
            gridAutoRows: `minmax(${theme.shell.density.kvRow}px, auto)`,
            alignItems: "center",
            columnGap: 1.5,
          })}
        >
          {fields.map(([label, value]) => (
            <Fragment key={label}>
              <Box component="dt" sx={{ color: "text.secondary" }}>
                {label}
              </Box>
              <Box component="dd" sx={{ m: 0, overflowWrap: "anywhere" }}>
                {value}
              </Box>
            </Fragment>
          ))}
        </Box>
        <Box
          component="pre"
          aria-label="Payload"
          sx={{
            m: 0,
            px: 1.5,
            py: 1.25,
            borderTop: 1,
            borderColor: "divider",
            typography: "mono",
            lineHeight: 1.6,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            maxHeight: 220,
            overflow: "auto",
          }}
        >
          {prettifyPayload(entry.task_payload)}
        </Box>
      </Panel>
    </Box>
  );
}

function EntryRow({
  entry,
  open,
  onToggle,
}: {
  entry: SchedulerEntry;
  open: boolean;
  onToggle: () => void;
}) {
  const onRowClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("a, button")) return;
    onToggle();
  };
  return (
    <Fragment>
      <TableRow sx={expandableRowSx(open)} onClick={onRowClick}>
        <TableCell sx={toggleCellSx}>
          <ExpandToggle
            open={open}
            label={`${open ? "Hide" : "Show"} enqueue history of ${entry.task_type}`}
            onToggle={onToggle}
          />
        </TableCell>
        <TableCell sx={{ ...monoCellSx, fontWeight: 500 }} title={entry.id}>
          {uuidPrefix(entry.id)}
        </TableCell>
        <TableCell sx={{ whiteSpace: "nowrap" }}>
          <Tooltip title={CRON_TIME_HINT} describeChild>
            <Box component="span" sx={{ typography: "mono" }}>
              {entry.spec}
            </Box>
          </Tooltip>
          <SpecWords spec={entry.spec} />
        </TableCell>
        <TableCell sx={monoCellSx}>{entry.task_type}</TableCell>
        <TableCell sx={{ ...ellipsisCellSx, width: "30%" }}>
          {entry.task_payload}
        </TableCell>
        <TableCell sx={{ ...ellipsisCellSx, width: "15%" }}>
          {entry.options.length > 0 ? entry.options.join(", ") : "—"}
        </TableCell>
        <TableCell sx={monoCellSx}>
          <Tooltip title={`${localTime(entry.next_enqueue_at)} local`} describeChild>
            <span>{durationBefore(entry.next_enqueue_at)}</span>
          </Tooltip>
        </TableCell>
        <TableCell sx={mutedMonoCellSx}>
          {entry.prev_enqueue_at ? (
            <Tooltip title={`${localTime(entry.prev_enqueue_at)} local`} describeChild>
              <span>{timeAgo(entry.prev_enqueue_at)}</span>
            </Tooltip>
          ) : (
            "never"
          )}
        </TableCell>
      </TableRow>
      {open && (
        <ExpandedRow colSpan={COLUMNS}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "minmax(0, 1fr)",
                md: "minmax(280px, 400px) minmax(0, 1fr)",
              },
              gap: 2,
            }}
          >
            <Definition entry={entry} />
            <Box sx={{ minWidth: 0 }}>
              <SchedulerEnqueueEventsTable entry={entry} />
            </Box>
          </Box>
        </ExpandedRow>
      )}
    </Fragment>
  );
}

interface Props {
  // undefined while the first fetch is under way.
  entries: SchedulerEntry[] | undefined;
  // The load error to show when there are no entries to show.
  loadError?: string;
  // The ID of the open entry, if any.
  openEntryId: string | null;
  onToggle: (entryId: string) => void;
}

export default function SchedulerEntriesTable({
  entries,
  loadError,
  openEntryId,
  onToggle,
}: Props) {
  const sort = useTableSort(sortValues, "next");
  let body;
  if (loadError) {
    body = (
      <MessageRow colSpan={COLUMNS} error>
        Could not load scheduler entries: {loadError}
      </MessageRow>
    );
  } else if (!entries) {
    body = (
      <TableRow>
        <TableCell colSpan={COLUMNS}>
          <Skeleton />
        </TableCell>
      </TableRow>
    );
  } else if (entries.length === 0) {
    body = (
      <MessageRow colSpan={COLUMNS} title="No scheduler entries">
        Periodic tasks registered with an <Mono>asynq.Scheduler</Mono> show up
        here while the scheduler is running.
      </MessageRow>
    );
  } else {
    body = sort.sort(entries).map((e) => (
      <EntryRow
        key={e.id}
        entry={e}
        open={e.id === openEntryId}
        onToggle={() => onToggle(e.id)}
      />
    ));
  }
  return (
    <TableContainer>
      <Table size="small" aria-label="Scheduler entries">
        <TableHead>
          <TableRow>
            <TableCell sx={toggleCellSx} />
            <SortableHeaderCell sort={sort} sortKey="id">
              Entry ID
            </SortableHeaderCell>
            <SortableHeaderCell
              sort={sort}
              sortKey="spec"
              sx={{ whiteSpace: "nowrap" }}
            >
              Spec
              <Tooltip title={CRON_TIME_HINT} describeChild>
                <Box component="span" sx={{ fontWeight: 400, ml: 0.75 }}>
                  cron time
                </Box>
              </Tooltip>
            </SortableHeaderCell>
            <SortableHeaderCell sort={sort} sortKey="type">
              Type
            </SortableHeaderCell>
            <SortableHeaderCell sort={sort} sortKey="payload">
              Payload
            </SortableHeaderCell>
            <SortableHeaderCell sort={sort} sortKey="options">
              Options
            </SortableHeaderCell>
            <SortableHeaderCell sort={sort} sortKey="next">
              Next
            </SortableHeaderCell>
            <SortableHeaderCell sort={sort} sortKey="prev">
              Previous
            </SortableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>{body}</TableBody>
      </Table>
    </TableContainer>
  );
}

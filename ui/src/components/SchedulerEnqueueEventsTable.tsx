import { useQuery } from "@tanstack/react-query";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import {
  listSchedulerEnqueueEvents,
  SchedulerEnqueueEvent,
  SchedulerEntry,
} from "../api";
import { queryKeys } from "../queryKeys";
import { durationBefore, localTime, timeAgo, toErrorString } from "../utils";
import { Panel } from "./shared/Panel";
import { SectionLabel } from "./shared/ExpandableRow";
import { MessageRow } from "./shared/Message";

// mergeEvents adds fetched events to those already loaded, one per task ID,
// newest first whatever order the server sends (v0.7.2's uniqBy + sort).
function mergeEvents(
  loaded: SchedulerEnqueueEvent[],
  fetched: SchedulerEnqueueEvent[]
): SchedulerEnqueueEvent[] {
  const byTaskId = new Map<string, SchedulerEnqueueEvent>();
  for (const e of [...loaded, ...fetched]) {
    if (!byTaskId.has(e.task_id)) {
      byTaskId.set(e.task_id, e);
    }
  }
  return Array.from(byTaskId.values()).sort(
    (e1, e2) => Date.parse(e2.enqueued_at) - Date.parse(e1.enqueued_at)
  );
}

const monoCellSx = { typography: "mono", whiteSpace: "nowrap" } as const;
const COLUMNS = 3;

interface Props {
  entry: SchedulerEntry;
}

// An entry's enqueue history, in its open row. Fetched each time the history
// opens (staleTime 0), not polled. The server returns only an entry's latest
// events, so, as in v0.7.2, each fetch is merged into the events already in
// the cache, and the cache keeps them for the whole page session (gcTime
// Infinity): reopening the history shows every event seen since the page
// loaded.
export default function SchedulerEnqueueEventsTable({ entry }: Props) {
  const queryKey = queryKeys.schedulerEnqueueEvents(entry.id);
  const { data: events, error } = useQuery({
    queryKey,
    queryFn: async ({ client }) =>
      mergeEvents(
        client.getQueryData<SchedulerEnqueueEvent[]>(queryKey) ?? [],
        (await listSchedulerEnqueueEvents(entry.id)).events
      ),
    gcTime: Infinity,
  });

  let body;
  if (events === undefined && error) {
    body = (
      <MessageRow colSpan={COLUMNS} error>
        Could not load the enqueue history: {toErrorString(error)}
      </MessageRow>
    );
  } else if (events === undefined) {
    body = (
      <TableRow>
        <TableCell colSpan={COLUMNS}>
          <Skeleton />
        </TableCell>
      </TableRow>
    );
  } else if (events.length === 0) {
    body = (
      <MessageRow colSpan={COLUMNS} title="Not enqueued yet">
        No enqueue of this entry has been recorded yet. The next one is due{" "}
        {durationBefore(entry.next_enqueue_at)}.
      </MessageRow>
    );
  } else {
    body = events.map((e) => (
      <TableRow key={e.task_id}>
        <TableCell sx={monoCellSx}>{localTime(e.enqueued_at)}</TableCell>
        <TableCell sx={{ ...monoCellSx, color: "text.secondary" }}>
          {timeAgo(e.enqueued_at)}
        </TableCell>
        <TableCell sx={monoCellSx}>{e.task_id}</TableCell>
      </TableRow>
    ));
  }

  return (
    <>
      <SectionLabel>
        Enqueue history{events ? ` · ${events.length}` : ""}
      </SectionLabel>
      <Panel>
        <TableContainer sx={{ maxHeight: 320 }}>
          <Table
            size="small"
            stickyHeader
            aria-label={`Enqueue history of ${entry.task_type}`}
          >
            <TableHead>
              <TableRow>
                <TableCell sx={{ whiteSpace: "nowrap" }}>
                  Enqueued at (local)
                </TableCell>
                <TableCell>When</TableCell>
                <TableCell sx={{ width: "100%" }}>Task ID</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>{body}</TableBody>
          </Table>
        </TableContainer>
      </Panel>
    </>
  );
}

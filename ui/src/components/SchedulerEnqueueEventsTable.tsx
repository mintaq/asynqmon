import { useQuery } from "@tanstack/react-query";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell, { tableCellClasses } from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import {
  listSchedulerEnqueueEvents,
  ListSchedulerEnqueueEventsResponse,
  SchedulerEnqueueEvent,
} from "../api";
import { queryKeys } from "../queryKeys";
import { timeAgo } from "../utils";

// Sticky header cells use background.default; the table sits on a paper.
const headerCellSx = { bgcolor: "background.paper" } as const;

// MUI v4's small cells had 24px of right padding, except in the last column.
const tableSx = {
  [`& .${tableCellClasses.sizeSmall}`]: {
    pr: 3,
    "&:last-child": { pr: 2 },
  },
} as const;

// Newest first, whatever order the server sends.
function newestFirst(
  resp: ListSchedulerEnqueueEventsResponse
): SchedulerEnqueueEvent[] {
  return [...resp.events].sort(
    (e1, e2) => Date.parse(e2.enqueued_at) - Date.parse(e1.enqueued_at)
  );
}

interface Props {
  entryId: string; // Scheduler Entry ID
}

// Fetched each time the history modal opens (staleTime 0), not polled.
export default function SchedulerEnqueueEventsTable(props: Props) {
  const { entryId } = props;
  const { data: events = [] } = useQuery({
    queryKey: queryKeys.schedulerEnqueueEvents(entryId),
    queryFn: () => listSchedulerEnqueueEvents(entryId),
    select: newestFirst,
  });

  // TODO: loading state UI

  // TODO: "Load More" button OR infinite scroll

  return (
    <TableContainer sx={{ height: "80vh" }}>
      <Table
        stickyHeader
        sx={tableSx}
        aria-label="scheduler enqueue events table"
        size="small"
      >
        <TableHead>
          <TableRow>
            <TableCell sx={headerCellSx}>Enqueued</TableCell>
            <TableCell sx={headerCellSx}>Task ID</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {events.map((e) => (
            <TableRow key={e.task_id}>
              <TableCell component="th" scope="row">
                {timeAgo(e.enqueued_at)}
              </TableCell>
              <TableCell>{e.task_id}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

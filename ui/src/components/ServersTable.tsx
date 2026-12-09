// The worker servers: one row per server (host:PID, start time, status,
// queue priorities, busy workers). A row opens in place to the tasks its
// workers are running and its queue priorities. Every row starts open: a
// deployment has few servers, and the workers are what one comes here for.
import { Fragment, MouseEvent, useState } from "react";
import { Link } from "react-router";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import { ServerInfo, WorkerInfo } from "../api";
import { queueDetailsPath, taskDetailsPath } from "../paths";
import { localTime, timeAgo, uuidPrefix } from "../utils";
import { Panel } from "./shared/Panel";
import Mono from "./shared/Mono";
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
import { radius } from "../theme";

const COLUMNS = 6;

// Above this many workers the busy meter is one bar instead of a block per
// worker.
const MAX_WORKER_BLOCKS = 32;

// A cell whose text is cut with an ellipsis instead of wrapping.
const ellipsisSx = {
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
} as const;
const ellipsisCellSx = { ...ellipsisSx, maxWidth: 0 } as const;

// Mono text that doesn't wrap: IDs, task types, host:PID.
const monoCellSx = { typography: "mono", whiteSpace: "nowrap" } as const;
const mutedMonoCellSx = { ...monoCellSx, color: "text.secondary" } as const;

// A link that looks like the text around it until hovered.
const plainLinkSx = {
  color: "inherit",
  textDecoration: "none",
  "&:hover": { color: "primary.main", textDecoration: "underline" },
} as const;

const hostPID = (s: ServerInfo) => `${s.host}:${s.pid}`;

// A server's queues, highest priority first.
function queuesByPriority(s: ServerInfo): [string, number][] {
  return Object.entries(s.queue_priorities).sort(
    ([q1, p1], [q2, p2]) => p2 - p1 || q1.localeCompare(q2)
  );
}

type SortKey = "hostPID" | "started" | "status" | "queues" | "busy";

// The value each column sorts by, as in v0.7.2: host then PID as a number,
// start time, status, the queue names highest priority first, and the
// number of busy workers.
const sortValues: SortValues<SortKey, ServerInfo> = {
  hostPID: (s) => `${s.host}\u0000${String(s.pid).padStart(10, "0")}`,
  started: (s) => Date.parse(s.start_time),
  status: (s) => s.status,
  queues: (s) => queuesByPriority(s).map(([q]) => q).join(","),
  busy: (s) => s.active_workers.length,
};

// ServerStatus is a neutral dot and the status: the accent is not a data
// colour. asynq's "active" reads "running", so it is not taken for the
// active task state.
function ServerStatus({ status }: { status: string }) {
  const running = status === "active";
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
      <Box
        aria-hidden="true"
        sx={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          border: 1.5,
          borderColor: "text.secondary",
          bgcolor: running ? "text.secondary" : "transparent",
        }}
      />
      {running ? "running" : status}
    </Box>
  );
}

function QueueChips({ server }: { server: ServerInfo }) {
  return (
    <Box sx={{ display: "flex", gap: 0.5, overflow: "hidden" }}>
      {queuesByPriority(server).map(([qname, priority]) => (
        <Box
          key={qname}
          component={Link}
          to={queueDetailsPath(qname)}
          sx={(theme) => ({
            ...theme.typography.mono,
            px: 0.75,
            border: 1,
            borderColor: "divider",
            borderRadius: `${theme.shell.radius.chip}px`,
            whiteSpace: "nowrap",
            color: "text.primary",
            textDecoration: "none",
            "&:hover": { borderColor: "borderStrong", bgcolor: "background.sunken" },
          })}
        >
          {qname}
          <Box component="span" sx={{ color: "text.secondary" }}>
            :{priority}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

// BusyMeter shows busy/total workers: a block per worker, busy ones filled,
// in neutral greys.
function BusyMeter({ server }: { server: ServerInfo }) {
  const busy = server.active_workers.length;
  const total = server.concurrency;
  return (
    <Box
      role="meter"
      aria-label={`Workers busy on ${hostPID(server)}`}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={busy}
      sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}
    >
      <Box aria-hidden="true" sx={{ display: "flex", gap: "2px" }}>
        {total <= MAX_WORKER_BLOCKS ? (
          Array.from({ length: total }, (_, i) => (
            <Box
              key={i}
              sx={{
                width: 6,
                height: 12,
                borderRadius: radius("indicator"),
                bgcolor: i < busy ? "text.secondary" : "divider",
              }}
            />
          ))
        ) : (
          <Box sx={{ width: 96, height: 6, borderRadius: radius("bar"), bgcolor: "divider" }}>
            <Box
              sx={{
                width: `${total ? (busy / total) * 100 : 0}%`,
                height: "100%",
                borderRadius: radius("bar"),
                bgcolor: "text.secondary",
              }}
            />
          </Box>
        )}
      </Box>
      <Box component="span" sx={{ typography: "mono" }}>
        {busy}
        <Box component="span" sx={{ color: "text.secondary" }}>
          /{total}
        </Box>
      </Box>
    </Box>
  );
}

function StartedAt({ time }: { time: string }) {
  return (
    <Tooltip title={`${localTime(time)} local`}>
      <span>{timeAgo(time)}</span>
    </Tooltip>
  );
}

function WorkersTable({ server }: { server: ServerInfo }) {
  return (
    <Panel>
      <TableContainer>
        <Table size="small" aria-label={`Active workers on ${hostPID(server)}`}>
          <TableHead>
            <TableRow>
              <TableCell>Task ID</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Queue</TableCell>
              <TableCell>Payload</TableCell>
              <TableCell align="right">Started</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {server.active_workers.length === 0 ? (
              <MessageRow colSpan={5} title="Idle">
                No task is running on this server right now.
              </MessageRow>
            ) : (
              server.active_workers.map((w) => <WorkerRow key={w.task_id} worker={w} />)
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Panel>
  );
}

function WorkerRow({ worker }: { worker: WorkerInfo }) {
  return (
    <TableRow>
      <TableCell sx={{ ...monoCellSx, fontWeight: 500 }}>
        <Box
          component={Link}
          to={taskDetailsPath(worker.queue, worker.task_id)}
          title={worker.task_id}
          sx={plainLinkSx}
        >
          {uuidPrefix(worker.task_id)}
        </Box>
      </TableCell>
      <TableCell sx={monoCellSx}>{worker.task_type}</TableCell>
      <TableCell sx={mutedMonoCellSx}>
        <Box
          component={Link}
          to={queueDetailsPath(worker.queue, "active")}
          sx={plainLinkSx}
        >
          {worker.queue}
        </Box>
      </TableCell>
      <TableCell sx={{ ...mutedMonoCellSx, ...ellipsisCellSx, width: "45%" }}>
        {worker.task_payload}
      </TableCell>
      <TableCell align="right" sx={monoCellSx}>
        <StartedAt time={worker.start_time} />
      </TableCell>
    </TableRow>
  );
}

// QueuePriorities draws each queue's share of the server's priority weight,
// then whether strict priority is on.
function QueuePriorities({ server }: { server: ServerInfo }) {
  const queues = queuesByPriority(server);
  const sum = queues.reduce((n, [, p]) => n + p, 0);
  return (
    <Panel sx={{ p: 1.5 }}>
      <Box
        component="ul"
        aria-label={`Queue priorities on ${hostPID(server)}`}
        sx={{ m: 0, mb: 1, p: 0, listStyle: "none" }}
      >
        {queues.map(([qname, priority]) => (
          <Box
            component="li"
            key={qname}
            sx={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 96px) 1fr 24px",
              alignItems: "center",
              gap: 1,
              mb: 1,
              typography: "mono",
            }}
          >
            <Box
              component={Link}
              to={queueDetailsPath(qname)}
              sx={{ ...plainLinkSx, ...ellipsisSx }}
            >
              {qname}
            </Box>
            <Box
              aria-hidden="true"
              sx={{
                height: 4,
                borderRadius: radius("bar"),
                bgcolor: "divider",
                overflow: "hidden",
              }}
            >
              <Box
                sx={{
                  width: `${sum ? (priority / sum) * 100 : 0}%`,
                  height: "100%",
                  bgcolor: "text.secondary",
                }}
              />
            </Box>
            <Box sx={{ textAlign: "right", color: "text.secondary" }}>
              {priority}
            </Box>
          </Box>
        ))}
      </Box>
      <Box
        sx={{
          typography: "caption",
          color: "text.secondary",
          borderTop: 1,
          borderColor: "divider",
          pt: 1,
        }}
      >
        Strict priority{" "}
        <Mono>{server.strict_priority_enabled ? "on" : "off"}</Mono>
      </Box>
    </Panel>
  );
}

function ServerRow({ server }: { server: ServerInfo }) {
  const [open, setOpen] = useState(true);
  const toggle = () => setOpen(!open);
  const onRowClick = (e: MouseEvent) => {
    // A link in the row goes where it points.
    if ((e.target as HTMLElement).closest("a, button")) return;
    toggle();
  };
  return (
    <Fragment>
      <TableRow sx={expandableRowSx(open)} onClick={onRowClick}>
        <TableCell sx={toggleCellSx}>
          <ExpandToggle
            open={open}
            label={`${open ? "Hide" : "Show"} workers of ${hostPID(server)}`}
            onToggle={toggle}
          />
        </TableCell>
        <TableCell sx={{ ...monoCellSx, fontWeight: 500 }}>
          {server.host}
          <Box component="span" sx={{ color: "text.secondary", fontWeight: 400 }}>
            :{server.pid}
          </Box>
        </TableCell>
        <TableCell sx={mutedMonoCellSx}>
          <StartedAt time={server.start_time} />
        </TableCell>
        <TableCell sx={{ typography: "caption", whiteSpace: "nowrap" }}>
          <ServerStatus status={server.status} />
        </TableCell>
        <TableCell sx={{ maxWidth: 0, width: "35%" }}>
          <QueueChips server={server} />
        </TableCell>
        <TableCell align="right">
          <BusyMeter server={server} />
        </TableCell>
      </TableRow>
      {open && (
        <ExpandedRow colSpan={COLUMNS}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "minmax(0, 1fr)",
                md: "minmax(0, 1fr) 280px",
              },
              gap: 2,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <SectionLabel>
                Active workers · {server.active_workers.length}
              </SectionLabel>
              <WorkersTable server={server} />
            </Box>
            <Box>
              <SectionLabel>Queue priorities</SectionLabel>
              <QueuePriorities server={server} />
            </Box>
          </Box>
        </ExpandedRow>
      )}
    </Fragment>
  );
}

interface Props {
  // undefined while the first fetch is under way.
  servers: ServerInfo[] | undefined;
  // The load error to show when there are no servers to show.
  loadError?: string;
}

export default function ServersTable({ servers, loadError }: Props) {
  const sort = useTableSort(sortValues, "hostPID");
  let body;
  if (loadError) {
    body = (
      <MessageRow colSpan={COLUMNS} error>
        Could not load servers: {loadError}
      </MessageRow>
    );
  } else if (!servers) {
    body = (
      <TableRow>
        <TableCell colSpan={COLUMNS}>
          <Skeleton />
        </TableCell>
      </TableRow>
    );
  } else if (servers.length === 0) {
    body = (
      <MessageRow colSpan={COLUMNS} title="No servers running">
        A worker server shows up here while it is connected to this Redis (it
        sends a heartbeat every few seconds).
      </MessageRow>
    );
  } else {
    body = sort.sort(servers).map((s) => <ServerRow key={s.id} server={s} />);
  }
  return (
    <TableContainer>
      <Table size="small" aria-label="Worker servers">
        <TableHead>
          <TableRow>
            <TableCell sx={toggleCellSx} />
            <SortableHeaderCell sort={sort} sortKey="hostPID">
              Host:PID
            </SortableHeaderCell>
            <SortableHeaderCell sort={sort} sortKey="started">
              Started
            </SortableHeaderCell>
            <SortableHeaderCell sort={sort} sortKey="status">
              Status
            </SortableHeaderCell>
            <SortableHeaderCell sort={sort} sortKey="queues">
              Queues (priority)
            </SortableHeaderCell>
            <SortableHeaderCell sort={sort} sortKey="busy" align="right">
              Workers busy
            </SortableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>{body}</TableBody>
      </Table>
    </TableContainer>
  );
}

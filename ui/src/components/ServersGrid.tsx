// The Servers page's default view: Busy/Capacity of every queue on every
// Host, from buildServerGrid. A row per queue, a column per Host, the
// totals in the last column and row. A cell's fill is its utilization in
// the active task state's tones (busy Workers are active tasks); a cell
// whose Servers are not all running has an error border; a cell no Server
// serves is "—" on a dashed border. A click on a cell, a queue's total or a
// Host's total selects it; the page shows the Servers behind it.
import { ReactNode } from "react";
import { Link } from "react-router";
import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import { Theme } from "@mui/material/styles";
import { ServerInfo } from "../api";
import { queueDetailsPath } from "../paths";
import { radius } from "../theme";
import { timeAgo } from "../utils";
import {
  GridCell,
  ServerGrid,
  splitHostNames,
  UtilizationLevel,
} from "./serverGrid";
import { formatCount } from "./queueFormat";
import Mono from "./shared/Mono";

// What is selected: a cell (host and queue), a queue's total (queue
// alone) or a Host's total (host alone).
export interface GridSelection {
  host: string | null;
  queue: string | null;
}

const levelLabels: Record<UtilizationLevel, string> = {
  idle: "idle",
  busy: "busy",
  nearFull: "near full",
  full: "full",
};

// The fill and text of a cell at each level, from the active state's tones.
function levelColors(theme: Theme, level: UtilizationLevel) {
  const tone = theme.palette.taskStates.active;
  switch (level) {
    case "idle":
      return { bgcolor: "background.paper", color: "text.secondary" };
    case "busy":
      return { bgcolor: tone.bg, color: "text.primary" };
    case "nearFull":
      return { bgcolor: tone.border, color: "text.primary" };
    case "full":
      return { bgcolor: tone.solid, color: "background.paper" };
  }
}

// The cell's box: a filled, rounded tag the width of its column.
const cellBoxSx = (theme: Theme) => ({
  ...theme.typography.mono,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: "100%",
  minWidth: 64,
  height: 26,
  px: 1,
  border: 1,
  borderColor: "divider",
  borderRadius: radius("chip")(theme),
  whiteSpace: "nowrap",
  fontVariantNumeric: "tabular-nums",
});

// cellLabel names a cell for screen readers and its button.
function cellLabel(what: string, cell: GridCell): string {
  let label = `${what}: ${cell.busy} of ${cell.capacity} workers busy`;
  if (cell.shared) label += " (shared capacity)";
  label += `, ${levelLabels[cell.level]}`;
  if (cell.warning) label += ", a server is not running";
  return label;
}

function ServerLine({ server }: { server: ServerInfo }) {
  return (
    <Box component="li" sx={{ whiteSpace: "nowrap" }}>
      PID {server.pid} · {server.status === "active" ? "running" : server.status} ·{" "}
      {server.active_workers.length}/{server.concurrency} busy · started{" "}
      {timeAgo(server.start_time)}
    </Box>
  );
}

function CellTooltip({
  queue,
  host,
  cell,
}: {
  queue: string;
  host: string;
  cell: GridCell;
}) {
  return (
    <Box sx={{ typography: "caption" }}>
      <Box sx={{ fontWeight: 600 }}>
        <Mono>{queue}</Mono> on <Mono>{host}</Mono>
      </Box>
      <Box>
        <Mono>
          {cell.busy}/{cell.capacity}
        </Mono>{" "}
        workers busy, {levelLabels[cell.level]}
        {cell.saturated && cell.busy < cell.capacity && (
          <> (every server here is out of workers: shared capacity)</>
        )}
      </Box>
      {cell.shared && (
        <Box>* Shared capacity: the servers also serve other queues.</Box>
      )}
      <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2 }}>
        {cell.servers.map((s) => (
          <ServerLine key={s.id} server={s} />
        ))}
      </Box>
    </Box>
  );
}

interface CellProps {
  cell: GridCell;
  label: string; // what the cell is, for its name
  queue: string; // for the tooltip: "All queues" on a Host's total
  host: string; // for the tooltip: "all hosts" on a queue's total
  selected?: boolean;
  onClick?: () => void; // none: the grand total, not selectable
}

function Cell({ cell, label, queue, host, selected, onClick }: CellProps) {
  const name = cellLabel(label, cell);
  const content = (
    <>
      {formatCount(cell.busy)}/{formatCount(cell.capacity)}
      {cell.shared && "*"}
    </>
  );
  return (
    <TableCell sx={{ px: 0.5 }}>
      <Tooltip
        title={<CellTooltip queue={queue} host={host} cell={cell} />}
        placement="top"
      >
        <Box
          component={onClick ? "button" : "div"}
          type={onClick ? "button" : undefined}
          aria-label={name}
          aria-pressed={onClick ? Boolean(selected) : undefined}
          role={onClick ? undefined : "img"}
          onClick={onClick}
          // An inset ring would sit on the fill, where the accent hardly
          // shows on the full level's indigo.
          data-focus-ring={onClick ? "outside" : undefined}
          sx={(theme) => ({
            ...cellBoxSx(theme),
            ...levelColors(theme, cell.level),
            ...(cell.level !== "idle" && { borderColor: "transparent" }),
            ...(cell.warning && {
              borderColor: "error.main",
              borderWidth: 2,
            }),
            // Selected: a ring in the text colour, told apart from the
            // accent focus ring.
            ...(selected && {
              boxShadow: `0 0 0 2px ${theme.palette.background.paper}, 0 0 0 4px ${theme.palette.text.primary}`,
            }),
            font: "inherit",
            fontFamily: theme.typography.mono.fontFamily,
            fontSize: theme.typography.mono.fontSize,
            cursor: onClick ? "pointer" : "default",
          })}
        >
          {content}
        </Box>
      </Tooltip>
    </TableCell>
  );
}

function EmptyCell({ queue, host }: { queue: string; host: string }) {
  return (
    <TableCell sx={{ px: 0.5 }}>
      <Box
        role="img"
        aria-label={`${queue} on ${host}: no server`}
        sx={(theme) => ({
          ...cellBoxSx(theme),
          borderStyle: "dashed",
          borderColor: "borderStrong",
          color: "text.secondary",
        })}
      >
        —
      </Box>
    </TableCell>
  );
}

function LegendItem({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <Box component="li" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
      {swatch}
      {children}
    </Box>
  );
}

const swatchSx = (theme: Theme) => ({
  ...cellBoxSx(theme),
  minWidth: 0,
  width: 14,
  height: 14,
  px: 0,
  borderRadius: radius("indicator")(theme),
});

function Legend() {
  const levels: UtilizationLevel[] = ["idle", "busy", "nearFull", "full"];
  return (
    <Box
      component="ul"
      aria-label="Legend"
      sx={{
        display: "flex",
        flexWrap: "wrap",
        gap: 2,
        m: 0,
        p: 0,
        listStyle: "none",
        typography: "caption",
        color: "text.secondary",
      }}
    >
      {levels.map((level) => (
        <LegendItem
          key={level}
          swatch={
            <Box
              aria-hidden="true"
              sx={(theme) => ({
                ...swatchSx(theme),
                ...levelColors(theme, level),
                ...(level !== "idle" && { borderColor: "transparent" }),
              })}
            />
          }
        >
          {levelLabels[level]}
        </LegendItem>
      ))}
      <LegendItem
        swatch={
          <Box
            sx={(theme) => ({
              ...swatchSx(theme),
              width: "auto",
              px: 0.5,
              borderStyle: "dashed",
              borderColor: "borderStrong",
            })}
          >
            —
          </Box>
        }
      >
        no server
      </LegendItem>
      <LegendItem
        swatch={
          <Box
            aria-hidden="true"
            sx={(theme) => ({
              ...swatchSx(theme),
              borderWidth: 2,
              borderColor: "error.main",
            })}
          />
        }
      >
        server not running
      </LegendItem>
      <LegendItem swatch={<Mono>*</Mono>}>
        shared capacity: the server also serves other queues, so this is an
        upper bound
      </LegendItem>
    </Box>
  );
}

// The first column, sticky so the queue names stay while the Hosts scroll.
const stickySx = {
  position: "sticky",
  left: 0,
  zIndex: 1,
  bgcolor: "background.paper",
  maxWidth: 280,
} as const;

interface Props {
  grid: ServerGrid;
  selection: GridSelection;
  onSelect: (selection: GridSelection) => void;
}

export default function ServersGrid({ grid, selection, onSelect }: Props) {
  const { prefix, labels } = splitHostNames(grid.hosts);
  const isSelected = (host: string | null, queue: string | null) =>
    selection.host === host && selection.queue === queue;
  return (
    <Box>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 2,
          px: 1.5,
          py: 1,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        {prefix && (
          <Box sx={{ typography: "caption", color: "text.secondary" }}>
            hosts: <Mono>{prefix}…</Mono>
          </Box>
        )}
        <Legend />
      </Box>
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small" aria-label="Workers busy by queue and host" sx={{ width: "auto" }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...stickySx, bgcolor: "background.sunken" }}>Queue</TableCell>
              {grid.hosts.map((host, i) => (
                <TableCell key={host} align="center" sx={{ px: 0.5 }}>
                  <Tooltip title={host}>
                    <Box component="span" sx={{ typography: "mono", whiteSpace: "nowrap" }}>
                      {labels[i]}
                    </Box>
                  </Tooltip>
                </TableCell>
              ))}
              <TableCell align="center" sx={{ px: 0.5 }}>
                All hosts
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {grid.rows.map((row) => (
              <TableRow key={row.queue}>
                <TableCell
                  component="th"
                  scope="row"
                  sx={{
                    ...stickySx,
                    typography: "mono",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  <Box
                    component={Link}
                    to={queueDetailsPath(row.queue)}
                    sx={{
                      color: "inherit",
                      textDecoration: "none",
                      "&:hover": { color: "primary.main", textDecoration: "underline" },
                    }}
                  >
                    {row.queue}
                  </Box>
                </TableCell>
                {row.cells.map((cell, i) => {
                  const host = grid.hosts[i];
                  return cell ? (
                    <Cell
                      key={host}
                      cell={cell}
                      label={`${row.queue} on ${host}`}
                      queue={row.queue}
                      host={host}
                      selected={isSelected(host, row.queue)}
                      onClick={() => onSelect({ host, queue: row.queue })}
                    />
                  ) : (
                    <EmptyCell key={host} queue={row.queue} host={host} />
                  );
                })}
                <Cell
                  cell={row.total}
                  label={`${row.queue} on all hosts`}
                  queue={row.queue}
                  host="all hosts"
                  selected={isSelected(null, row.queue)}
                  onClick={() => onSelect({ host: null, queue: row.queue })}
                />
              </TableRow>
            ))}
            <TableRow>
              <TableCell component="th" scope="row" sx={{ ...stickySx, fontWeight: 600 }}>
                All queues
              </TableCell>
              {grid.hostTotals.map((cell, i) => {
                const host = grid.hosts[i];
                return (
                  <Cell
                    key={host}
                    cell={cell}
                    label={`All queues on ${host}`}
                    queue="All queues"
                    host={host}
                    selected={isSelected(host, null)}
                    onClick={() => onSelect({ host, queue: null })}
                  />
                );
              })}
              <Cell
                cell={grid.total}
                label="All queues on all hosts"
                queue="All queues"
                host="all hosts"
              />
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}

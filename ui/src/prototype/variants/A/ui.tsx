// PROTOTYPE (#29), throwaway: variant A ("Console") building blocks.
import { Children, cloneElement, isValidElement, ReactElement, ReactNode } from "react";
import dayjs from "dayjs";
import prettyBytes from "pretty-bytes";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import IconButton from "@mui/material/IconButton";
import { alpha, SxProps, Theme } from "@mui/material/styles";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";
import { Queue } from "../../../api";
import { TaskState } from "../../../types/taskState";
import { timeAgoUnix } from "../../../utils";
import {
  monoFont,
  ProtoLink,
  queueDetailsPath,
  stateLabel,
  stateTone,
  taskStates,
  timeAgo,
  durationBefore,
  useProto,
} from "../../shared";

export type ActionKind = "run" | "archive" | "delete" | "cancel";

// The actions each state offers (as hooks/taskActions.ts), in toolbar order.
export const stateActions: Record<TaskState, ActionKind[]> = {
  active: ["cancel"],
  pending: ["archive", "delete"],
  aggregating: ["run", "archive", "delete"],
  scheduled: ["run", "archive", "delete"],
  retry: ["run", "archive", "delete"],
  archived: ["run", "delete"],
  completed: ["delete"],
};

export const actionMeta: Record<
  ActionKind,
  { label: string; Icon: typeof DeleteOutlineIcon; danger?: boolean }
> = {
  run: { label: "Run", Icon: PlayArrowOutlinedIcon },
  archive: { label: "Archive", Icon: ArchiveOutlinedIcon },
  delete: { label: "Delete", Icon: DeleteOutlineIcon, danger: true },
  cancel: { label: "Cancel", Icon: StopCircleOutlinedIcon, danger: true },
};

export const num = (n: number) => n.toLocaleString();
export const bytes = (n: number) => prettyBytes(n);
export const errorRate = (processed: number, failed: number) =>
  processed === 0 ? "—" : `${((failed / processed) * 100).toFixed(1)}%`;

// A timestamp the API leaves empty, as "-" or as Go's zero time is unset.
export function isUnset(ts: string | undefined): boolean {
  return !ts || ts === "-" || ts.startsWith("0001-01-01");
}

export function absTime(ts: string): string {
  return dayjs(ts).format("YYYY-MM-DD HH:mm:ss");
}

// relTime is "in 3m2s" for the future, "3m2s ago" for the past.
export function relTime(ts: string): string {
  return Date.parse(ts) > Date.now() ? durationBefore(ts) : timeAgo(ts);
}

// The API's text for a payload or result it cannot show as text.
export const BINARY = "non-printable bytes";

// Densities (#29 review): data tables 36px rows under a 32px header, panel
// headers 40px, key/value lists 28px. Gaps: 16px inside a page, 24px between
// its sections.
export const ROW_H = 36;
export const HEAD_H = 32;
export const KV_H = 28;
export const GAP = 2; // 16px
export const SECTION_GAP = 3; // 24px

// Panel is the one container: a bordered surface, no shadow.
export function Panel({
  children,
  sx,
  role,
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  sx?: SxProps<Theme>;
  role?: string;
  "aria-label"?: string;
}) {
  return (
    <Box
      role={role}
      aria-label={ariaLabel}
      sx={[
        {
          bgcolor: "background.paper",
          border: 1,
          borderColor: "divider",
          borderRadius: "6px",
          overflow: "hidden",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}

export function PanelHeader({
  title,
  children,
}: {
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        minHeight: 40,
        px: 1.5,
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Box sx={{ fontSize: 13, fontWeight: 600 }}>{title}</Box>
      <Box sx={{ flex: 1 }} />
      {children}
    </Box>
  );
}

// Count is the number after a panel title ("Queues 5").
export function Count({ children }: { children: ReactNode }) {
  return (
    <Box component="span" sx={{ color: "text.secondary", fontFamily: monoFont, fontWeight: 400, ml: 0.75, fontSize: 12 }}>
      {children}
    </Box>
  );
}

export function PausedBadge() {
  const { tokens } = useProto();
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        height: 18,
        px: 0.75,
        borderRadius: "4px",
        border: `1px solid ${tokens.borderStrong}`,
        color: "text.secondary",
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        lineHeight: 1,
      }}
    >
      Paused
    </Box>
  );
}

// StateDistribution is one queue's size split by state, as a stacked bar.
// Each segment links to that state's tab (focusable, with the ring outside
// the bar); hovering shows every count. A paused queue's bar is drawn
// desaturated inside a dashed outline, never faded with opacity.
export function StateDistribution({
  queue,
  height = 8,
}: {
  queue: Queue;
  height?: number;
}) {
  const { mode, tokens } = useProto();
  const total = taskStates.reduce((s, st) => s + queue[st], 0);
  const shown = taskStates.filter((st) => queue[st] > 0);
  const breakdown = (
    <Box sx={{ display: "grid", gridTemplateColumns: "auto auto auto", columnGap: 1.5, rowGap: 0.25, py: 0.25 }}>
      {queue.paused && (
        <Box sx={{ gridColumn: "1 / -1", fontWeight: 600, mb: 0.25 }}>Paused: nothing is processed</Box>
      )}
      {taskStates.map((st) => (
        <Box key={st} sx={{ display: "contents", opacity: queue[st] ? 1 : 0.6 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: stateTone(st, mode).solid }} />
            {stateLabel[st]}
          </Box>
          <Box sx={{ fontFamily: monoFont, textAlign: "right" }}>{num(queue[st])}</Box>
          <Box sx={{ fontFamily: monoFont, textAlign: "right" }}>
            {total ? `${Math.round((queue[st] / total) * 100)}%` : "—"}
          </Box>
        </Box>
      ))}
    </Box>
  );
  return (
    <Tooltip title={breakdown} placement="top" arrow>
      <Box
        sx={{
          display: "flex",
          gap: "1px",
          height,
          width: "100%",
          borderRadius: "2px",
          bgcolor: total ? "transparent" : tokens.sunken,
          outline: queue.paused ? `1px dashed ${tokens.borderStrong}` : "none",
          outlineOffset: 2,
          filter: queue.paused ? "saturate(0.15)" : "none",
        }}
      >
        {shown.map((st, i) => (
          <Box
            key={st}
            component={ProtoLink}
            to={queueDetailsPath(queue.queue, st)}
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            aria-label={`${stateLabel[st]}: ${queue[st]} tasks`}
            sx={{
              flexGrow: queue[st],
              flexBasis: 0,
              minWidth: 3,
              bgcolor: stateTone(st, mode).solid,
              borderTopLeftRadius: i === 0 ? 2 : 0,
              borderBottomLeftRadius: i === 0 ? 2 : 0,
              borderTopRightRadius: i === shown.length - 1 ? 2 : 0,
              borderBottomRightRadius: i === shown.length - 1 ? 2 : 0,
              "&:hover": { filter: "brightness(1.15)" },
              "&:focus-visible": { outline: `2px solid ${tokens.accent}`, outlineOffset: "2px !important", position: "relative", zIndex: 1 },
            }}
          />
        ))}
      </Box>
    </Tooltip>
  );
}

// ActionIcon is a small icon button for a row or a toolbar: always visible in
// the muted grey, darker on row hover (BodyRow), red on hover when it destroys.
export function ActionIcon({
  kind,
  onClick,
  label,
}: {
  kind: ActionKind;
  onClick: () => void;
  label?: string;
}) {
  const { Icon, label: l, danger } = actionMeta[kind];
  return (
    <Tooltip title={label ?? l}>
      <IconButton
        size="small"
        className="row-action"
        aria-label={label ?? l}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        sx={{
          p: 0.5,
          borderRadius: "4px",
          color: "text.secondary",
          "&:hover": danger ? { color: "error.main" } : { color: "text.primary" },
        }}
      >
        <Icon sx={{ fontSize: 17 }} />
      </IconButton>
    </Tooltip>
  );
}

// SectionLabel is the small caps label above a group.
export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        color: "text.secondary",
      }}
    >
      {children}
    </Box>
  );
}

export function PageHeader({
  title,
  sub,
  right,
}: {
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <Box sx={{ display: "flex", alignItems: "flex-end", gap: 2, mb: SECTION_GAP }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box component="h1" sx={{ typography: "h1", m: 0 }}>
          {title}
        </Box>
        {sub && <Box sx={{ color: "text.secondary", mt: 0.5, fontSize: 13 }}>{sub}</Box>}
      </Box>
      {right}
    </Box>
  );
}

// Grid tables: one CSS grid template per table, shared by header and rows.
// HeadRow and BodyRow give their children the columnheader and cell roles
// (unless a child sets its own role), so screen readers read a table.
export const cellSx = { px: 1.5, display: "flex", alignItems: "center", minWidth: 0, overflow: "hidden" } as const;
export const numCellSx = { ...cellSx, justifyContent: "flex-end", fontFamily: monoFont, fontSize: 12 } as const;
export const monoCellSx = { ...cellSx, fontFamily: monoFont, fontSize: 12 } as const;

function withRole(children: ReactNode, role: string) {
  return Children.map(children, (c) =>
    isValidElement(c) && !(c.props as { role?: string }).role
      ? cloneElement(c as ReactElement<{ role?: string }>, { role })
      : c
  );
}

export function GridTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box role="table" aria-label={label} sx={{ fontSize: 13 }}>
      {children}
    </Box>
  );
}

export function HeadRow({ grid, children }: { grid: string; children: ReactNode }) {
  const { tokens } = useProto();
  return (
    <Box
      role="row"
      sx={{
        display: "grid",
        gridTemplateColumns: grid,
        height: HEAD_H,
        bgcolor: tokens.sunken,
        borderBottom: 1,
        borderColor: "divider",
        color: "text.secondary",
        fontSize: 12,
        fontWeight: 500,
      }}
    >
      {withRole(children, "columnheader")}
    </Box>
  );
}

// SortHeader is a sortable column header: the whole label is the button, a
// 12px chevron marks the active column, aria-sort says the direction.
export type SortDir = "asc" | "desc";
export function SortHeader({
  label,
  active,
  dir,
  onClick,
  align,
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  align?: "right";
}) {
  const Chevron = dir === "asc" ? KeyboardArrowUpIcon : KeyboardArrowDownIcon;
  return (
    <Box
      role="columnheader"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      sx={{ ...cellSx, justifyContent: align === "right" ? "flex-end" : "flex-start", overflow: "visible" }}
    >
      <Box
        component="button"
        onClick={onClick}
        sx={{
          all: "unset",
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: 0.25,
          flexDirection: align === "right" ? "row-reverse" : "row",
          color: active ? "text.primary" : "inherit",
          fontWeight: active ? 600 : 500,
          borderRadius: "3px",
          "&:hover": { color: "text.primary" },
        }}
      >
        {label}
        <Chevron sx={{ fontSize: 12, visibility: active ? "visible" : "hidden" }} />
      </Box>
    </Box>
  );
}

export function BodyRow({
  grid,
  children,
  onClick,
  selected,
  height = ROW_H,
  sx,
}: {
  grid: string;
  children: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  height?: number;
  sx?: SxProps<Theme>;
}) {
  const { tokens, mode } = useProto();
  return (
    <Box
      role="row"
      aria-selected={selected === undefined ? undefined : selected}
      onClick={onClick}
      sx={[
        {
          display: "grid",
          gridTemplateColumns: grid,
          minHeight: height,
          borderBottom: 1,
          borderColor: "divider",
          cursor: onClick ? "pointer" : undefined,
          "&:hover": onClick ? { bgcolor: tokens.sunken } : undefined,
          "&:hover .row-action": { color: "text.primary" },
        },
        // Selected: accent tint plus a 2px accent edge, so it never reads as
        // hover (which stays the sunken grey).
        !!selected && {
          bgcolor: alpha(tokens.accent, mode === "dark" ? 0.14 : 0.08),
          boxShadow: `inset 2px 0 0 ${tokens.accent}`,
          "&:hover": { bgcolor: alpha(tokens.accent, mode === "dark" ? 0.18 : 0.11) },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {withRole(children, "cell")}
    </Box>
  );
}

// StaleNotice: a poll failed but older data is on screen. The data stays;
// this one line says how old it is.
export function StaleNotice({ error, updatedAt }: { error: Error | null; updatedAt: number }) {
  const { tokens, mode } = useProto();
  if (!error) return null;
  return (
    <Box
      role="alert"
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        px: 1.5,
        minHeight: 32,
        fontSize: 12,
        color: "text.primary",
        bgcolor: alpha(tokens.error, mode === "dark" ? 0.12 : 0.06),
        borderBottom: 1,
        borderColor: alpha(tokens.error, 0.35),
      }}
    >
      <ErrorOutlineIcon sx={{ fontSize: 15, color: "error.main" }} />
      <span>
        Could not refresh: {error.message}
        <Box component="span" sx={{ color: "text.secondary" }}>
          {" "}· showing data from {updatedAt ? timeAgoUnix(updatedAt / 1000) : "earlier"}
        </Box>
      </span>
    </Box>
  );
}

export function EmptyState({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <Box sx={{ py: 6, px: 3, textAlign: "center", color: "text.secondary" }}>
      <Box sx={{ fontWeight: 600, color: "text.primary" }}>{title}</Box>
      {children && <Box sx={{ mt: 0.5, fontSize: 12, maxWidth: 480, mx: "auto", lineHeight: 1.6 }}>{children}</Box>}
    </Box>
  );
}

// LoadError: the first load failed, so there is nothing to show.
export function LoadError({ what, error }: { what: string; error: Error }) {
  return (
    <Box role="alert" sx={{ p: 3, color: "error.main" }}>
      Could not load {what}: {error.message}
    </Box>
  );
}

// Page is the content column every screen uses.
export function Page({ children, maxWidth = 1480 }: { children: ReactNode; maxWidth?: number }) {
  return <Box sx={{ px: 3.5, py: 3, maxWidth, mx: "auto" }}>{children}</Box>;
}

// Inline mono text.
export function M({ children, dim }: { children: ReactNode; dim?: boolean }) {
  return (
    <Box component="span" sx={{ fontFamily: monoFont, fontSize: "0.92em", color: dim ? "text.secondary" : undefined }}>
      {children}
    </Box>
  );
}

// Retries: the retried count right-aligned, then "/ max" in a fixed width,
// so the counts line up down a column.
export function Retries({ retried, max }: { retried: number; max: number }) {
  return (
    <Box component="span" sx={{ display: "inline-flex", fontFamily: monoFont, fontSize: 12 }}>
      <Box component="span" sx={{ textAlign: "right" }}>{retried}</Box>
      <Box component="span" sx={{ width: "5ch", textAlign: "left", color: "text.secondary", whiteSpace: "pre" }}>
        {` / ${max}`}
      </Box>
    </Box>
  );
}

// Text for screen readers only.
export const visuallyHidden = {
  border: 0,
  clip: "rect(0 0 0 0)",
  height: "1px",
  margin: "-1px",
  overflow: "hidden",
  padding: 0,
  position: "absolute",
  whiteSpace: "nowrap",
  width: "1px",
} as const;

// PROTOTYPE (#29), throwaway: variant A ("Console") building blocks.
import { ReactNode } from "react";
import dayjs from "dayjs";
import prettyBytes from "pretty-bytes";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import IconButton from "@mui/material/IconButton";
import { SxProps, Theme } from "@mui/material/styles";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";
import { Queue } from "../../../api";
import { TaskState } from "../../../types/taskState";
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

// Panel is the one container: a bordered surface, no shadow.
export function Panel({
  children,
  sx,
}: {
  children: ReactNode;
  sx?: SxProps<Theme>;
}) {
  return (
    <Box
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
// 1px gaps between segments keep it readable even while every state is grey.
// Each segment links to that state's tab; hovering shows every count.
export function StateDistribution({
  queue,
  height = 8,
}: {
  queue: Queue;
  height?: number;
}) {
  const { mode, tokens } = useProto();
  const total = taskStates.reduce((s, st) => s + queue[st], 0);
  const breakdown = (
    <Box sx={{ display: "grid", gridTemplateColumns: "auto auto auto", columnGap: 1.5, rowGap: 0.25, py: 0.25 }}>
      {taskStates.map((st) => (
        <Box key={st} sx={{ display: "contents", opacity: queue[st] ? 1 : 0.5 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: stateTone(st, mode).solid }} />
            {stateLabel[st]}
          </Box>
          <Box sx={{ fontFamily: monoFont, textAlign: "right" }}>{num(queue[st])}</Box>
          <Box sx={{ fontFamily: monoFont, textAlign: "right", opacity: 0.7 }}>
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
          overflow: "hidden",
          bgcolor: total ? "transparent" : tokens.sunken,
        }}
      >
        {taskStates
          .filter((st) => queue[st] > 0)
          .map((st) => (
            <Box
              key={st}
              component={ProtoLink}
              to={queueDetailsPath(queue.queue, st)}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              aria-label={`${stateLabel[st]}: ${queue[st]}`}
              sx={{
                flexGrow: queue[st],
                flexBasis: 0,
                minWidth: 3,
                bgcolor: stateTone(st, mode).solid,
                "&:hover": { filter: "brightness(1.15)" },
              }}
            />
          ))}
      </Box>
    </Tooltip>
  );
}

// ActionIcon is a small icon button for a row or a toolbar.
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
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        sx={{
          p: 0.5,
          borderRadius: "4px",
          color: "text.secondary",
          "&:hover": danger
            ? { color: "error.main" }
            : { color: "text.primary" },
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
        color: "text.disabled",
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
    <Box sx={{ display: "flex", alignItems: "flex-end", gap: 2, mb: 2.5 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box component="h1" sx={{ typography: "h1", m: 0 }}>
          {title}
        </Box>
        {sub && (
          <Box sx={{ color: "text.secondary", mt: 0.5, fontSize: 13 }}>{sub}</Box>
        )}
      </Box>
      {right}
    </Box>
  );
}


// Grid tables: one CSS grid template per table, shared by header and rows.
export const cellSx = { px: 1.5, display: "flex", alignItems: "center", minWidth: 0, overflow: "hidden" } as const;
export const numCellSx = { ...cellSx, justifyContent: "flex-end", fontFamily: monoFont, fontSize: 12 } as const;

export function HeadRow({ grid, children }: { grid: string; children: ReactNode }) {
  const { tokens } = useProto();
  return (
    <Box
      role="row"
      sx={{
        display: "grid",
        gridTemplateColumns: grid,
        height: 32,
        bgcolor: tokens.sunken,
        borderBottom: 1,
        borderColor: "divider",
        color: "text.secondary",
        fontSize: 12,
        fontWeight: 500,
      }}
    >
      {children}
    </Box>
  );
}

export function BodyRow({
  grid,
  children,
  onClick,
  selected,
  height = 38,
}: {
  grid: string;
  children: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  height?: number;
}) {
  const { tokens } = useProto();
  return (
    <Box
      role="row"
      onClick={onClick}
      sx={{
        display: "grid",
        gridTemplateColumns: grid,
        minHeight: height,
        borderBottom: 1,
        borderColor: "divider",
        cursor: onClick ? "pointer" : undefined,
        bgcolor: selected ? tokens.sunken : undefined,
        "& .row-actions": { visibility: "hidden" },
        "&:hover": onClick ? { bgcolor: tokens.sunken } : undefined,
        "&:hover .row-actions, &:focus-within .row-actions": { visibility: "visible" },
      }}
    >
      {children}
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

// Page is the content column every screen uses.
export function Page({ children, maxWidth = 1480 }: { children: ReactNode; maxWidth?: number }) {
  return <Box sx={{ px: 3.5, py: 3, maxWidth }}>{children}</Box>;
}

// Inline mono text.
export function M({ children, dim }: { children: ReactNode; dim?: boolean }) {
  return (
    <Box component="span" sx={{ fontFamily: monoFont, fontSize: "0.92em", color: dim ? "text.secondary" : undefined }}>
      {children}
    </Box>
  );
}

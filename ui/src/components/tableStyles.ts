// Styles shared by the tables: the task tables (TasksTable and its seven row
// components), the group selector, the servers and scheduler entries tables,
// and the key/value lists.
//
// Densities (#5, step 2): data rows 36px under a 32px header (set for every
// MUI TableCell in theme/index.ts), panel headers 40px, key/value rows 28px.
import { tableCellClasses } from "@mui/material/TableCell";
import { tableRowClasses } from "@mui/material/TableRow";
import { alpha, SxProps, Theme } from "@mui/material/styles";
import { isDarkTheme } from "../theme";

// A cell of mono text: IDs, task types, queue names.
export const monoCellSx: SxProps<Theme> = { typography: "mono" };

// A number in a table: mono, right-aligned so the digits line up.
export const numCellSx: SxProps<Theme> = {
  typography: "mono",
  textAlign: "right",
  fontVariantNumeric: "tabular-nums",
};

// A row of a key/value list (task details, Redis info).
export const kvRowSx: SxProps<Theme> = (theme) => ({
  display: "flex",
  alignItems: "center",
  minHeight: theme.shell.density.kvRow,
  borderBottom: 1,
  borderColor: "divider",
});

// A count in a small badge: task counts in the state tabs, group sizes in
// the group selector.
export const countBadgeSx = (theme: Theme) => ({
  ...theme.typography.mono,
  color: "text.secondary",
  bgcolor: "background.sunken",
  textAlign: "center",
  padding: "2px 6px",
  borderRadius: `${theme.shell.radius.chip}px`,
});

// An Alert that sits flush under a table header or the breadcrumb has square
// top corners.
export const flushAlertSx: SxProps<Theme> = {
  borderTopLeftRadius: 0,
  borderTopRightRadius: 0,
};

// Class name of the "copy full ID" button in a task row's ID cell. The row's
// styles show it only while the row is hovered or the button focused.
export const copyButtonClass = "TaskRow-copyButton";

// Class name of a task row's action buttons: always shown, in the muted grey,
// darker while the row is hovered.
export const rowActionClass = "TaskRow-action";

// The tint of a selected row: the accent at 8% (light) or 14% (dark), a bit
// stronger on hover.
export const selectedRowBg = (theme: Theme, hover = false) =>
  alpha(
    theme.palette.accent,
    (isDarkTheme(theme) ? 0.14 : 0.08) + (hover ? 0.03 : 0)
  );

// A clickable row: the sunken grey on hover. A selected row is told apart
// from a hovered one by the accent tint and a 2px accent edge on the left.
export const clickableRowSx: SxProps<Theme> = (theme) => ({
  cursor: "pointer",
  "&:hover": { backgroundColor: theme.palette.background.sunken },
  [`&.${tableRowClasses.selected}`]: {
    backgroundColor: selectedRowBg(theme),
    boxShadow: `inset 2px 0 0 ${theme.palette.accent}`,
  },
  [`&.${tableRowClasses.selected}:hover`]: {
    backgroundColor: selectedRowBg(theme, true),
  },
});

// Styles of a task row (TasksTable): the copy button shows on hover and
// while it has the focus (transparent, not hidden, so Tab still reaches it
// and the focus ring shows), the action buttons darken.
export const taskRowSx: SxProps<Theme> = [
  clickableRowSx,
  {
    [`& .${copyButtonClass}`]: { opacity: 0 },
    [`&:hover .${copyButtonClass}, & .${copyButtonClass}:focus-visible`]: {
      opacity: 1,
    },
    [`&:hover .${rowActionClass}`]: { color: "text.primary" },
  },
] as SxProps<Theme>;

// A table row whose own cells draw no bottom border (servers and scheduler
// entries tables). Names the cells, because a plain "& > *" would lose to
// TableCell's own border style.
export const borderlessRowSx = {
  [`& > .${tableCellClasses.root}`]: { borderBottom: "unset" },
} as const;

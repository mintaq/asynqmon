// Styles shared by the tables: the task tables (TasksTable and its seven row
// components), the group selector, the servers and scheduler entries tables,
// and the key/value lists.
//
// Densities (#5, step 2): data rows 36px under a 32px header (set for every
// MUI TableCell in theme/index.ts), panel headers 40px, key/value rows 28px.
import { tableRowClasses } from "@mui/material/TableRow";
import { alpha, SxProps, Theme } from "@mui/material/styles";
import { isDarkTheme } from "../theme";

// A cell of mono text: IDs, task types, queue names.
export const monoCellSx: SxProps<Theme> = { typography: "mono" };

// A number in a table: mono, right-aligned so the digits line up. A plain
// object, so a cell can spread it and add its colour.
export const numCellSx = {
  typography: "mono",
  textAlign: "right",
  fontVariantNumeric: "tabular-nums",
} as const;

// Text for screen readers only, such as the name of an actions column.
export const visuallyHiddenSx = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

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


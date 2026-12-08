// Styles shared by the tables: the task tables (TasksTable and its seven row
// components), the group selector, the servers and scheduler entries tables.
import { tableCellClasses } from "@mui/material/TableCell";
import { tableRowClasses } from "@mui/material/TableRow";
import { alpha, SxProps, Theme } from "@mui/material/styles";

// A count in a small rounded badge: task counts in the state chips, group
// sizes in the group selector.
export const countBadgeSx = (theme: Theme) => ({
  fontSize: "12px",
  color: "text.secondary",
  bgcolor: "background.subtle",
  textAlign: "center",
  padding: "3px 6px",
  borderRadius: `${theme.shell.countBadgeRadius}px`,
});

// An Alert that sits flush under a table header or the breadcrumb has square
// top corners (as in MUI v4). The colours come from the theme.
export const flushAlertSx: SxProps<Theme> = {
  borderTopLeftRadius: 0,
  borderTopRightRadius: 0,
};

// Class name of the "copy full ID" button in a task row's ID cell. The row's
// styles hide the button until the row is hovered.
export const copyButtonClass = "TaskRow-copyButton";

// Styles of a task row and its cells (see each task table's Row).
export const taskRowSx: Record<
  "root" | "actionCell" | "actionButton" | "idCell" | "idGroup",
  SxProps<Theme>
> = {
  root: (theme: Theme) => ({
    cursor: "pointer",
    [`& .${copyButtonClass}`]: {
      display: "none",
    },
    "&:hover": {
      boxShadow: theme.shadows[2],
      [`& .${copyButtonClass}`]: {
        display: "inline-block",
      },
    },
    [`&:hover .${tableCellClasses.root}`]: {
      borderBottomColor: theme.palette.background.paper,
    },
    // MUI v4 shaded a selected row with the secondary colour, MUI 9 uses the
    // primary one.
    [`&.${tableRowClasses.selected}, &.${tableRowClasses.selected}:hover`]: {
      backgroundColor: alpha(
        theme.palette.secondary.main,
        theme.palette.action.selectedOpacity
      ),
    },
  }),
  actionCell: { width: "140px" },
  actionButton: { mx: "3px" },
  idCell: { width: "200px" },
  idGroup: { display: "flex", alignItems: "center" },
};

// A table row whose own cells draw no bottom border (servers and scheduler
// entries tables). Names the cells, because a plain "& > *" would lose to
// TableCell's own border style.
export const borderlessRowSx = {
  "& > td, & > th": { borderBottom: "unset" },
} as const;

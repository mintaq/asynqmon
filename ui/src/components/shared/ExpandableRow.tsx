// The parts of a table whose rows open in place (the servers and scheduler
// entries tables): the chevron toggle, the sunken details row under an open
// row, and section labels inside it. Such a table shows a MessageRow
// (./Message) instead of rows when it has none.
import { ReactNode } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import { SxProps, Theme } from "@mui/material/styles";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import { iconSize } from "../../theme";

// The width of the toggle column, the first of an expandable table.
export const toggleCellSx: SxProps<Theme> = { width: 36, px: 0, textAlign: "center" };

// The row that opens: the sunken grey on hover, and while it is open.
export const expandableRowSx = (open: boolean): SxProps<Theme> => ({
  cursor: "pointer",
  bgcolor: open ? "background.sunken" : undefined,
  "&:hover": { bgcolor: "background.sunken" },
});

export function ExpandToggle({
  open,
  label,
  onToggle,
}: {
  open: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <IconButton
      size="small"
      aria-expanded={open}
      aria-label={label}
      onClick={(e) => {
        // The row toggles on click too.
        e.stopPropagation();
        onToggle();
      }}
      sx={{ p: 0.25 }}
    >
      <KeyboardArrowRightIcon
        sx={{
          fontSize: iconSize("lg"),
          color: "text.secondary",
          transition: "transform 120ms",
          transform: open ? "rotate(90deg)" : "none",
        }}
      />
    </IconButton>
  );
}

// ExpandedRow is the details row under an open row: one cell across the
// table, on the sunken grey, indented past the toggle column.
export function ExpandedRow({
  colSpan,
  children,
}: {
  colSpan: number;
  children: ReactNode;
}) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        sx={{ p: 0, height: "auto", bgcolor: "background.sunken" }}
      >
        <Box sx={{ px: 2, py: 1.75, pl: 6.5 }}>{children}</Box>
      </TableCell>
    </TableRow>
  );
}

// SectionLabel names a block inside an expanded row ("ACTIVE WORKERS · 4").
export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <Box
      component="h3"
      sx={{
        m: 0,
        mb: 1,
        typography: "caption",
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

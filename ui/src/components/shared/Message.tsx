// Message stands in for content there is none of: an empty list or panel
// (a title, an optional mark before it such as a StateDot, and a line of
// explanation), or the load error when no data ever arrived
// (role="alert"). MessageRow is the same as one table cell across every
// column, in place of a table's rows.
import { ReactNode } from "react";
import Box from "@mui/material/Box";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { iconSize } from "../../theme";

export interface MessageProps {
  title?: ReactNode;
  mark?: ReactNode;
  // A load error: the children are the message, in the error colour.
  error?: boolean;
  children?: ReactNode;
}

export default function Message({ title, mark, error, children }: MessageProps) {
  if (error) {
    return (
      <Box
        role="alert"
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          gap: 1,
          px: 2,
          py: 4,
          color: "error.main",
        }}
      >
        <ErrorOutlineIcon
          aria-hidden="true"
          sx={{ fontSize: iconSize("md"), mt: "1px" }}
        />
        <span>{children}</span>
      </Box>
    );
  }
  return (
    <Box sx={{ px: 2, py: 5, textAlign: "center", color: "text.secondary" }}>
      {title && (
        <Box
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 1,
            fontWeight: 600,
            color: "text.primary",
          }}
        >
          {mark}
          <span>{title}</span>
        </Box>
      )}
      {children && (
        <Box
          sx={{
            mt: 0.5,
            typography: "caption",
            maxWidth: 480,
            mx: "auto",
            lineHeight: 1.6,
          }}
        >
          {children}
        </Box>
      )}
    </Box>
  );
}

export function MessageRow({
  colSpan,
  ...props
}: MessageProps & { colSpan: number }) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        sx={{ height: "auto", p: 0, borderBottom: 0 }}
      >
        <Message {...props} />
      </TableCell>
    </TableRow>
  );
}

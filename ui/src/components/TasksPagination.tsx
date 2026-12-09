// TasksPagination is the footer of a task table: the rows per page (the
// taskRowsPerPage setting), the range shown, and first/previous/next/last.
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import FirstPageIcon from "@mui/icons-material/FirstPage";
import LastPageIcon from "@mui/icons-material/LastPage";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { useId } from "react";
import { rowsPerPageOptions } from "../settings";
import { iconSize } from "../theme";
import { formatCount } from "./queueFormat";

interface Props {
  count: number; // tasks in the list
  page: number; // zero-based
  rowsPerPage: number;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rowsPerPage: number) => void;
}


export default function TasksPagination({
  count,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
}: Props) {
  const labelId = useId();
  const lastPage = Math.max(0, Math.ceil(count / rowsPerPage) - 1);
  const from = count === 0 ? 0 : page * rowsPerPage + 1;
  const to = Math.min((page + 1) * rowsPerPage, count);
  const pageButton = (
    label: string,
    target: number,
    disabled: boolean,
    icon: React.ReactNode
  ) => (
    <IconButton
      size="small"
      aria-label={label}
      disabled={disabled}
      onClick={() => onPageChange(target)}
      sx={{ p: 0.25 }}
    >
      {icon}
    </IconButton>
  );
  return (
    <Box
      component="nav"
      aria-label="Pagination"
      sx={(theme) => ({
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        height: theme.shell.density.panelHead,
        px: 1.5,
        borderTop: 1,
        borderColor: "divider",
        typography: "caption",
        color: "text.secondary",
      })}
    >
      <span id={labelId}>Rows per page</span>
      <Select
        size="small"
        variant="standard"
        disableUnderline
        labelId={labelId}
        value={rowsPerPage}
        onChange={(e) => onRowsPerPageChange(Number(e.target.value))}
        sx={{ typography: "mono", "& .MuiSelect-select": { py: 0 } }}
      >
        {rowsPerPageOptions.map((n) => (
          <MenuItem key={n} value={n} dense sx={{ typography: "mono" }}>
            {n}
          </MenuItem>
        ))}
      </Select>
      <Box sx={{ flex: 1 }} />
      <Box component="span" sx={{ typography: "mono" }}>
        {formatCount(from)}–{formatCount(to)} of {formatCount(count)}
      </Box>
      <Box sx={{ display: "flex", gap: 0.25 }}>
        {pageButton("First page", 0, page === 0, <FirstPageIcon sx={{ fontSize: iconSize("lg") }} />)}
        {pageButton("Previous page", page - 1, page === 0, <ChevronLeftIcon sx={{ fontSize: iconSize("lg") }} />)}
        {pageButton("Next page", page + 1, page >= lastPage, <ChevronRightIcon sx={{ fontSize: iconSize("lg") }} />)}
        {pageButton("Last page", lastPage, page >= lastPage, <LastPageIcon sx={{ fontSize: iconSize("lg") }} />)}
      </Box>
    </Box>
  );
}

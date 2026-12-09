// SearchBox is a one-line text box behind a search icon, in mono: the queue
// page's "Go to task ID ↵" box and the Redis INFO filter. The box is the
// InputBase root, so the theme's input focus ring (theme/index.ts) goes
// around the whole box.
import { KeyboardEvent, ReactNode } from "react";
import InputBase from "@mui/material/InputBase";
import SearchIcon from "@mui/icons-material/Search";
import { iconSize } from "../../theme";

interface Props {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  placeholder: string;
  label: string; // the accessible name
  width: number; // px
  height?: number; // px
  end?: ReactNode; // after the text, e.g. a key hint
}

export default function SearchBox({
  value,
  onChange,
  onKeyDown,
  placeholder,
  label,
  width,
  height = 30,
  end,
}: Props) {
  return (
    <InputBase
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      startAdornment={
        <SearchIcon
          aria-hidden="true"
          sx={{ fontSize: iconSize("sm"), color: "text.secondary" }}
        />
      }
      endAdornment={end}
      slotProps={{ input: { "aria-label": label } }}
      sx={{
        gap: 0.75,
        height,
        width,
        px: 1,
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        bgcolor: "background.paper",
        typography: "mono",
        "& input": { p: 0 },
      }}
    />
  );
}

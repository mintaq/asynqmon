// TaskIdSearch is the toolbar's "Go to task ID ↵" box: Enter opens that
// task's page. It doesn't filter the list (the API can't).
import { useState } from "react";
import { useNavigate } from "react-router";
import Box from "@mui/material/Box";
import InputBase from "@mui/material/InputBase";
import SearchIcon from "@mui/icons-material/Search";
import { taskDetailsPath } from "../paths";
import { iconSize, microFontSize } from "../theme";

export default function TaskIdSearch({ qname }: { qname: string }) {
  const navigate = useNavigate();
  const [id, setId] = useState("");
  return (
    <Box
      sx={(theme) => ({
        display: "flex",
        alignItems: "center",
        gap: 0.75,
        height: 30,
        width: 260,
        px: 1,
        border: 1,
        borderColor: "divider",
        borderRadius: `${theme.shape.borderRadius}px`,
        bgcolor: "background.paper",
        "&:focus-within": { borderColor: "accent" },
        // The box shows the focus; the input needs no ring of its own.
        "& input:focus-visible": { outline: "none" },
      })}
    >
      <SearchIcon sx={{ fontSize: iconSize("sm"), color: "text.secondary" }} />
      <InputBase
        value={id}
        onChange={(e) => setId(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && id.trim()) {
            navigate(taskDetailsPath(qname, id.trim()));
          }
        }}
        placeholder="Go to task ID"
        inputProps={{ "aria-label": "Go to task ID" }}
        sx={{ flex: 1, typography: "mono", "& input": { p: 0 } }}
      />
      <Box
        component="kbd"
        aria-hidden="true"
        sx={(theme) => ({
          fontSize: microFontSize,
          color: "text.secondary",
          border: 1,
          borderColor: "divider",
          borderRadius: `${theme.shell.radius.chip}px`,
          px: 0.5,
        })}
      >
        ↵
      </Box>
    </Box>
  );
}

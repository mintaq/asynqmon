// TaskIdSearch is the toolbar's "Go to task ID ↵" box: Enter opens that
// task's page. It doesn't filter the list (the API can't).
import { useState } from "react";
import { useNavigate } from "react-router";
import Box from "@mui/material/Box";
import SearchBox from "./shared/SearchBox";
import { taskDetailsPath } from "../paths";
import { microFontSize } from "../theme";

export default function TaskIdSearch({ qname }: { qname: string }) {
  const navigate = useNavigate();
  const [id, setId] = useState("");
  return (
    <SearchBox
      value={id}
      onChange={setId}
      onKeyDown={(e) => {
        if (e.key === "Enter" && id.trim()) {
          navigate(taskDetailsPath(qname, id.trim()));
        }
      }}
      placeholder="Go to task ID"
      label="Go to task ID"
      width={260}
      end={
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
      }
    />
  );
}

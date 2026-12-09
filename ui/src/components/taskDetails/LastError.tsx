import { useId } from "react";
import Box from "@mui/material/Box";
import { alpha } from "@mui/material/styles";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { iconSize, isDarkTheme } from "../../theme";
import { localTime, timeAgo } from "../../utils";
import CopyButton from "./CopyButton";

// LastError is the task's last error in full, across the page: every line
// in mono, when it failed (local time, then how long ago) and a copy button.
export default function LastError({
  message,
  at,
}: {
  message: string;
  at: string;
}) {
  const titleId = useId();
  return (
    <Box
      component="section"
      aria-labelledby={titleId}
      sx={(theme) => ({
        mb: theme.shell.gap,
        border: 1,
        borderColor: alpha(theme.palette.error.main, 0.35),
        borderRadius: 1,
        bgcolor: alpha(
          theme.palette.error.main,
          isDarkTheme(theme) ? 0.1 : 0.05
        ),
        overflow: "hidden",
      })}
    >
      <Box
        sx={(theme) => ({
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 1.5,
          minHeight: theme.shell.density.row,
        })}
      >
        <ErrorOutlineIcon
          aria-hidden="true"
          sx={{ fontSize: iconSize("md"), color: "error.main" }}
        />
        <Box
          component="h2"
          id={titleId}
          sx={{
            m: 0,
            fontSize: "inherit",
            fontWeight: 600,
            color: "error.main",
          }}
        >
          Last error
        </Box>
        {at && (
          <Box
            component="span"
            sx={{ typography: "caption", color: "text.secondary" }}
          >
            <Box component="time" dateTime={at} sx={{ typography: "mono" }}>
              {localTime(at)}
            </Box>
            {` · ${timeAgo(at)}`}
          </Box>
        )}
        <Box sx={{ flex: 1 }} />
        <CopyButton text={message} what="error" />
      </Box>
      <Box
        component="pre"
        sx={{
          m: 0,
          px: 1.5,
          pb: 1.5,
          typography: "mono",
          lineHeight: 1.6,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        {message}
      </Box>
    </Box>
  );
}

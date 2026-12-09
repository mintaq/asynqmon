// StaleDataNotice is the one line shown when a poll failed but older data is
// still on screen: the data stays, and this line says how old it is. With no
// data at all, a screen shows its own load error instead.
import Box from "@mui/material/Box";
import { alpha } from "@mui/material/styles";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { AxiosError } from "axios";
import { iconSize, isDarkTheme } from "../../theme";
import { timeAgoUnix, toErrorString } from "../../utils";

export default function StaleDataNotice({
  error,
  updatedAt,
}: {
  error: AxiosError<string> | null;
  updatedAt: number; // ms since epoch, as Query's dataUpdatedAt
}) {
  if (!error) return null;
  return (
    <Box
      role="alert"
      sx={(theme) => ({
        display: "flex",
        alignItems: "center",
        gap: 1,
        px: 1.5,
        minHeight: theme.shell.density.head,
        fontSize: theme.typography.caption.fontSize,
        color: "text.primary",
        bgcolor: alpha(theme.palette.error.main, isDarkTheme(theme) ? 0.12 : 0.06),
        borderBottom: 1,
        borderColor: alpha(theme.palette.error.main, 0.35),
      })}
    >
      <ErrorOutlineIcon sx={{ fontSize: iconSize("sm"), color: "error.main" }} />
      <span>
        Could not refresh: {toErrorString(error)}
        <Box component="span" sx={{ color: "text.secondary" }}>
          {" · showing data from "}
          {updatedAt ? timeAgoUnix(updatedAt / 1000) : "earlier"}
        </Box>
      </span>
    </Box>
  );
}

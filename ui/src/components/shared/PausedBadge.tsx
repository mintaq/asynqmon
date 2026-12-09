// PausedBadge marks a paused queue next to its name: on the Dashboard's
// queue table and in the queue page's h1.
import Box from "@mui/material/Box";
import { microFontSize } from "../../theme";

export default function PausedBadge() {
  return (
    <Box
      component="span"
      sx={(theme) => ({
        display: "inline-flex",
        alignItems: "center",
        flexShrink: 0,
        height: 18,
        px: 0.75,
        borderRadius: `${theme.shell.radius.chip}px`,
        border: 1,
        borderColor: "borderStrong",
        color: "text.secondary",
        fontFamily: theme.typography.fontFamily,
        fontSize: microFontSize,
        fontWeight: 600,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        lineHeight: 1,
      })}
    >
      Paused
    </Box>
  );
}

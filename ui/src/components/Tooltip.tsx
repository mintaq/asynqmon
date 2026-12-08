import { styled } from "@mui/material/styles";
import Tooltip, { TooltipProps, tooltipClasses } from "@mui/material/Tooltip";

// Tooltip with a light background, for longer help texts. The tooltip is
// rendered in a portal, so the styles go on the popper through its className.
export default styled(({ className, ...props }: TooltipProps) => (
  <Tooltip {...props} classes={{ popper: className }} />
))(({ theme }) => ({
  [`& .${tooltipClasses.tooltip}`]: {
    backgroundColor: theme.shell.lightTooltip.background,
    color: theme.shell.lightTooltip.text,
    maxWidth: 400,
    fontSize: theme.typography.pxToRem(12),
    border: `1px solid ${theme.shell.lightTooltip.border}`,
  },
}));

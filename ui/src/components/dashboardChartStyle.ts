// The look of the Dashboard's two charts, from the theme: muted mono tick
// labels (drawn with fill only; a stroke makes tick text bold and blurry),
// border-coloured grid and axis lines, and a tooltip on the panel surface.
import { useTheme } from "@mui/material/styles";

export function useDashboardChartStyle() {
  const theme = useTheme();
  const { palette, typography } = theme;
  return {
    tick: {
      fill: palette.text.secondary,
      fontSize: typography.micro.fontSize,
      fontFamily: typography.mono.fontFamily,
    },
    line: palette.divider,
    tooltip: {
      contentStyle: {
        background: palette.background.paper,
        border: `1px solid ${palette.divider}`,
        borderRadius: theme.shape.borderRadius,
        fontSize: typography.caption.fontSize,
        fontFamily: typography.fontFamily,
        color: palette.text.primary,
      },
      itemStyle: { fontFamily: typography.mono.fontFamily, padding: 0 },
      cursor: { fill: palette.background.sunken },
    },
  };
}

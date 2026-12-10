// The look of the Dashboard's two charts, from the theme: muted mono tick
// labels (drawn with fill only; a stroke makes tick text bold and blurry),
// border-coloured grid and axis lines, and a tooltip on the panel surface.
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { tokens } from "../theme/tokens";
import { formatAxisCount } from "./queueFormat";

// How long a bar takes to move to its new value after a poll: short enough
// to finish well before the next poll (1s at the fastest), long enough that
// the eye follows the change instead of seeing the bar jump.
const barTransitionMs = 400;

// Every JetBrains Mono glyph advances 0.6em, so one tick character is this
// many px wide, and a label's width follows from its length.
const tickCharPx = tokens.typography.microFontSize * 0.6;

export function useDashboardChartStyle() {
  const theme = useTheme();
  const { palette, typography } = theme;
  // Users who ask for less motion get the bars at their new value at once.
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)", {
    noSsr: true,
  });
  return {
    tick: {
      fill: palette.text.secondary,
      fontSize: typography.micro.fontSize,
      fontFamily: typography.mono.fontFamily,
    },
    tickCharPx,
    line: palette.divider,
    // Spread on every <Bar>: Recharts moves each bar from its previous value
    // to the new one (matched by index), and skips the animation when a
    // render brings the same data.
    bar: {
      isAnimationActive: !reducedMotion,
      animationDuration: barTransitionMs,
      animationEasing: "ease-out",
    } as const,
    // A count axis: short labels, so a million fits the axis width.
    countTickFormatter: (value: number) => formatAxisCount(value),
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
      // The tooltip slides to the hovered bar; it must not also slide each
      // time a poll redraws the chart under a still mouse.
      isAnimationActive: false,
    },
  };
}

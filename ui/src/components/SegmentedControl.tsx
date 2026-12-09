// SegmentedControl is a row of joined buttons of which one is chosen: the
// Settings choices (theme, rows per page), the Dashboard's processed chart
// range and the Metrics time windows. Each button has aria-pressed; value
// null chooses none (a custom Metrics window).
import ToggleButton, { toggleButtonClasses } from "@mui/material/ToggleButton";
import ToggleButtonGroup, {
  toggleButtonGroupClasses,
} from "@mui/material/ToggleButtonGroup";
import { SxProps, Theme } from "@mui/material/styles";

interface Props<T extends string | number> {
  options: readonly (readonly [label: string, value: T])[];
  value: T | null;
  onChange: (value: T) => void;
  "aria-label": string;
  mono?: boolean; // labels in the mono font (numbers, durations)
}

const groupSx: SxProps<Theme> = (theme) => ({
  height: 28,
  bgcolor: "background.paper",
  [`& .${toggleButtonGroupClasses.grouped}`]: {
    px: 1.25,
    py: 0,
    border: 1,
    borderColor: "divider",
    fontSize: theme.typography.caption.fontSize,
    fontWeight: 400,
    lineHeight: 1,
    color: "text.secondary",
    "&:hover": { bgcolor: "background.sunken", color: "text.primary" },
    [`&.${toggleButtonClasses.selected}`]: {
      bgcolor: "background.sunken",
      color: "text.primary",
      fontWeight: 600,
    },
  },
});

export default function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  mono = false,
  ...rest
}: Props<T>) {
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={value}
      // A click on the chosen button would unchoose it (value null): keep it.
      onChange={(_, v: T | null) => v !== null && onChange(v)}
      aria-label={rest["aria-label"]}
      sx={groupSx}
    >
      {options.map(([label, v]) => (
        <ToggleButton
          key={String(v)}
          value={v}
          sx={
            mono
              ? (theme) => ({ fontFamily: theme.typography.mono.fontFamily })
              : undefined
          }
        >
          {label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

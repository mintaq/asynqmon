// MetricsFetchControls is the Metrics page's control bar: the window length
// (1h … 30d), a step back or forward by one window, Live (the window ends
// now and follows the clock), v0.7.2's custom window controls (a typed end
// time or duration, shifts of 5m to 2h, freeze at now) and the queue
// filter.
import React from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import Popover from "@mui/material/Popover";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import TuneIcon from "@mui/icons-material/Tune";
import dayjs from "dayjs";
import { focusManager } from "@tanstack/react-query";
import {
  currentUnixtime,
  formatDuration,
  localTime,
  parseDuration,
} from "../utils";
import { useSettings } from "../settings";
import SegmentedControl from "./SegmentedControl";
import { iconSize, microFontSize, radius } from "../theme";

const minute = 60;
const hour = 60 * minute;
const day = 24 * hour;

// The shifts of the custom window, largest first (v0.7.2's).
const shiftSteps = [
  ["2h", 2 * hour],
  ["1h", hour],
  ["30m", 30 * minute],
  ["15m", 15 * minute],
  ["5m", 5 * minute],
] as const;

export const durationOptions = [
  ["1h", hour],
  ["6h", 6 * hour],
  ["1d", day],
  ["8d", 8 * day],
  ["30d", 30 * day],
] as const;

interface Props {
  // The window: its end in unix time (seconds) and its length in seconds.
  // Live, the end is now and moves every poll interval.
  endTimeSec: number;
  durationSec: number;
  live: boolean;
  // isEndTimeFixed false means live.
  onEndTimeChange: (t: number, isEndTimeFixed: boolean) => void;
  onDurationChange: (d: number) => void;

  // Every queue, and the ones picked (none picked: every queue).
  queues: string[];
  selectedQueues: string[];
  onToggleQueue: (qname: string) => void;
  onClearQueues: () => void;
  colorOf: (qname: string) => string;
}

const stepButtonSx = {
  p: 0.25,
  border: 1,
  borderColor: "divider",
  borderRadius: 1,
} as const;

export default function MetricsFetchControls(props: Props) {
  const { pollInterval } = useSettings();
  const { live, endTimeSec, durationSec } = props;

  // Live, the window moves to now every poll interval, and the new window is
  // a new query key, which Query fetches even in a hidden tab. So the window
  // stands still while the tab is hidden (#5: polling stops when the tab is
  // hidden) and moves once when it comes back. focusManager is what Query's
  // own polling uses to tell.
  const onEndTimeChangeRef = React.useRef(props.onEndTimeChange);
  React.useEffect(() => {
    onEndTimeChangeRef.current = props.onEndTimeChange;
  });
  React.useEffect(() => {
    if (!live) {
      return;
    }
    const moveToNow = () =>
      onEndTimeChangeRef.current(currentUnixtime(), /*isEndTimeFixed=*/ false);
    const startTicking = () =>
      setInterval(() => {
        if (focusManager.isFocused()) {
          moveToNow();
        }
      }, pollInterval * 1000);
    let id = startTicking();
    // On return, the window moves at once and the next move is a whole poll
    // interval later, not wherever the old interval's phase falls.
    const unsubscribe = focusManager.subscribe((focused) => {
      if (focused) {
        clearInterval(id);
        moveToNow();
        id = startTicking();
      }
    });
    return () => {
      clearInterval(id);
      unsubscribe();
    };
  }, [live, pollInterval]);

  // A move that reaches now goes live. Within one poll interval of now
  // counts: a step back and then forward lands where Live was a few seconds
  // ago, and Live would have moved no further yet.
  const moveEnd = (deltaSec: number) => {
    const now = currentUnixtime();
    const end = endTimeSec + deltaSec;
    if (end >= now - pollInterval) {
      props.onEndTimeChange(now, /*isEndTimeFixed=*/ false);
    } else {
      props.onEndTimeChange(end, /*isEndTimeFixed=*/ true);
    }
  };
  const step = (direction: -1 | 1) => moveEnd(direction * durationSec);

  const preset = durationOptions.find(([, d]) => d === durationSec);
  return (
    <Box
      sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1.5 }}
    >
      <SegmentedControl
        aria-label="Window"
        mono
        options={durationOptions}
        value={preset ? preset[1] : null}
        onChange={props.onDurationChange}
      />
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
        <IconButton
          size="small"
          aria-label="Earlier"
          onClick={() => step(-1)}
          sx={stepButtonSx}
        >
          <ChevronLeftIcon sx={{ fontSize: iconSize("lg") }} />
        </IconButton>
        <Box
          sx={{
            typography: "mono",
            color: "text.secondary",
            px: 0.75,
            minWidth: 220,
            textAlign: "center",
          }}
        >
          {formatTime(endTimeSec - durationSec)} →{" "}
          {live ? "now" : formatTime(endTimeSec)}
        </Box>
        <IconButton
          size="small"
          aria-label="Later"
          disabled={live}
          onClick={() => step(1)}
          sx={stepButtonSx}
        >
          <ChevronRightIcon sx={{ fontSize: iconSize("lg") }} />
        </IconButton>
        <Button
          size="small"
          variant="outlined"
          color={live ? "primary" : "inherit"}
          aria-pressed={live}
          onClick={() =>
            !live && props.onEndTimeChange(currentUnixtime(), false)
          }
          sx={{
            ml: 0.5,
            height: 28,
            gap: 0.75,
            borderColor: live ? undefined : "divider",
          }}
        >
          <Box
            component="span"
            sx={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              bgcolor: live ? "accent" : "transparent",
              border: live ? 0 : 1.5,
              borderColor: "text.secondary",
            }}
          />
          Live
        </Button>
        <CustomWindow
          endTimeSec={endTimeSec}
          durationSec={durationSec}
          live={live}
          isPreset={preset !== undefined}
          moveEnd={moveEnd}
          onEndTimeChange={props.onEndTimeChange}
          onDurationChange={props.onDurationChange}
        />
      </Box>
      <Box sx={{ flex: 1 }} />
      <QueueFilter {...props} />
    </Box>
  );
}

interface CustomWindowProps {
  endTimeSec: number;
  durationSec: number;
  live: boolean;
  isPreset: boolean; // the duration is one of the window buttons
  moveEnd: (deltaSec: number) => void;
  onEndTimeChange: (t: number, isEndTimeFixed: boolean) => void;
  onDurationChange: (d: number) => void;
}

// CustomWindow is v0.7.2's custom time controls, in a popover: shifts of
// 5m to 2h either way, a typed end time (or freeze at now), and a typed
// duration. Its button names a custom duration.
function CustomWindow(props: CustomWindowProps) {
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const titleId = React.useId();
  const custom = props.isPreset ? null : formatDuration(props.durationSec);
  return (
    <>
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        aria-label={custom ? `Custom window: ${custom}` : "Custom window"}
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        startIcon={<TuneIcon />}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{
          height: 28,
          borderColor: custom ? "borderStrong" : "divider",
          bgcolor: custom ? "background.sunken" : undefined,
          fontWeight: custom ? 600 : 500,
          typography: custom ? "mono" : undefined,
        }}
      >
        {custom ?? "Custom"}
      </Button>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          paper: {
            role: "dialog",
            "aria-labelledby": titleId,
            variant: "outlined",
            elevation: 0,
            sx: { mt: 0.5, p: 2, width: 440 },
          },
        }}
      >
        <Box component="h2" id={titleId} sx={{ typography: "h3", m: 0, mb: 1.5 }}>
          Custom window
        </Box>
        <CustomWindowForm {...props} />
      </Popover>
    </>
  );
}

// Mounted while the popover is open, so its fields start from the window
// on screen each time it opens.
function CustomWindowForm(props: CustomWindowProps) {
  const [endText, setEndText] = React.useState(
    props.live ? "" : localTime(dayjs.unix(props.endTimeSec).toISOString())
  );
  const [durationText, setDurationText] = React.useState(
    formatDuration(props.durationSec)
  );
  const [endError, setEndError] = React.useState("");
  const [durationError, setDurationError] = React.useState("");

  const applyEnd = () => {
    const t = dayjs(endText.trim());
    if (!endText.trim() || !t.isValid()) {
      setEndError("End time invalid");
      return;
    }
    setEndError("");
    props.onEndTimeChange(t.unix(), /*isEndTimeFixed=*/ true);
  };
  const applyDuration = () => {
    try {
      props.onDurationChange(parseDuration(durationText));
      setDurationError("");
    } catch {
      setDurationError("Duration invalid");
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Box>
        <FieldLabel>Shift the window</FieldLabel>
        <Box
          role="group"
          aria-label="Shift the window"
          sx={{ display: "flex", alignItems: "center", gap: 0.25 }}
        >
          {shiftSteps.map(([label, sec]) => (
            <ShiftButton
              key={`back-${label}`}
              label={label}
              direction="back"
              onClick={() => props.moveEnd(-sec)}
            />
          ))}
          <Box sx={{ flex: 1 }} />
          {[...shiftSteps].reverse().map(([label, sec]) => (
            <ShiftButton
              key={`forward-${label}`}
              label={label}
              direction="forward"
              onClick={() => props.moveEnd(sec)}
            />
          ))}
        </Box>
      </Box>
      <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
        <TextField
          label="End time (local)"
          value={endText}
          onChange={setEndText}
          onEnter={applyEnd}
          placeholder={props.live ? "now (live)" : "YYYY-MM-DD HH:mm:ss"}
          hint="YYYY-MM-DD HH:mm:ss, then Enter"
          error={endError}
        />
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          onClick={() =>
            props.onEndTimeChange(currentUnixtime(), /*isEndTimeFixed=*/ true)
          }
          sx={{ mt: 2.5, height: 28, flexShrink: 0, borderColor: "divider" }}
        >
          Freeze at now
        </Button>
      </Box>
      <TextField
        label="Duration"
        value={durationText}
        onChange={setDurationText}
        onEnter={applyDuration}
        placeholder="90m"
        hint="45s, 90m or 2h, then Enter"
        error={durationError}
      />
    </Box>
  );
}

function FieldLabel({ children, htmlFor }: { children: string; htmlFor?: string }) {
  return (
    <Box
      component={htmlFor ? "label" : "div"}
      htmlFor={htmlFor}
      sx={{ display: "block", typography: "caption", color: "text.secondary", mb: 0.5 }}
    >
      {children}
    </Box>
  );
}

// A labelled one-line text box that applies on Enter, with a hint under it
// that turns into the error once the text can't be read.
function TextField(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onEnter: () => void;
  placeholder: string;
  hint: string;
  error: string;
}) {
  const id = React.useId();
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      <InputBase
        id={id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") props.onEnter();
        }}
        placeholder={props.placeholder}
        error={props.error !== ""}
        slotProps={{
          input: { "aria-describedby": `${id}-hint`, "aria-invalid": props.error !== "" },
        }}
        sx={{
          width: "100%",
          height: 28,
          px: 1,
          border: 1,
          borderColor: props.error ? "error.main" : "divider",
          borderRadius: 1,
          typography: "mono",
          "& input": { p: 0 },
        }}
      />
      <Box
        id={`${id}-hint`}
        sx={{
          mt: 0.5,
          typography: "caption",
          color: props.error ? "error.main" : "text.secondary",
        }}
      >
        {props.error || props.hint}
      </Box>
    </Box>
  );
}

function ShiftButton({
  label,
  direction,
  onClick,
}: {
  label: string;
  direction: "back" | "forward";
  onClick: () => void;
}) {
  const Icon = direction === "back" ? ChevronLeftIcon : ChevronRightIcon;
  return (
    <ButtonBase
      aria-label={`${direction === "back" ? "Back" : "Forward"} ${label}`}
      onClick={onClick}
      sx={(theme) => ({
        height: 24,
        px: 0.5,
        typography: "mono",
        fontSize: microFontSize,
        color: "text.secondary",
        border: 1,
        borderColor: "divider",
        borderRadius: `${theme.shell.radius.chip}px`,
        flexDirection: direction === "back" ? "row" : "row-reverse",
        "&:hover": { color: "text.primary", borderColor: "borderStrong" },
      })}
    >
      <Icon sx={{ fontSize: iconSize("xs") }} />
      {label}
    </ButtonBase>
  );
}

function QueueFilter({
  queues,
  selectedQueues,
  onToggleQueue,
  onClearQueues,
  colorOf,
}: Props) {
  const labelId = React.useId();
  const none = selectedQueues.length === 0;
  return (
    <Box
      role="group"
      aria-labelledby={labelId}
      sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}
    >
      <Box id={labelId} sx={{ typography: "caption", color: "text.secondary", mr: 0.5 }}>
        Queues
      </Box>
      {queues.map((qname) => {
        const on = selectedQueues.includes(qname);
        return (
          <ButtonBase
            key={qname}
            aria-pressed={on}
            onClick={() => onToggleQueue(qname)}
            sx={(theme) => ({
              height: 24,
              px: 1,
              gap: 0.75,
              typography: "mono",
              fontSize: microFontSize,
              borderRadius: `${theme.shell.radius.chip}px`,
              border: 1,
              borderColor: on ? "borderStrong" : "divider",
              bgcolor: on ? "background.sunken" : "transparent",
              color: on || none ? "text.primary" : "text.secondary",
              fontWeight: on ? 600 : 400,
              "&:hover": { color: "text.primary", borderColor: "borderStrong" },
            })}
          >
            <Box
              component="span"
              aria-hidden
              sx={{
                width: 10,
                height: 3,
                borderRadius: radius("indicator"),
                backgroundColor: colorOf(qname),
              }}
            />
            {qname}
          </ButtonBase>
        );
      })}
      {!none && (
        <Button
          size="small"
          color="inherit"
          aria-label="All queues"
          onClick={onClearQueues}
          sx={{ minWidth: 0, typography: "caption", color: "text.secondary" }}
        >
          all
        </Button>
      )}
    </Box>
  );
}

function formatTime(unixtime: number): string {
  return dayjs.unix(unixtime).format("MM-DD HH:mm");
}

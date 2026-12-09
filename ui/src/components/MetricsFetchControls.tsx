// MetricsFetchControls is the Metrics page's control bar: the window length
// (1h … 30d), a step back or forward by one window, Live (the window ends
// now and follows the clock), and the queue filter.
import React from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import dayjs from "dayjs";
import { focusManager } from "@tanstack/react-query";
import { currentUnixtime } from "../utils";
import { useSettings } from "../settings";
import SegmentedControl from "./SegmentedControl";
import { iconSize, microFontSize, radius } from "../theme";

const hour = 60 * 60;
const day = 24 * hour;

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

  // A step that reaches now goes live. Within one poll interval of now
  // counts: a step back and then forward lands where Live was a few seconds
  // ago, and Live would have moved no further yet.
  const step = (direction: -1 | 1) => {
    const now = currentUnixtime();
    const end = endTimeSec + direction * durationSec;
    if (end >= now - pollInterval) {
      props.onEndTimeChange(now, /*isEndTimeFixed=*/ false);
    } else {
      props.onEndTimeChange(end, /*isEndTimeFixed=*/ true);
    }
  };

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
      </Box>
      <Box sx={{ flex: 1 }} />
      <QueueFilter {...props} />
    </Box>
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

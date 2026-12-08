import React from "react";
import { Theme } from "@mui/material/styles";
import Box from "@mui/material/Box";
import Button, { ButtonProps } from "@mui/material/Button";
import ButtonGroup from "@mui/material/ButtonGroup";
import IconButton from "@mui/material/IconButton";
import Popover from "@mui/material/Popover";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormControl from "@mui/material/FormControl";
import FormGroup from "@mui/material/FormGroup";
import FormLabel from "@mui/material/FormLabel";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import ArrowLeftIcon from "@mui/icons-material/ArrowLeft";
import ArrowRightIcon from "@mui/icons-material/ArrowRight";
import FilterListIcon from "@mui/icons-material/FilterList";
import dayjs from "dayjs";
import { focusManager } from "@tanstack/react-query";
import { currentUnixtime, parseDuration } from "../utils";
import { useSettings } from "../settings";
import { isDarkTheme } from "../theme";

interface Props {
  // Specifies the endtime in Unix time seconds.
  endTimeSec: number;
  onEndTimeChange: (t: number, isEndTimeFixed: boolean) => void;

  // Specifies the duration in seconds.
  durationSec: number;
  onDurationChange: (d: number, isEndTimeFixed: boolean) => void;

  // All available queues.
  queues: string[];
  // Selected queues.
  selectedQueues: string[];
  addQueue: (qname: string) => void;
  removeQueue: (qname: string) => void;
}

interface State {
  endTimeOption: EndTimeOption;
  durationOption: DurationOption;
  customEndTime: string; // text shown in input field
  customDuration: string; // text shown in input field
  customEndTimeError: string;
  customDurationError: string;
}

type EndTimeOption = "real_time" | "freeze_at_now" | "custom";
type DurationOption = "1h" | "6h" | "1d" | "8d" | "30d" | "custom";

const shiftButtonsSx = { display: "flex", alignItems: "center" } as const;

const formControlSx = { width: "100%", m: 0 } as const;

// lineHeight 1 is MUI v4's FormLabel line height (MUI 9's is 1.4375em).
const formLabelSx = {
  fontSize: 14,
  fontWeight: 500,
  lineHeight: 1,
  mb: 1,
} as const;

const formControlLabelSlotProps = {
  typography: { sx: { fontSize: 14 } },
} as const;

// minute, hour, day in seconds
const minute = 60;
const hour = 60 * minute;
const day = 24 * hour;

function getInitialState(endTimeSec: number, durationSec: number): State {
  let endTimeOption: EndTimeOption = "real_time";
  let customEndTime = "";
  let durationOption: DurationOption = "1h";
  let customDuration = "";

  const now = currentUnixtime();
  // Account for 1s difference, may just happen to elapse 1s
  // between the parent component's render and this component's render.
  if (now <= endTimeSec && endTimeSec <= now + 1) {
    endTimeOption = "real_time";
  } else {
    endTimeOption = "custom";
    customEndTime = new Date(endTimeSec * 1000).toISOString();
  }

  switch (durationSec) {
    case 1 * hour:
      durationOption = "1h";
      break;
    case 6 * hour:
      durationOption = "6h";
      break;
    case 1 * day:
      durationOption = "1d";
      break;
    case 8 * day:
      durationOption = "8d";
      break;
    case 30 * day:
      durationOption = "30d";
      break;
    default:
      durationOption = "custom";
      customDuration = durationSec + "s";
  }

  return {
    endTimeOption,
    customEndTime,
    customEndTimeError: "",
    durationOption,
    customDuration,
    customDurationError: "",
  };
}

function MetricsFetchControls(props: Props) {
  const { pollInterval } = useSettings();
  const [state, setState] = React.useState<State>(
    getInitialState(props.endTimeSec, props.durationSec)
  );
  const [timePopoverAnchorElem, setTimePopoverAnchorElem] =
    React.useState<HTMLButtonElement | null>(null);

  const [queuePopoverAnchorElem, setQueuePopoverAnchorElem] =
    React.useState<HTMLButtonElement | null>(null);

  const handleEndTimeOptionChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const selectedOpt = (event.target as HTMLInputElement)
      .value as EndTimeOption;
    setState((prevState) => ({
      ...prevState,
      endTimeOption: selectedOpt,
      customEndTime: "",
      customEndTimeError: "",
    }));
    switch (selectedOpt) {
      case "real_time":
        props.onEndTimeChange(currentUnixtime(), /*isEndTimeFixed=*/ false);
        break;
      case "freeze_at_now":
        props.onEndTimeChange(currentUnixtime(), /*isEndTimeFixed=*/ true);
        break;
      case "custom":
      // No-op
    }
  };

  const handleDurationOptionChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const selectedOpt = (event.target as HTMLInputElement)
      .value as DurationOption;
    setState((prevState) => ({
      ...prevState,
      durationOption: selectedOpt,
      customDuration: "",
      customDurationError: "",
    }));
    const isEndTimeFixed = state.endTimeOption !== "real_time";
    switch (selectedOpt) {
      case "1h":
        props.onDurationChange(1 * hour, isEndTimeFixed);
        break;
      case "6h":
        props.onDurationChange(6 * hour, isEndTimeFixed);
        break;
      case "1d":
        props.onDurationChange(1 * day, isEndTimeFixed);
        break;
      case "8d":
        props.onDurationChange(8 * day, isEndTimeFixed);
        break;
      case "30d":
        props.onDurationChange(30 * day, isEndTimeFixed);
        break;
      case "custom":
      // No-op
    }
  };

  const handleCustomDurationChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    event.persist(); // https://reactjs.org/docs/legacy-event-pooling.html
    setState((prevState) => ({
      ...prevState,
      customDuration: event.target.value,
    }));
  };

  const handleCustomEndTimeChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    event.persist(); // https://reactjs.org/docs/legacy-event-pooling.html
    setState((prevState) => ({
      ...prevState,
      customEndTime: event.target.value,
    }));
  };

  const handleCustomDurationKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === "Enter") {
      try {
        const d = parseDuration(state.customDuration);
        setState((prevState) => ({
          ...prevState,
          durationOption: "custom",
          customDurationError: "",
        }));
        props.onDurationChange(d, state.endTimeOption !== "real_time");
      } catch (error) {
        setState((prevState) => ({
          ...prevState,
          customDurationError: "Duration invalid",
        }));
      }
    }
  };

  const handleCustomEndTimeKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === "Enter") {
      const timeUsecOrNaN = Date.parse(state.customEndTime);
      if (isNaN(timeUsecOrNaN)) {
        setState((prevState) => ({
          ...prevState,
          customEndTimeError: "End time invalid",
        }));
        return;
      }
      setState((prevState) => ({
        ...prevState,
        endTimeOption: "custom",
        customEndTimeError: "",
      }));
      props.onEndTimeChange(
        Math.floor(timeUsecOrNaN / 1000),
        /* isEndTimeFixed= */ true
      );
    }
  };

  const handleOpenTimePopover = (
    event: React.MouseEvent<HTMLButtonElement>
  ) => {
    setTimePopoverAnchorElem(event.currentTarget);
  };

  const handleCloseTimePopover = () => {
    setTimePopoverAnchorElem(null);
  };

  const handleOpenQueuePopover = (
    event: React.MouseEvent<HTMLButtonElement>
  ) => {
    setQueuePopoverAnchorElem(event.currentTarget);
  };

  const handleCloseQueuePopover = () => {
    setQueuePopoverAnchorElem(null);
  };

  const isTimePopoverOpen = Boolean(timePopoverAnchorElem);
  const isQueuePopoverOpen = Boolean(queuePopoverAnchorElem);

  // In real time, the window moves to now every poll interval, and the new
  // window is a new query key, which Query fetches even in a hidden tab. So
  // the window stands still while the tab is hidden (#5: polling stops when
  // the tab is hidden) and moves once when it comes back. focusManager is
  // what Query's own polling uses to tell.
  const onEndTimeChangeRef = React.useRef(props.onEndTimeChange);
  React.useEffect(() => {
    onEndTimeChangeRef.current = props.onEndTimeChange;
  });
  React.useEffect(() => {
    if (state.endTimeOption !== "real_time") {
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
  }, [state.endTimeOption, pollInterval]);

  const shiftBy = (deltaSec: number) => {
    return () => {
      const now = currentUnixtime();
      const endTime = props.endTimeSec + deltaSec;
      if (now <= endTime) {
        setState((prevState) => ({
          ...prevState,
          customEndTime: "",
          endTimeOption: "real_time",
        }));
        props.onEndTimeChange(now, /*isEndTimeFixed=*/ false);
        return;
      }
      setState((prevState) => ({
        ...prevState,
        endTimeOption: "custom",
        customEndTime: new Date(endTime * 1000).toISOString(),
      }));
      props.onEndTimeChange(endTime, /*isEndTimeFixed=*/ true);
    };
  };

  return (
    <Box sx={{ display: "flex", alignItems: "center" }}>
      <Typography variant="caption" color="textPrimary" sx={{ mr: 1 }}>
        {formatTime(props.endTimeSec)}
      </Typography>
      <div>
        <Button
          aria-describedby={isTimePopoverOpen ? "time-popover" : undefined}
          variant="outlined"
          color="primary"
          onClick={handleOpenTimePopover}
          size="small"
          sx={{ textTransform: "none", fontSize: 12 }}
        >
          {state.endTimeOption === "real_time" ? "Realtime" : "Historical"}:{" "}
          {state.durationOption === "custom"
            ? state.customDuration
            : state.durationOption}
        </Button>
        <Popover
          id={isTimePopoverOpen ? "time-popover" : undefined}
          open={isTimePopoverOpen}
          anchorEl={timePopoverAnchorElem}
          onClose={handleCloseTimePopover}
          anchorOrigin={{
            vertical: "bottom",
            horizontal: "center",
          }}
          transformOrigin={{
            vertical: "top",
            horizontal: "center",
          }}
        >
          <Box
            sx={{
              p: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderBottom: 1,
              borderColor: "divider",
            }}
          >
            <Box sx={{ ...shiftButtonsSx, mr: 2 }}>
              <ShiftButton
                direction="left"
                text="2h"
                onClick={shiftBy(-2 * hour)}
                dense={true}
              />
              <ShiftButton
                direction="left"
                text="1h"
                onClick={shiftBy(-1 * hour)}
                dense={true}
              />
              <ShiftButton
                direction="left"
                text="30m"
                onClick={shiftBy(-30 * minute)}
                dense={true}
              />
              <ShiftButton
                direction="left"
                text="15m"
                onClick={shiftBy(-15 * minute)}
                dense={true}
              />
              <ShiftButton
                direction="left"
                text="5m"
                onClick={shiftBy(-5 * minute)}
                dense={true}
              />
            </Box>
            <Box sx={{ ...shiftButtonsSx, ml: 2 }}>
              <ShiftButton
                direction="right"
                text="5m"
                onClick={shiftBy(5 * minute)}
                dense={true}
              />
              <ShiftButton
                direction="right"
                text="15m"
                onClick={shiftBy(15 * minute)}
                dense={true}
              />
              <ShiftButton
                direction="right"
                text="30m"
                onClick={shiftBy(30 * minute)}
                dense={true}
              />
              <ShiftButton
                direction="right"
                text="1h"
                onClick={shiftBy(1 * hour)}
                dense={true}
              />
              <ShiftButton
                direction="right"
                text="2h"
                onClick={shiftBy(2 * hour)}
                dense={true}
              />
            </Box>
          </Box>
          <Box sx={{ display: "flex", minWidth: 490, p: 2 }}>
            <Box sx={{ width: "50%" }}>
              <FormControl
                component="fieldset"
                margin="dense"
                sx={formControlSx}
              >
                <FormLabel sx={formLabelSx} component="legend">
                  End Time
                </FormLabel>
                <RadioGroup
                  aria-label="end_time"
                  name="end_time"
                  value={state.endTimeOption}
                  onChange={handleEndTimeOptionChange}
                >
                  <RadioInput value="real_time" label="Real Time" />
                  <RadioInput value="freeze_at_now" label="Freeze at now" />
                  <RadioInput value="custom" label="Custom End Time" />
                </RadioGroup>
                <Box sx={{ mt: 1 }}>
                  <TextField
                    id="custom-endtime"
                    label="yyyy-mm-dd hh:mm:ssz"
                    variant="outlined"
                    size="small"
                    onChange={handleCustomEndTimeChange}
                    value={state.customEndTime}
                    onKeyDown={handleCustomEndTimeKeyDown}
                    error={state.customEndTimeError !== ""}
                    helperText={state.customEndTimeError}
                  />
                </Box>
              </FormControl>
            </Box>
            <Box sx={{ width: "50%" }}>
              <FormControl
                component="fieldset"
                margin="dense"
                sx={formControlSx}
              >
                <FormLabel sx={formLabelSx} component="legend">
                  Duration
                </FormLabel>
                <RadioGroup
                  aria-label="duration"
                  name="duration"
                  value={state.durationOption}
                  onChange={handleDurationOptionChange}
                >
                  <RadioInput value="1h" label="1h" />
                  <RadioInput value="6h" label="6h" />
                  <RadioInput value="1d" label="1 day" />
                  <RadioInput value="8d" label="8 days" />
                  <RadioInput value="30d" label="30 days" />
                  <RadioInput value="custom" label="Custom Duration" />
                </RadioGroup>
                <Box sx={{ mt: 1 }}>
                  <TextField
                    id="custom-duration"
                    label="duration"
                    variant="outlined"
                    size="small"
                    onChange={handleCustomDurationChange}
                    value={state.customDuration}
                    onKeyDown={handleCustomDurationKeyDown}
                    error={state.customDurationError !== ""}
                    helperText={state.customDurationError}
                  />
                </Box>
              </FormControl>
            </Box>
          </Box>
        </Popover>
      </div>
      <Box sx={{ ml: 1 }}>
        <ButtonGroup
          sx={{ height: 29, position: "relative", top: 1 }}
          size="small"
          color="primary"
          aria-label="shift buttons"
        >
          <ShiftButton
            direction="left"
            text={
              state.durationOption === "custom" ? "1h" : state.durationOption
            }
            color="primary"
            onClick={
              state.durationOption === "custom"
                ? shiftBy(-1 * hour)
                : shiftBy(-props.durationSec)
            }
          />
          <ShiftButton
            direction="right"
            text={
              state.durationOption === "custom" ? "1h" : state.durationOption
            }
            color="primary"
            onClick={
              state.durationOption === "custom"
                ? shiftBy(1 * hour)
                : shiftBy(props.durationSec)
            }
          />
        </ButtonGroup>
      </Box>
      <Box sx={{ ml: 1 }}>
        <IconButton
          aria-label="filter"
          size="small"
          onClick={handleOpenQueuePopover}
        >
          <FilterListIcon />
        </IconButton>
        <Popover
          id={isQueuePopoverOpen ? "queue-popover" : undefined}
          open={isQueuePopoverOpen}
          anchorEl={queuePopoverAnchorElem}
          onClose={handleCloseQueuePopover}
          anchorOrigin={{
            vertical: "bottom",
            horizontal: "center",
          }}
          transformOrigin={{
            vertical: "top",
            horizontal: "center",
          }}
        >
          <FormControl sx={{ p: 2, maxHeight: 400 }}>
            <FormLabel sx={formLabelSx} component="legend">
              Queues
            </FormLabel>
            <FormGroup>
              {props.queues.map((qname) => (
                <FormControlLabel
                  key={qname}
                  control={
                    <Checkbox
                      size="small"
                      color="secondary" // MUI v4's default
                      checked={props.selectedQueues.includes(qname)}
                      onChange={() => {
                        if (props.selectedQueues.includes(qname)) {
                          props.removeQueue(qname);
                        } else {
                          props.addQueue(qname);
                        }
                      }}
                      name={qname}
                      sx={{ p: "6px" }}
                    />
                  }
                  label={qname}
                  slotProps={formControlLabelSlotProps}
                />
              ))}
            </FormGroup>
          </FormControl>
        </Popover>
      </Box>
    </Box>
  );
}

/****************** Helper functions/components *******************/

function formatTime(unixtime: number): string {
  const tz = new Date(unixtime * 1000)
    .toLocaleTimeString("en-us", { timeZoneName: "short" })
    .split(" ")[2];
  return dayjs.unix(unixtime).format("ddd, DD MMM YYYY HH:mm:ss ") + tz;
}

interface RadioInputProps {
  value: string;
  label: string;
}

function RadioInput(props: RadioInputProps) {
  return (
    <FormControlLabel
      slotProps={formControlLabelSlotProps}
      value={props.value}
      control={
        // "secondary" is MUI v4's default Radio colour.
        <Radio size="small" color="secondary" sx={{ py: 0.5, px: 1 }} />
      }
      label={props.label}
    />
  );
}

interface ShiftButtonProps extends ButtonProps {
  text: string;
  onClick: () => void;
  direction: "left" | "right";
  dense?: boolean;
}

function ShiftButton({
  text,
  direction,
  dense = false,
  color,
  ...buttonProps
}: ShiftButtonProps) {
  // The arrow overlaps the text a little, more so in the dense buttons.
  const iconOffset = dense ? "-8px" : "-4px";
  const iconSx = {
    mr: direction === "left" ? iconOffset : 0,
    ml: direction === "right" ? iconOffset : 0,
    // A coloured button draws its arrow in the button colour; the plain
    // ones use grey.
    color: color
      ? "inherit"
      : (theme: Theme) => theme.palette.grey[isDarkTheme(theme) ? 200 : 700],
  };
  return (
    <Button
      {...buttonProps}
      // "inherit" is MUI v4's default button colour (the text colour); the
      // MUI 9's default is "primary".
      color={color ?? "inherit"}
      size="small"
      sx={{
        minWidth: 40,
        fontWeight: dense ? 400 : 500,
        fontSize: 12,
        textTransform: "none",
      }}
    >
      {direction === "left" && <ArrowLeftIcon sx={iconSx} />}
      {text}
      {direction === "right" && <ArrowRightIcon sx={iconSx} />}
    </Button>
  );
}

export default MetricsFetchControls;

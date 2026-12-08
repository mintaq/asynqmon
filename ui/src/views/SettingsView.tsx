import React, { useState } from "react";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Slider from "@mui/material/Slider";
import FormControl from "@mui/material/FormControl";
import Select, { SelectChangeEvent } from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import { ThemePreference, useSettings, useUpdateSettings } from "../settings";

const paperSx = {
  p: 2,
  display: "flex",
  overflow: "auto",
  flexDirection: "column",
} as const;

export default function SettingsView() {
  const { pollInterval, themePreference } = useSettings();
  const updateSettings = useUpdateSettings();
  const [sliderValue, setSliderValue] = useState(pollInterval);
  const handleSliderValueChange = (event: Event, val: number | number[]) => {
    setSliderValue(val as number);
  };

  const handleSliderValueCommited = (
    event: React.SyntheticEvent | Event,
    val: number | number[]
  ) => {
    updateSettings({ pollInterval: val as number });
  };

  const handleThemeChange = (event: SelectChangeEvent<ThemePreference>) => {
    updateSettings({
      themePreference: event.target.value as ThemePreference,
    });
  };
  return (
    <Container maxWidth="lg" sx={{ pt: 4, pb: 4 }}>
      <Grid container spacing={3} sx={{ justifyContent: "center" }}>
        <Grid size={1} />
        <Grid size={6}>
          <Typography variant="h5" color="textPrimary">
            Settings
          </Typography>
        </Grid>
        <Grid size={5} />

        <Grid size={1} />
        <Grid size={6}>
          <Paper sx={paperSx} variant="outlined">
            <Typography color="textPrimary">Polling Interval</Typography>
            <Typography gutterBottom color="textSecondary" variant="subtitle1">
              Web UI will fetch live data with the specified interval
            </Typography>
            <Typography gutterBottom color="textSecondary" variant="subtitle1">
              Currently: Every{" "}
              {sliderValue === 1 ? "second" : `${sliderValue} seconds`}
            </Typography>
            <Slider
              size="small"
              value={sliderValue}
              onChange={handleSliderValueChange}
              onChangeCommitted={handleSliderValueCommited}
              aria-labelledby="continuous-slider"
              valueLabelDisplay="auto"
              step={1}
              marks={true}
              min={2}
              max={20}
            />
          </Paper>
        </Grid>
        <Grid size={5} />

        <Grid size={1} />
        <Grid size={6}>
          <Paper sx={paperSx} variant="outlined">
            {/* "standard" is what v4 rendered: its Select never saw the
                FormControl's "outlined" (two copies of its context). */}
            <FormControl
              variant="standard"
              sx={{
                m: 1,
                display: "flex",
                justifyContent: "space-between",
                flexDirection: "row",
                alignItems: "center",
              }}
            >
              <Typography color="textPrimary">Dark Theme</Typography>
              <Select
                labelId="theme-label"
                id="theme-selected"
                value={themePreference}
                onChange={handleThemeChange}
                sx={{ width: "200px" }}
              >
                <MenuItem value={ThemePreference.SystemDefault}>
                  System Default
                </MenuItem>
                <MenuItem value={ThemePreference.Always}>Always</MenuItem>
                <MenuItem value={ThemePreference.Never}>Never</MenuItem>
              </Select>
            </FormControl>
          </Paper>
        </Grid>
        <Grid size={5} />
      </Grid>
    </Container>
  );
}

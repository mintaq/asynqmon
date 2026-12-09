import { ReactNode, useState } from "react";
import Box from "@mui/material/Box";
import Slider from "@mui/material/Slider";
import { Page, PageHeader, Panel } from "../components/shared/Panel";
import Mono from "../components/shared/Mono";
import SegmentedControl from "../components/SegmentedControl";
import { rowsPerPageOptions } from "../components/TablePaginationActions";
import { useNotify } from "../notifications";
import { ThemePreference, useSettings, useUpdateSettings } from "../settings";

const themeOptions = [
  ["System", ThemePreference.SystemDefault],
  ["Light", ThemePreference.Never],
  ["Dark", ThemePreference.Always],
] as const;

const pageSizeOptions = rowsPerPageOptions.map((n) => [String(n), n] as const);

// One setting: its label and help on the left, the control on the right.
function SettingRow({
  label,
  help,
  children,
}: {
  label: string;
  help: ReactNode;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) 320px",
        alignItems: "center",
        gap: 3,
        px: 2,
        py: 1.75,
        "& + &": { borderTop: 1, borderColor: "divider" },
      }}
    >
      <div>
        <Box sx={{ fontWeight: 500 }}>{label}</Box>
        <Box
          sx={{ typography: "caption", color: "text.secondary", mt: 0.25, lineHeight: 1.5 }}
        >
          {help}
        </Box>
      </div>
      <Box sx={{ display: "flex", justifyContent: "flex-end" }}>{children}</Box>
    </Box>
  );
}

// One read-only fact about the server: a <dt> and its <dd>.
function ServerFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <Box component="dt" sx={{ color: "text.secondary" }}>
        {label}
      </Box>
      <Box component="dd" sx={{ m: 0, typography: "mono" }}>
        {children}
      </Box>
    </>
  );
}

// The Settings page: the display choices saved in this browser (see
// settings.tsx), then what the server was started with, read-only.
export default function SettingsView() {
  const { pollInterval, themePreference, taskRowsPerPage } = useSettings();
  const updateSettings = useUpdateSettings();
  const notify = useNotify();
  // The slider shows its value while dragged and saves it when let go.
  const [sliderValue, setSliderValue] = useState(pollInterval);

  return (
    <Page>
      <Box sx={{ maxWidth: 904, mx: "auto" }}>
        <PageHeader
          title="Settings"
          subtitle="Stored in this browser; they apply to every queue."
        />
        <Panel title="Display" sx={(theme) => ({ mb: theme.shell.sectionGap })}>
          <SettingRow
            label="Polling interval"
            help={
              <>
                How often every screen refetches live data. Currently every{" "}
                <Mono>{sliderValue}s</Mono>.
              </>
            }
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2, width: "100%" }}>
              <Slider
                size="small"
                value={sliderValue}
                min={2}
                max={20}
                step={1}
                marks
                onChange={(_, v) => setSliderValue(v as number)}
                onChangeCommitted={(_, v) => {
                  updateSettings({ pollInterval: v as number });
                  notify("Polling interval saved");
                }}
                aria-label="Polling interval in seconds"
              />
              <Box sx={{ typography: "mono", width: 32, textAlign: "right" }}>
                {sliderValue}s
              </Box>
            </Box>
          </SettingRow>
          <SettingRow
            label="Theme"
            help="Dark or light, or follow the system setting."
          >
            <SegmentedControl
              aria-label="Theme"
              options={themeOptions}
              value={themePreference}
              onChange={(v) => {
                updateSettings({ themePreference: v });
                notify("Theme saved");
              }}
            />
          </SettingRow>
          <SettingRow
            label="Rows per page"
            help="Tasks shown per page in a queue's task tables."
          >
            <SegmentedControl
              aria-label="Rows per page"
              mono
              options={pageSizeOptions}
              value={taskRowsPerPage}
              onChange={(v) => {
                updateSettings({ taskRowsPerPage: v });
                notify("Rows per page saved");
              }}
            />
          </SettingRow>
        </Panel>
        <Panel title="Server">
          <Box
            component="dl"
            sx={{
              m: 0,
              px: 2,
              py: 1.25,
              display: "grid",
              gridTemplateColumns: "180px 1fr",
              rowGap: 0.75,
              typography: "caption",
            }}
          >
            <ServerFact label="Read-only mode">
              {window.READ_ONLY ? "on" : "off"}
            </ServerFact>
            <ServerFact label="Prometheus">
              {window.PROMETHEUS_SERVER_ADDRESS || (
                <Box component="span" sx={{ color: "text.secondary" }}>
                  not configured
                </Box>
              )}
            </ServerFact>
            <ServerFact label="Root path">{window.ROOT_PATH || "/"}</ServerFact>
          </Box>
          <Box sx={{ px: 2, pb: 1.5, typography: "caption", color: "text.secondary" }}>
            Set by the options asynqmon was started with.
          </Box>
        </Panel>
      </Box>
    </Page>
  );
}

// PROTOTYPE (#29), throwaway: variant A's Settings. One panel of rows, label
// and help on the left, the control on the right; then what the server was
// started with, read-only. The settings are the real ones (localStorage).
import { ReactNode, useState } from "react";
import Box from "@mui/material/Box";
import Slider from "@mui/material/Slider";
import {
  monoFont,
  ThemePreference,
  useProto,
  useSettings,
  useUpdateSettings,
  useToast,
} from "../../shared";
import { M, Page, PageHeader, Panel, PanelHeader } from "./ui";
import { pageSizes } from "./Tasks";

function Row({ label, help, children }: { label: string; help: ReactNode; children: ReactNode }) {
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
      <Box>
        <Box sx={{ fontWeight: 500 }}>{label}</Box>
        <Box sx={{ color: "text.secondary", fontSize: 12, mt: 0.25, lineHeight: 1.5 }}>{help}</Box>
      </Box>
      <Box sx={{ display: "flex", justifyContent: "flex-end" }}>{children}</Box>
    </Box>
  );
}

function Choice<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: [string, T][];
  value: T;
  onChange: (v: T) => void;
}) {
  const { tokens } = useProto();
  return (
    <Box sx={{ display: "inline-flex", border: `1px solid ${tokens.border}`, borderRadius: "5px", overflow: "hidden", height: 28 }}>
      {options.map(([label, v], i) => {
        const active = v === value;
        return (
          <Box
            key={String(v)}
            component="button"
            onClick={() => onChange(v)}
            aria-pressed={active}
            sx={{
              all: "unset",
              cursor: "pointer",
              px: 1.25,
              display: "flex",
              alignItems: "center",
              fontSize: 12,
              borderLeft: i ? `1px solid ${tokens.border}` : "none",
              bgcolor: active ? tokens.sunken : "background.paper",
              color: active ? "text.primary" : "text.secondary",
              fontWeight: active ? 600 : 400,
              "&:hover": { color: "text.primary" },
              "&:focus-visible": { outline: `2px solid ${tokens.accent}`, outlineOffset: -2 },
            }}
          >
            {label}
          </Box>
        );
      })}
    </Box>
  );
}

export default function Settings() {
  const { pollInterval, themePreference, taskRowsPerPage } = useSettings();
  const update = useUpdateSettings();
  const toast = useToast();
  const [poll, setPoll] = useState(pollInterval);
  const saved = (what: string) => toast(`${what} saved`);

  return (
    <Page maxWidth={960}>
      <PageHeader title="Settings" sub="Stored in this browser; they apply to every queue." />
      <Panel sx={{ mb: 2.5 }}>
        <PanelHeader title="Display" />
        <Row
          label="Polling interval"
          help={<>How often every screen refetches live data. Currently every <M>{poll}s</M>.</>}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 2, width: "100%" }}>
            <Slider
              size="small"
              value={poll}
              min={2}
              max={20}
              step={1}
              marks
              onChange={(_, v) => setPoll(v as number)}
              onChangeCommitted={(_, v) => {
                update({ pollInterval: v as number });
                saved("Polling interval");
              }}
              aria-label="Polling interval in seconds"
            />
            <Box sx={{ fontFamily: monoFont, fontSize: 12, width: 32, textAlign: "right" }}>{poll}s</Box>
          </Box>
        </Row>
        <Row
          label="Theme"
          help={<>Dark or light, or follow the system setting. (In the prototype, <M>?mode=</M> decides what you see.)</>}
        >
          <Choice
            options={[
              ["System", ThemePreference.SystemDefault],
              ["Light", ThemePreference.Never],
              ["Dark", ThemePreference.Always],
            ]}
            value={themePreference}
            onChange={(v) => {
              update({ themePreference: v });
              saved("Theme");
            }}
          />
        </Row>
        <Row label="Rows per page" help="Tasks shown per page in a queue's task tables.">
          <Choice
            options={pageSizes.map((n) => [String(n), n] as [string, number])}
            value={taskRowsPerPage}
            onChange={(v) => {
              update({ taskRowsPerPage: v });
              saved("Rows per page");
            }}
          />
        </Row>
      </Panel>
      <Panel>
        <PanelHeader title="Server" />
        <Box component="dl" sx={{ m: 0, px: 2, py: 1.25, display: "grid", gridTemplateColumns: "180px 1fr", rowGap: 0.75, fontSize: 12 }}>
          <Box component="dt" sx={{ color: "text.secondary" }}>Read-only mode</Box>
          <Box component="dd" sx={{ m: 0, fontFamily: monoFont }}>{window.READ_ONLY ? "on" : "off"}</Box>
          <Box component="dt" sx={{ color: "text.secondary" }}>Prometheus</Box>
          <Box component="dd" sx={{ m: 0, fontFamily: monoFont }}>{window.PROMETHEUS_SERVER_ADDRESS || <Box component="span" sx={{ color: "text.secondary" }}>not configured</Box>}</Box>
          <Box component="dt" sx={{ color: "text.secondary" }}>Root path</Box>
          <Box component="dd" sx={{ m: 0, fontFamily: monoFont }}>{window.ROOT_PATH || "/"}</Box>
        </Box>
        <Box sx={{ px: 2, pb: 1.5, fontSize: 12, color: "text.secondary" }}>Set by the flags asynqmon was started with.</Box>
      </Panel>
    </Page>
  );
}

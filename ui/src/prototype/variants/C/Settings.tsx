// PROTOTYPE (#29), throwaway: variant C's Settings and 404. Settings are rows
// of the column (what it is and what it does on the left, the control on the
// right), saved to localStorage as the real app does.
import { ReactNode, useState } from "react";
import { useLocation } from "react-router";
import Box from "@mui/material/Box";
import Slider from "@mui/material/Slider";
import {
  monoFont,
  paths,
  ProtoLink,
  ThemePreference,
  useSettings,
  useUpdateSettings,
} from "../../shared";
import { Column, PageTitle, Segmented } from "./ui";

function Row({ title, help, children }: { title: string; help: ReactNode; children: ReactNode }) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0,1fr) 340px",
        columnGap: 4,
        alignItems: "center",
        py: 2.25,
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Box>
        <Box sx={{ fontSize: 14, fontWeight: 600 }}>{title}</Box>
        <Box sx={{ fontSize: 12.5, color: "text.secondary", mt: 0.25, lineHeight: 1.55 }}>{help}</Box>
      </Box>
      <Box sx={{ display: "flex", justifyContent: "flex-end" }}>{children}</Box>
    </Box>
  );
}

export function Settings() {
  const { pollInterval, themePreference, taskRowsPerPage } = useSettings();
  const update = useUpdateSettings();
  const [poll, setPoll] = useState(pollInterval);
  return (
    <Column sx={{ maxWidth: 820 }}>
      <PageTitle title="Settings">Saved in this browser only.</PageTitle>
      <Box sx={{ mt: 3, borderTop: 1, borderColor: "divider" }}>
        <Row
          title="Polling interval"
          help="How often every screen fetches live data from the server. Polling pauses while the tab is hidden."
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
              onChangeCommitted={(_, v) => update({ pollInterval: v as number })}
              aria-label="Polling interval in seconds"
              sx={{ flex: 1 }}
            />
            <Box sx={{ fontFamily: monoFont, fontSize: 13, fontWeight: 600, width: 64, textAlign: "right" }}>
              every {poll}s
            </Box>
          </Box>
        </Row>
        <Row
          title="Dark theme"
          help={
            <>
              Follow the system, or force one. In this prototype the{" "}
              <Box component="code" sx={{ fontSize: 12 }}>
                ?mode=
              </Box>{" "}
              switch decides what you see; this only stores the preference.
            </>
          }
        >
          <Segmented
            mono={false}
            options={[
              { value: ThemePreference.SystemDefault, label: "System" },
              { value: ThemePreference.Always, label: "Always" },
              { value: ThemePreference.Never, label: "Never" },
            ]}
            value={themePreference}
            onChange={(v) => update({ themePreference: v })}
          />
        </Row>
        <Row title="Rows per page" help="Tasks shown per page in a queue's task list.">
          <Segmented
            options={[10, 20, 50, 100].map((n) => ({ value: n, label: n }))}
            value={taskRowsPerPage}
            onChange={(v) => update({ taskRowsPerPage: v })}
          />
        </Row>
      </Box>
    </Column>
  );
}

export function NotFound() {
  const { pathname } = useLocation();
  const links = [
    { to: paths.HOME, label: "Queues" },
    { to: paths.SERVERS, label: "Servers" },
    { to: paths.SCHEDULERS, label: "Schedulers" },
    { to: paths.QUEUE_METRICS, label: "Metrics" },
  ];
  return (
    <Column>
      <Box sx={{ pt: 8, textAlign: "center" }}>
        <Box sx={{ fontFamily: monoFont, fontSize: 56, fontWeight: 600, letterSpacing: "-0.04em", color: "text.disabled" }}>
          404
        </Box>
        <Box sx={{ fontSize: 16, fontWeight: 600, mt: 1 }}>Nothing lives here</Box>
        <Box sx={{ fontSize: 13.5, color: "text.secondary", mt: 0.5 }}>
          There is no page at{" "}
          <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>
            {pathname}
          </Box>
          .
        </Box>
        <Box sx={{ display: "flex", justifyContent: "center", gap: 2.5, mt: 3, fontSize: 13.5 }}>
          {links.map((l) => (
            <Box
              key={l.to}
              component={ProtoLink}
              to={l.to}
              sx={{ color: "primary.main", textDecoration: "none", "&:hover": { textDecoration: "underline" } }}
            >
              {l.label}
            </Box>
          ))}
        </Box>
      </Box>
    </Column>
  );
}

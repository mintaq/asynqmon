// PROTOTYPE (#29), throwaway: variant B's Settings. One pane, one column of
// setting rows (what it does on the left, the control on the right), saved
// to this browser's localStorage as the real UI does. A reference of the
// keyboard shortcuts closes the page, since this variant leans on them.
import { ReactNode, useState } from "react";
import Box from "@mui/material/Box";
import Slider from "@mui/material/Slider";
import {
  monoFont,
  ThemePreference,
  useProto,
  useSettings,
  useUpdateSettings,
} from "../../shared";
import { Kbd, Label, Pane, PaneBody, PaneHeader, Segmented } from "./ui";

function Row({ title, desc, children }: { title: string; desc: ReactNode; children: ReactNode }) {
  const { tokens } = useProto();
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) 300px",
        gap: 3,
        alignItems: "center",
        px: 2,
        py: 1.75,
        borderBottom: `1px solid ${tokens.border}`,
        "&:last-of-type": { borderBottom: 0 },
      }}
    >
      <Box>
        <Box sx={{ fontSize: 13, fontWeight: 600 }}>{title}</Box>
        <Box sx={{ fontSize: 12.5, color: tokens.textMuted, mt: 0.25, lineHeight: 1.5 }}>{desc}</Box>
      </Box>
      <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 1.5 }}>
        {children}
      </Box>
    </Box>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const { tokens } = useProto();
  return (
    <Box>
      <Box sx={{ mb: 0.75 }}>
        <Label>{title}</Label>
      </Box>
      <Box sx={{ bgcolor: tokens.surface, border: `1px solid ${tokens.border}`, borderRadius: "6px" }}>
        {children}
      </Box>
    </Box>
  );
}

const shortcuts: [string[], string][] = [
  [["/"], "Jump to a task: queue/taskId, or an ID in the queue on screen"],
  [["j", "k"], "Move the inspected row in a task list (↓ ↑ too)"],
  [["x"], "Tick the inspected row for a batch action"],
  [["Esc"], "Close the inspector"],
];

export default function Settings() {
  const { tokens } = useProto();
  const settings = useSettings();
  const update = useUpdateSettings();
  const [poll, setPoll] = useState(settings.pollInterval);
  return (
    <Pane sx={{ flex: 1, bgcolor: tokens.canvas }}>
      <PaneHeader sx={{ px: 2.5, bgcolor: tokens.surface }}>
        <Box component="h1" sx={{ m: 0, fontSize: 15, fontWeight: 600 }}>
          Settings
        </Box>
        <Box sx={{ fontSize: 12, color: tokens.textMuted }}>saved in this browser</Box>
      </PaneHeader>
      <PaneBody sx={{ py: 3, px: 2.5 }}>
        <Box sx={{ maxWidth: 760, mx: "auto", display: "flex", flexDirection: "column", gap: 3 }}>
          <Group title="Data">
            <Row
              title="Polling interval"
              desc="How often every screen fetches live data. Polling pauses while the tab is hidden."
            >
              <Slider
                size="small"
                value={poll}
                min={2}
                max={20}
                step={1}
                marks
                onChange={(_, v) => setPoll(v as number)}
                onChangeCommitted={(_, v) => update({ pollInterval: v as number })}
                sx={{ width: 180 }}
              />
              <Box sx={{ fontFamily: monoFont, fontSize: 13, width: 36, textAlign: "right" }}>{poll}s</Box>
            </Row>
          </Group>
          <Group title="Appearance">
            <Row
              title="Dark theme"
              desc={
                <>
                  Follow the system, or always use one theme. In this prototype the{" "}
                  <code>?mode=</code> parameter decides; the choice is only stored.
                </>
              }
            >
              <Segmented
                value={settings.themePreference}
                options={[
                  { value: ThemePreference.SystemDefault, label: "System" },
                  { value: ThemePreference.Never, label: "Light" },
                  { value: ThemePreference.Always, label: "Dark" },
                ]}
                onChange={(v) => update({ themePreference: v })}
              />
            </Row>
          </Group>
          <Group title="Tables">
            <Row title="Rows per page" desc="Tasks shown per page in a queue's task list.">
              <Segmented
                mono
                value={settings.taskRowsPerPage}
                options={[10, 20, 30, 60, 100].map((n) => ({ value: n, label: n }))}
                onChange={(v) => update({ taskRowsPerPage: v })}
              />
            </Row>
          </Group>
          <Group title="Keyboard">
            {shortcuts.map(([keys, what]) => (
              <Box
                key={what}
                sx={{
                  display: "grid",
                  gridTemplateColumns: "120px 1fr",
                  alignItems: "center",
                  px: 2,
                  py: 1,
                  fontSize: 12.5,
                  borderBottom: `1px solid ${tokens.border}`,
                  "&:last-of-type": { borderBottom: 0 },
                }}
              >
                <Box sx={{ display: "flex", gap: 0.5 }}>
                  {keys.map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </Box>
                <Box sx={{ color: tokens.textMuted }}>{what}</Box>
              </Box>
            ))}
          </Group>
        </Box>
      </PaneBody>
    </Pane>
  );
}

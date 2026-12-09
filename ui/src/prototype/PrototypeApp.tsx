// PROTOTYPE (#29), throwaway.
//
// Plan: three structurally different redesigns of the Dashboard, the queue's
// task list and Task details, on the real routes, switchable with ?variant=
// (A, B, C; 0 or none is the current UI) and ?mode=light|dark, using the real
// (read-only) data from the seeded Redis. Run: `yarn prototype` in ui/.
//
// App.tsx renders this instead of the normal shell when ?variant= is A-C.
import { useMemo } from "react";
import { Routes, Route, useSearchParams } from "react-router";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import Box from "@mui/material/Box";
import { NotificationsProvider } from "../notifications";
import { paths } from "../paths";
import { createProtoTheme } from "./theme";
import { ProtoContext, ProtoLink } from "./shared";
import { currentMode, currentVariant } from "./PrototypeSwitcher";
import { variants } from "./variants";

function OutOfScope() {
  return (
    <Box sx={{ p: 4, color: "text.secondary" }}>
      Not part of the prototype (#29 covers the Dashboard, a queue's tasks and
      Task details). <ProtoLink to={paths.HOME}>Back to the Dashboard</ProtoLink>
    </Box>
  );
}

export default function PrototypeApp() {
  const [params] = useSearchParams();
  const variant = currentVariant(params);
  const mode = currentMode(params);
  const theme = useMemo(() => createProtoTheme(mode), [mode]);
  const v = variants[variant as Exclude<typeof variant, "0">];
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <NotificationsProvider>
        <ProtoContext.Provider value={{ variant, mode }}>
          <v.Shell>
            <Routes>
              <Route path={paths.TASK_DETAILS} element={<v.TaskDetails />} />
              <Route path={paths.QUEUE_DETAILS} element={<v.Tasks />} />
              <Route path={paths.HOME} element={<v.Dashboard />} />
              <Route path="*" element={<OutOfScope />} />
            </Routes>
          </v.Shell>
        </ProtoContext.Provider>
      </NotificationsProvider>
    </ThemeProvider>
  );
}

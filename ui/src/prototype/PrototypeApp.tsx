// PROTOTYPE (#29), throwaway.
//
// Plan: three structurally different redesigns of the whole UI (shell,
// snackbar, confirm dialog and every route), on the real routes, switchable with ?variant=
// (A, B, C; 0 or none is the current UI) and ?mode=light|dark, using the real
// (read-only) data from the seeded Redis. Run: `yarn prototype` in ui/.
//
// App.tsx renders this instead of the normal shell when ?variant= is A-C.
import { useMemo } from "react";
import { Routes, Route, useSearchParams } from "react-router";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { paths } from "../paths";
import { createProtoTheme } from "./theme";
import { ProtoContext, ProtoFeedbackProvider } from "./shared";
import { currentMode, currentVariant } from "./PrototypeSwitcher";
import { variants } from "./variants";

export default function PrototypeApp() {
  const [params] = useSearchParams();
  const variant = currentVariant(params);
  const mode = currentMode(params);
  const theme = useMemo(() => createProtoTheme(mode), [mode]);
  const v = variants[variant as Exclude<typeof variant, "0">];
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ProtoContext.Provider value={{ variant, mode }}>
        <ProtoFeedbackProvider Toast={v.Toast} ConfirmDialog={v.ConfirmDialog}>
          <v.Shell>
            <Routes>
              <Route path={paths.TASK_DETAILS} element={<v.TaskDetails />} />
              <Route path={paths.QUEUE_DETAILS} element={<v.Tasks />} />
              <Route path={paths.SCHEDULERS} element={<v.Schedulers />} />
              <Route path={paths.SERVERS} element={<v.Servers />} />
              <Route path={paths.REDIS} element={<v.Redis />} />
              <Route path={paths.SETTINGS} element={<v.Settings />} />
              <Route path={paths.HOME} element={<v.Dashboard />} />
              <Route path={paths.QUEUE_METRICS} element={<v.Metrics />} />
              <Route path="*" element={<v.NotFound />} />
            </Routes>
          </v.Shell>
        </ProtoFeedbackProvider>
      </ProtoContext.Provider>
    </ThemeProvider>
  );
}

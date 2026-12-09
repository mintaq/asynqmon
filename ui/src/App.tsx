import React from "react";
import { BrowserRouter, Routes, Route } from "react-router";
import { ThemeProvider, useTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import Box from "@mui/material/Box";
import { paths, routerBasename } from "./paths";
import { createAppTheme, useThemeMode } from "./theme";
import { useSettings } from "./settings";
import { NotificationsProvider } from "./notifications";
import { AuthProvider, useAuth } from "./auth";
import Sidebar from "./components/Sidebar";
import SchedulersView from "./views/SchedulersView";
import DashboardView from "./views/DashboardView";
import TasksView from "./views/TasksView";
import TaskDetailsView from "./views/TaskDetailsView";
import SettingsView from "./views/SettingsView";
import ServersView from "./views/ServersView";
import RedisInfoView from "./views/RedisInfoView";
import MetricsView from "./views/MetricsView";
import PageNotFoundView from "./views/PageNotFoundView";
import LoginView from "./views/LoginView";

export default function App() {
  const { themePreference } = useSettings();
  const mode = useThemeMode(themePreference);
  const theme = React.useMemo(() => createAppTheme(mode), [mode]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* Inside ThemeProvider, so the snackbar follows the theme. */}
      <NotificationsProvider>
        <AuthProvider>
          <AppFrame />
        </AuthProvider>
      </NotificationsProvider>
    </ThemeProvider>
  );
}

// AppFrame is the sidebar and the current screen, or the login screen in
// their place while the API answers 401. Unmounting the screens is what stops
// their polling until the Operator logs in.
function AppFrame() {
  const theme = useTheme();
  const { loginRequired } = useAuth();
  if (loginRequired) return <LoginView />;
  return (
    <BrowserRouter basename={routerBasename(window.ROOT_PATH)}>
      <Sidebar />
      {/* The page scrolls; the sidebar stays. Each screen lays out its
          own content column (components/shared/Panel.tsx: Page). */}
      <Box
        component="main"
        sx={{
          ml: `${theme.shell.sidebarWidth}px`,
          minWidth: 0,
          minHeight: "100vh",
        }}
      >
        <Routes>
          <Route path={paths.TASK_DETAILS} element={<TaskDetailsView />} />
          <Route path={paths.QUEUE_DETAILS} element={<TasksView />} />
          <Route path={paths.SCHEDULERS} element={<SchedulersView />} />
          <Route path={paths.SERVERS} element={<ServersView />} />
          <Route path={paths.REDIS} element={<RedisInfoView />} />
          <Route path={paths.SETTINGS} element={<SettingsView />} />
          <Route path={paths.HOME} element={<DashboardView />} />
          <Route path={paths.QUEUE_METRICS} element={<MetricsView />} />
          <Route path="*" element={<PageNotFoundView />} />
        </Routes>
      </Box>
    </BrowserRouter>
  );
}

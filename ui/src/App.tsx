import React from "react";
import { BrowserRouter, Routes, Route, useSearchParams } from "react-router";
import { styled, Theme, ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import Toolbar from "@mui/material/Toolbar";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import IconButton from "@mui/material/IconButton";
import MenuIcon from "@mui/icons-material/Menu";
import BarChartIcon from "@mui/icons-material/BarChart";
import LayersIcon from "@mui/icons-material/Layers";
import SettingsIcon from "@mui/icons-material/Settings";
import ScheduleIcon from "@mui/icons-material/Schedule";
import FeedbackIcon from "@mui/icons-material/Feedback";
import TimelineIcon from "@mui/icons-material/Timeline";
import DoubleArrowIcon from "@mui/icons-material/DoubleArrow";
import { paths, routerBasename } from "./paths";
import { createAppTheme, isDarkTheme, useThemeMode } from "./theme";
import { useSettings, useUpdateSettings } from "./settings";
import { NotificationsProvider } from "./notifications";
import ListItemLink, {
  navItemIconSx,
  navItemSx,
} from "./components/ListItemLink";
import SchedulersView from "./views/SchedulersView";
import DashboardView from "./views/DashboardView";
import TasksView from "./views/TasksView";
import TaskDetailsView from "./views/TaskDetailsView";
import SettingsView from "./views/SettingsView";
import ServersView from "./views/ServersView";
import RedisInfoView from "./views/RedisInfoView";
import MetricsView from "./views/MetricsView";
import PageNotFoundView from "./views/PageNotFoundView";
import logoUrl from "./images/logo-color.svg";
import logoDarkThemeUrl from "./images/logo-white.svg";
// PROTOTYPE (#29), throwaway: ?variant=A|B|C swaps the whole UI for a
// redesign variant; the switcher bar shows in dev only.
import PrototypeApp from "./prototype/PrototypeApp";
import PrototypeSwitcher, {
  currentVariant,
  prototypeEnabled,
} from "./prototype/PrototypeSwitcher";

function PrototypeGate({ children }: { children: React.ReactNode }) {
  const [params] = useSearchParams();
  if (!prototypeEnabled) return <>{children}</>;
  return (
    <>
      {currentVariant(params) === "0" ? children : <PrototypeApp />}
      <PrototypeSwitcher />
    </>
  );
}

const AppBarSpacer = styled("div")(({ theme }) => theme.mixins.toolbar);

const drawerPaperSx = (isOpen: boolean) => (theme: Theme) => ({
  position: "relative",
  whiteSpace: "nowrap",
  border: "none",
  ...(isOpen
    ? {
        width: theme.shell.drawerWidth,
        transition: theme.transitions.create("width", {
          easing: theme.transitions.easing.sharp,
          duration: theme.transitions.duration.enteringScreen,
        }),
      }
    : {
        overflowX: "hidden",
        width: theme.spacing(7),
        [theme.breakpoints.up("sm")]: {
          width: theme.spacing(9),
        },
        transition: theme.transitions.create("width", {
          easing: theme.transitions.easing.sharp,
          duration: theme.transitions.duration.leavingScreen,
        }),
      }),
});

export default function App() {
  const { themePreference, isDrawerOpen } = useSettings();
  const updateSettings = useUpdateSettings();
  const mode = useThemeMode(themePreference);
  const theme = React.useMemo(() => createAppTheme(mode), [mode]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* Inside ThemeProvider, so the snackbar follows the theme. */}
      <NotificationsProvider>
        <BrowserRouter basename={routerBasename(window.ROOT_PATH)}>
          <PrototypeGate>
          <Box sx={{ display: "flex" }}>
            <AppBar
              position="absolute"
              variant="outlined"
              elevation={0}
              sx={{
                bgcolor: "background.paper",
                zIndex: (theme) => theme.zIndex.drawer + 1,
              }}
            >
              <Toolbar sx={{ pr: 3 }}>
                <IconButton
                  edge="start"
                  size="large" // MUI v4's default padding (12px)
                  color="inherit"
                  aria-label="open drawer"
                  onClick={() =>
                    updateSettings({ isDrawerOpen: !isDrawerOpen })
                  }
                  sx={{
                    mr: 1,
                    color: (theme) =>
                      isDarkTheme(theme)
                        ? theme.palette.grey[100]
                        : theme.palette.grey[700],
                  }}
                >
                  <MenuIcon />
                </IconButton>
                <img
                  src={isDarkTheme(theme) ? logoDarkThemeUrl : logoUrl}
                  alt="Asynqmon"
                  width={200}
                  height={48}
                />
              </Toolbar>
            </AppBar>
            <Box sx={{ display: "flex", width: "100vw" }}>
              <Drawer
                variant="permanent"
                open={isDrawerOpen}
                slotProps={{
                  paper: { sx: drawerPaperSx(isDrawerOpen) },
                }}
              >
                <AppBarSpacer />
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    height: "100%",
                    flexDirection: "column",
                  }}
                >
                  <List>
                    <div>
                      <ListItemLink
                        to={paths.HOME}
                        primary="Queues"
                        icon={<BarChartIcon />}
                      />
                      <ListItemLink
                        to={paths.SERVERS}
                        primary="Servers"
                        icon={<DoubleArrowIcon />}
                      />
                      <ListItemLink
                        to={paths.SCHEDULERS}
                        primary="Schedulers"
                        icon={<ScheduleIcon />}
                      />
                      <ListItemLink
                        to={paths.REDIS}
                        primary="Redis"
                        icon={<LayersIcon />}
                      />
                      {window.PROMETHEUS_SERVER_ADDRESS && (
                        <ListItemLink
                          to={paths.QUEUE_METRICS}
                          primary="Metrics"
                          icon={<TimelineIcon />}
                        />
                      )}
                    </div>
                  </List>
                  <List>
                    <ListItemLink
                      to={paths.SETTINGS}
                      primary="Settings"
                      icon={<SettingsIcon />}
                    />
                    <li>
                      <ListItemButton
                        component="a"
                        href="https://github.com/hibiken/asynqmon/issues"
                        target="_blank"
                        sx={navItemSx}
                      >
                        <ListItemIcon sx={navItemIconSx}>
                          <FeedbackIcon />
                        </ListItemIcon>
                        <ListItemText primary="Send Feedback" />
                      </ListItemButton>
                    </li>
                  </List>
                </Box>
              </Drawer>
              <Box
                component="main"
                sx={{
                  flex: 1,
                  height: "100vh",
                  overflow: "hidden",
                  bgcolor: "background.paper",
                }}
              >
                <Box
                  sx={{
                    height: "100%",
                    display: "flex",
                    paddingTop: "64px", // app-bar height
                    overflow: "scroll",
                  }}
                >
                  <Routes>
                    <Route
                      path={paths.TASK_DETAILS}
                      element={<TaskDetailsView />}
                    />
                    <Route path={paths.QUEUE_DETAILS} element={<TasksView />} />
                    <Route
                      path={paths.SCHEDULERS}
                      element={<SchedulersView />}
                    />
                    <Route path={paths.SERVERS} element={<ServersView />} />
                    <Route path={paths.REDIS} element={<RedisInfoView />} />
                    <Route path={paths.SETTINGS} element={<SettingsView />} />
                    <Route path={paths.HOME} element={<DashboardView />} />
                    <Route
                      path={paths.QUEUE_METRICS}
                      element={<MetricsView />}
                    />
                    <Route path="*" element={<PageNotFoundView />} />
                  </Routes>
                </Box>
              </Box>
            </Box>
          </Box>
          </PrototypeGate>
        </BrowserRouter>
      </NotificationsProvider>
    </ThemeProvider>
  );
}

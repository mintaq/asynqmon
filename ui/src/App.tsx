import React from "react";
import { connect, ConnectedProps } from "react-redux";
import { BrowserRouter as Router, Switch, Route } from "react-router-dom";
import {
  styled,
  StyledEngineProvider,
  Theme,
  ThemeProvider,
} from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import Toolbar from "@mui/material/Toolbar";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Snackbar from "@mui/material/Snackbar";
import SnackbarContent from "@mui/material/SnackbarContent";
import IconButton from "@mui/material/IconButton";
import Slide, { SlideProps } from "@mui/material/Slide";
import MenuIcon from "@mui/icons-material/Menu";
import BarChartIcon from "@mui/icons-material/BarChart";
import LayersIcon from "@mui/icons-material/Layers";
import SettingsIcon from "@mui/icons-material/Settings";
import ScheduleIcon from "@mui/icons-material/Schedule";
import FeedbackIcon from "@mui/icons-material/Feedback";
import TimelineIcon from "@mui/icons-material/Timeline";
import DoubleArrowIcon from "@mui/icons-material/DoubleArrow";
import CloseIcon from "@mui/icons-material/Close";
import { AppState } from "./store";
import { paths as getPaths } from "./paths";
import { createAppTheme, isDarkTheme, useThemeMode } from "./theme";
import { V4Bridge } from "./theme/v4Bridge";
import { closeSnackbar } from "./actions/snackbarActions";
import { toggleDrawer } from "./actions/settingsActions";
import ListItemLink from "./components/ListItemLink";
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

function mapStateToProps(state: AppState) {
  return {
    snackbar: state.snackbar,
    themePreference: state.settings.themePreference,
    isDrawerOpen: state.settings.isDrawerOpen,
  };
}

const mapDispatchToProps = {
  closeSnackbar,
  toggleDrawer,
};

const connector = connect(mapStateToProps, mapDispatchToProps);

function SlideUpTransition(props: SlideProps) {
  return <Slide {...props} direction="up" />;
}

function App(props: ConnectedProps<typeof connector>) {
  const mode = useThemeMode(props.themePreference);
  const theme = React.useMemo(() => createAppTheme(mode), [mode]);
  const paths = getPaths();
  return (
    // injectFirst puts the new MUI's styles before MUI v4's JSS styles, so a
    // v4 makeStyles class still overrides a new component's own styles.
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <V4Bridge mode={mode}>
          <Router>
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
                    onClick={props.toggleDrawer}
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
                  open={props.isDrawerOpen}
                  slotProps={{
                    paper: { sx: drawerPaperSx(props.isDrawerOpen) },
                  }}
                >
                  <Snackbar
                    anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
                    open={props.snackbar.isOpen}
                    autoHideDuration={6000}
                    onClose={props.closeSnackbar}
                    slots={{ transition: SlideUpTransition }}
                  >
                    <SnackbarContent
                      message={props.snackbar.message}
                      sx={{ bgcolor: "grey.A400", color: "common.white" }}
                      action={
                        <IconButton
                          size="small"
                          aria-label="close"
                          color="inherit"
                          onClick={props.closeSnackbar}
                          sx={{ p: "3px" }} // MUI v4's small padding
                        >
                          <CloseIcon
                            fontSize="small"
                            sx={{ color: "grey.400" }}
                          />
                        </IconButton>
                      }
                    />
                  </Snackbar>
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
                          sx={{
                            borderTopRightRadius: (theme) =>
                              theme.shell.navItemRadius,
                            borderBottomRightRadius: (theme) =>
                              theme.shell.navItemRadius,
                          }}
                        >
                          <ListItemIcon sx={{ minWidth: 56 }}>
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
                    <Switch>
                      <Route exact path={paths.TASK_DETAILS}>
                        <TaskDetailsView />
                      </Route>
                      <Route exact path={paths.QUEUE_DETAILS}>
                        <TasksView />
                      </Route>
                      <Route exact path={paths.SCHEDULERS}>
                        <SchedulersView />
                      </Route>
                      <Route exact path={paths.SERVERS}>
                        <ServersView />
                      </Route>
                      <Route exact path={paths.REDIS}>
                        <RedisInfoView />
                      </Route>
                      <Route exact path={paths.SETTINGS}>
                        <SettingsView />
                      </Route>
                      <Route exact path={paths.HOME}>
                        <DashboardView />
                      </Route>
                      <Route exact path={paths.QUEUE_METRICS}>
                        <MetricsView />
                      </Route>
                      <Route path="*">
                        <PageNotFoundView />
                      </Route>
                    </Switch>
                  </Box>
                </Box>
              </Box>
            </Box>
          </Router>
        </V4Bridge>
      </ThemeProvider>
    </StyledEngineProvider>
  );
}

export default connector(App);

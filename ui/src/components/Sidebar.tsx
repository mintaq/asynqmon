// Sidebar is the app's fixed left column (there is no top bar): the logo,
// the screens, every queue as a jump list, and the poll interval at the
// bottom, with Log out beside it when the server has Credentials. The
// current screen, or on a queue's pages the queue, has aria-current="page".
import { ReactNode } from "react";
import { Link as RouterLink, useLocation } from "react-router";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import { useTheme } from "@mui/material/styles";
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
import InsightsOutlinedIcon from "@mui/icons-material/InsightsOutlined";
import DnsOutlinedIcon from "@mui/icons-material/DnsOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import PauseIcon from "@mui/icons-material/Pause";
import LogoutIcon from "@mui/icons-material/Logout";
import Button from "@mui/material/Button";
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "../auth";
import { useNotify } from "../notifications";
import { logRequestError, toErrorString } from "../utils";
import { Queue } from "../api";
import { usePollIntervalMs } from "../hooks";
import { useQueues } from "../hooks/queueQueries";
import { paths, queueDetailsPath } from "../paths";
import { iconSize, isDarkTheme, microFontSize, radius } from "../theme";
import logoUrl from "../images/logo-color.svg";
import logoDarkThemeUrl from "../images/logo-white.svg";
import { formatCount } from "./queueFormat";

interface NavEntry {
  to: string;
  label: string;
  Icon: typeof LayersOutlinedIcon;
  isCurrent: (pathname: string) => boolean;
}

function navEntries(): NavEntry[] {
  const under = (prefix: string) => (p: string) =>
    p === prefix || p.startsWith(prefix + "/");
  return [
    {
      to: paths.HOME,
      label: "Queues",
      Icon: LayersOutlinedIcon,
      isCurrent: (p) => p === "/" || under("/queues")(p),
    },
    // Metrics needs a Prometheus server; without one there is nothing to show.
    ...(window.PROMETHEUS_SERVER_ADDRESS
      ? [
          {
            to: paths.QUEUE_METRICS,
            label: "Metrics",
            Icon: InsightsOutlinedIcon,
            isCurrent: under(paths.QUEUE_METRICS),
          },
        ]
      : []),
    {
      to: paths.SERVERS,
      label: "Servers",
      Icon: DnsOutlinedIcon,
      isCurrent: under(paths.SERVERS),
    },
    {
      to: paths.SCHEDULERS,
      label: "Schedulers",
      Icon: ScheduleOutlinedIcon,
      isCurrent: under(paths.SCHEDULERS),
    },
    {
      to: paths.REDIS,
      label: "Redis",
      Icon: StorageOutlinedIcon,
      isCurrent: under(paths.REDIS),
    },
    {
      to: paths.SETTINGS,
      label: "Settings",
      Icon: SettingsOutlinedIcon,
      isCurrent: under(paths.SETTINGS),
    },
  ];
}

// The current item is bold on the sunken grey, with a 2px accent bar at the
// sidebar's left edge.
const itemSx = (current: boolean) =>
  ({
    position: "relative",
    display: "flex",
    alignItems: "center",
    mx: 1,
    px: 1.25,
    borderRadius: 1,
    textDecoration: "none",
    color: current ? "text.primary" : "text.secondary",
    bgcolor: current ? "background.sunken" : "transparent",
    "&:hover": { bgcolor: "background.sunken", color: "text.primary" },
    "&::before": current
      ? {
          content: '""',
          position: "absolute",
          left: -8,
          top: 7,
          bottom: 7,
          width: 2,
          borderRadius: radius("indicator"),
          bgcolor: "accent",
        }
      : undefined,
  }) as const;

// A queue's page shows Queues as current, but only the queue's own item
// says so to a screen reader (ariaCurrent false): one current page.
function NavItem({
  to,
  current,
  ariaCurrent = current,
  children,
}: {
  to: string;
  current: boolean;
  ariaCurrent?: boolean;
  children: ReactNode;
}) {
  return (
    <Box
      component={RouterLink}
      to={to}
      aria-current={ariaCurrent ? "page" : undefined}
      sx={{
        ...itemSx(current),
        gap: 1.25,
        height: 30,
        fontWeight: current ? 600 : 500,
      }}
    >
      {children}
    </Box>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        fontSize: microFontSize,
        fontWeight: 600,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        color: "text.secondary",
      }}
    >
      {children}
    </Box>
  );
}

// One queue in the jump list: its name, a pause mark, its retry and archived
// counts in their state colours when not zero, and its size.
function QueueItem({ queue, current }: { queue: Queue; current: boolean }) {
  return (
    <Box
      component={RouterLink}
      to={queueDetailsPath(queue.queue)}
      aria-current={current ? "page" : undefined}
      sx={{ ...itemSx(current), gap: 0.875, height: 26, typography: "mono" }}
    >
      <Box
        component="span"
        sx={{
          flex: 1,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {queue.queue}
      </Box>
      {queue.paused && (
        <Tooltip title="Paused" placement="right">
          <PauseIcon
            aria-label="paused"
            aria-hidden={false}
            sx={{ fontSize: iconSize("xs"), color: "text.secondary" }}
          />
        </Tooltip>
      )}
      {(["retry", "archived"] as const).map(
        (state) =>
          queue[state] > 0 && (
            <Tooltip
              key={state}
              title={`${queue[state]} ${state}`}
              placement="right"
            >
              <Box
                component="span"
                aria-label={`${queue[state]} ${state}`}
                sx={{
                  fontSize: microFontSize,
                  color: (theme) => theme.palette.taskStates[state].fg,
                }}
              >
                {formatCount(queue[state])}
              </Box>
            </Tooltip>
          )
      )}
      <Box
        component="span"
        aria-label={`${queue.size} tasks`}
        sx={{
          fontSize: microFontSize,
          color: "text.secondary",
          minWidth: 18,
          textAlign: "right",
        }}
      >
        {formatCount(queue.size)}
      </Box>
    </Box>
  );
}

// LogOutButton clears the Session cookie and shows the login screen.
function LogOutButton() {
  const { logOut } = useAuth();
  const notify = useNotify();
  const { mutate, isPending } = useMutation({
    mutationFn: logOut,
    onError: (err) => {
      logRequestError("logout", err);
      notify(`Could not log out: ${toErrorString(err)}`, { error: true });
    },
  });
  return (
    <Button
      size="small"
      color="inherit"
      onClick={() => mutate()}
      disabled={isPending}
      startIcon={<LogoutIcon />}
      sx={{
        minWidth: 0,
        px: 0.75,
        py: 0,
        fontSize: microFontSize,
        color: "text.secondary",
        "& .MuiButton-startIcon > *:nth-of-type(1)": { fontSize: iconSize("xs") },
      }}
    >
      Log out
    </Button>
  );
}

export default function Sidebar() {
  const theme = useTheme();
  const { pathname } = useLocation();
  const { data } = useQueues();
  const pollMs = usePollIntervalMs();
  const queues = data?.queues ?? [];
  const currentQueue = pathname.startsWith("/queues/")
    ? decodeURIComponent(pathname.split("/")[2] ?? "")
    : null;
  const queueIsCurrent = queues.some((q) => q.queue === currentQueue);
  const auth = useAuth();
  return (
    <Box
      sx={{
        position: "fixed",
        inset: "0 auto 0 0",
        width: theme.shell.sidebarWidth,
        display: "flex",
        flexDirection: "column",
        bgcolor: "background.paper",
        borderRight: 1,
        borderColor: "divider",
        zIndex: theme.zIndex.appBar,
      }}
    >
      <Box
        component={RouterLink}
        to={paths.HOME}
        sx={{ display: "flex", alignItems: "center", height: 56, px: 2.25 }}
      >
        <Box
          component="img"
          src={isDarkTheme(theme) ? logoDarkThemeUrl : logoUrl}
          alt="Asynqmon"
          sx={{ height: 26, display: "block" }}
        />
      </Box>
      <Box
        component="nav"
        aria-label="Main"
        sx={{ display: "flex", flexDirection: "column", gap: 0.25, pt: 0.5 }}
      >
        {navEntries().map(({ to, label, Icon, isCurrent }) => (
          <NavItem
            key={to}
            to={to}
            current={isCurrent(pathname)}
            ariaCurrent={isCurrent(pathname) && !queueIsCurrent}
          >
            <Icon sx={{ fontSize: iconSize("md"), opacity: 0.85 }} />
            {label}
          </NavItem>
        ))}
      </Box>
      <Box sx={{ px: 2.25, pt: 3, pb: 1 }}>
        <SectionLabel>Queues</SectionLabel>
      </Box>
      <Box
        component="nav"
        aria-label="Queues"
        sx={{
          flex: 1,
          overflowY: "auto",
          pb: 2,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {queues.map((q) => (
          <QueueItem key={q.queue} queue={q} current={q.queue === currentQueue} />
        ))}
      </Box>
      <Box
        sx={{
          borderTop: 1,
          borderColor: "divider",
          px: 2.25,
          py: 1.25,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          minHeight: theme.shell.density.panelHead,
        }}
      >
        <Box
          component="span"
          sx={{ typography: "mono", fontSize: microFontSize, color: "text.secondary" }}
        >
          polling every {pollMs / 1000}s
        </Box>
        {auth.enabled && <LogOutButton />}
      </Box>
    </Box>
  );
}

// PROTOTYPE (#29), throwaway: variant C's frame. No sidebar: one top bar whose
// main element is the breadcrumb (Queues › default › retry › retry01), each
// crumb a menu to jump sideways; the rest of the app as small links on the right.
import { MouseEvent, ReactNode, useState } from "react";
import { useLocation, useMatch, useNavigate, useSearchParams } from "react-router";
import Box from "@mui/material/Box";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import logoUrl from "../../../images/logo-color.svg";
import logoDarkUrl from "../../../images/logo-white.svg";
import { TaskState } from "../../../types/taskState";
import {
  monoFont,
  paths,
  ProtoLink,
  queueDetailsPath,
  StateDot,
  stateLabel,
  taskStates,
  useProto,
  useQueueInfo,
  useQueueNames,
  useTask,
} from "../../shared";
import { COLUMN } from "./ui";

const Sep = () => (
  <Box component="span" sx={{ color: "text.disabled", px: 0.75, userSelect: "none" }}>
    ›
  </Box>
);

function Crumb({
  children,
  to,
  current,
  mono,
  onMenu,
}: {
  children: ReactNode;
  to?: string;
  current?: boolean;
  mono?: boolean;
  onMenu?: (e: MouseEvent<HTMLElement>) => void;
}) {
  const sx = {
    display: "inline-flex",
    alignItems: "center",
    gap: 0.5,
    px: 0.75,
    py: 0.25,
    borderRadius: "4px",
    fontFamily: mono ? monoFont : undefined,
    fontSize: mono ? 13 : 14,
    fontWeight: current ? 600 : 500,
    color: current ? "text.primary" : "text.secondary",
    textDecoration: "none",
    cursor: "pointer",
    border: 0,
    bgcolor: "transparent",
    "&:hover": { color: "text.primary", bgcolor: "action.hover" },
  } as const;
  if (onMenu) {
    return (
      <Box component="button" onClick={onMenu} sx={sx}>
        {children}
        <KeyboardArrowDownIcon sx={{ fontSize: 16, opacity: 0.6 }} />
      </Box>
    );
  }
  if (to && !current) {
    return (
      <Box component={ProtoLink} to={to} sx={sx}>
        {children}
      </Box>
    );
  }
  return (
    <Box component="span" sx={{ ...sx, cursor: "default", "&:hover": {} }}>
      {children}
    </Box>
  );
}

function Breadcrumb() {
  const taskMatch = useMatch(paths.TASK_DETAILS);
  const queueMatch = useMatch(paths.QUEUE_DETAILS);
  const [params] = useSearchParams();
  if (taskMatch?.params.qname && taskMatch.params.taskId) {
    return (
      <TaskBreadcrumb qname={taskMatch.params.qname} taskId={taskMatch.params.taskId} />
    );
  }
  const qname = queueMatch?.params.qname;
  if (!qname) return <PageCrumb />;
  const state = (params.get("status") as TaskState) ?? "active";
  return <Trail qname={qname} state={state} />;
}

// Pages outside the queue hierarchy: the crumb is the page itself.
function PageCrumb() {
  const { pathname } = useLocation();
  if (pathname === paths.HOME) return <Trail />;
  const page = navLinks.find((l) => l.to === pathname);
  return (
    <Box sx={{ display: "flex", alignItems: "center" }}>
      <Crumb to={paths.HOME}>Queues</Crumb>
      <Sep />
      <Crumb current>{page ? page.label : "Not found"}</Crumb>
    </Box>
  );
}

function TaskBreadcrumb({ qname, taskId }: { qname: string; taskId: string }) {
  const task = useTask(qname, taskId);
  return (
    <Trail qname={qname} state={task.data?.state as TaskState | undefined} taskId={taskId} />
  );
}

function Trail({
  qname,
  state,
  taskId,
}: {
  qname?: string;
  state?: TaskState;
  taskId?: string;
}) {
  const { data: names } = useQueueNames({ poll: false });
  const { data: info } = useQueueInfo(qname ?? "");
  const navigate = useNavigate();
  const { link } = useProto();

  const [queueAnchor, setQueueAnchor] = useState<HTMLElement | null>(null);
  const [stateAnchor, setStateAnchor] = useState<HTMLElement | null>(null);

  return (
    <Box sx={{ display: "flex", alignItems: "center", minWidth: 0 }}>
      <Crumb to={paths.HOME} current={!qname}>
        Queues
      </Crumb>
      {qname && (
        <>
          <Sep />
          <Crumb mono onMenu={(e) => setQueueAnchor(e.currentTarget)}>
            {qname}
          </Crumb>
          <Menu
            anchorEl={queueAnchor}
            open={!!queueAnchor}
            onClose={() => setQueueAnchor(null)}
          >
            {(names ?? []).map((n) => (
              <MenuItem
                key={n}
                selected={n === qname}
                sx={{ fontFamily: monoFont, fontSize: 13 }}
                onClick={() => {
                  setQueueAnchor(null);
                  navigate(link(queueDetailsPath(n, state ?? "active")));
                }}
              >
                {n}
              </MenuItem>
            ))}
          </Menu>
        </>
      )}
      {qname && state && (
        <>
          <Sep />
          <Crumb current={!taskId} onMenu={(e) => setStateAnchor(e.currentTarget)}>
            <StateDot state={state} size={7} />
            {stateLabel[state] ?? state}
          </Crumb>
          <Menu
            anchorEl={stateAnchor}
            open={!!stateAnchor}
            onClose={() => setStateAnchor(null)}
          >
            {taskStates.map((s) => (
              <MenuItem
                key={s}
                selected={s === state && !taskId}
                sx={{ fontSize: 13, gap: 1, minWidth: 180 }}
                onClick={() => {
                  setStateAnchor(null);
                  navigate(link(queueDetailsPath(qname, s)));
                }}
              >
                <StateDot state={s} size={7} />
                <Box sx={{ flex: 1 }}>{stateLabel[s]}</Box>
                <Box sx={{ fontFamily: monoFont, color: "text.secondary" }}>
                  {info ? info[s].toLocaleString() : ""}
                </Box>
              </MenuItem>
            ))}
          </Menu>
        </>
      )}
      {taskId && (
        <>
          <Sep />
          <Crumb mono current>
            {taskId}
          </Crumb>
        </>
      )}
    </Box>
  );
}

const navLinks = [
  { to: paths.SERVERS, label: "Servers" },
  { to: paths.SCHEDULERS, label: "Schedulers" },
  { to: paths.REDIS, label: "Redis" },
  { to: paths.QUEUE_METRICS, label: "Metrics" },
  { to: paths.SETTINGS, label: "Settings" },
];

export default function Shell({ children }: { children: ReactNode }) {
  const { mode } = useProto();
  const { pathname } = useLocation();
  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <Box
        component="header"
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          bgcolor: "background.paper",
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Box
          sx={{
            maxWidth: 1100,
            mx: "auto",
            px: 3,
            height: 52,
            display: "flex",
            alignItems: "center",
            gap: 2,
          }}
        >
          <ProtoLink to={paths.HOME} style={{ display: "flex", flexShrink: 0 }}>
            <img
              src={mode === "dark" ? logoDarkUrl : logoUrl}
              alt="Asynqmon"
              style={{ height: 20, display: "block" }}
            />
          </ProtoLink>
          <Box sx={{ width: "1px", height: 20, bgcolor: "divider", flexShrink: 0 }} />
          <Breadcrumb />
          <Box sx={{ flex: 1 }} />
          <Box component="nav" sx={{ display: "flex", gap: 2, flexShrink: 0 }}>
            {navLinks.map((l) => (
              <Box
                key={l.to}
                component={ProtoLink}
                to={l.to}
                aria-current={pathname === l.to ? "page" : undefined}
                sx={{
                  fontSize: 12.5,
                  color: pathname === l.to ? "text.primary" : "text.secondary",
                  fontWeight: pathname === l.to ? 600 : 400,
                  textDecoration: "none",
                  pb: "2px",
                  borderBottom: 2,
                  borderColor: pathname === l.to ? "primary.main" : "transparent",
                  "&:hover": { color: "text.primary" },
                }}
              >
                {l.label}
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
      <Box component="main" sx={{ maxWidth: COLUMN + 48, mx: "auto" }}>
        {children}
      </Box>
    </Box>
  );
}

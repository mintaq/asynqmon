// PROTOTYPE (#29), throwaway: variant A's frame. A narrow fixed sidebar (logo,
// nav, then every queue as a jump list), the content on the canvas. No top bar.
import { ReactNode } from "react";
import { useLocation } from "react-router";
import Box from "@mui/material/Box";
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
import DnsOutlinedIcon from "@mui/icons-material/DnsOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import InsightsOutlinedIcon from "@mui/icons-material/InsightsOutlined";
import logoUrl from "../../../images/logo-color.svg";
import logoDarkUrl from "../../../images/logo-white.svg";
import {
  monoFont,
  paths,
  ProtoLink,
  queueDetailsPath,
  useProto,
  useQueues,
} from "../../shared";
import { usePollIntervalMs } from "../../../hooks";
import { num, SectionLabel } from "./ui";

export const SIDEBAR_WIDTH = 216;

const nav = [
  { to: paths.HOME, label: "Queues", Icon: LayersOutlinedIcon },
  { to: paths.QUEUE_METRICS, label: "Metrics", Icon: InsightsOutlinedIcon },
  { to: paths.SERVERS, label: "Servers", Icon: DnsOutlinedIcon },
  { to: paths.SCHEDULERS, label: "Schedulers", Icon: ScheduleOutlinedIcon },
  { to: paths.REDIS, label: "Redis", Icon: StorageOutlinedIcon },
  { to: paths.SETTINGS, label: "Settings", Icon: SettingsOutlinedIcon },
];

function NavItem({
  to,
  active,
  children,
}: {
  to: string;
  active: boolean;
  children: ReactNode;
}) {
  const { tokens } = useProto();
  return (
    <Box
      component={ProtoLink}
      to={to}
      sx={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: 1.25,
        height: 30,
        px: 1.25,
        mx: 1,
        borderRadius: "5px",
        color: active ? "text.primary" : "text.secondary",
        bgcolor: active ? tokens.sunken : "transparent",
        fontWeight: active ? 600 : 500,
        fontSize: 13,
        textDecoration: "none",
        "&:hover": { bgcolor: tokens.sunken, color: "text.primary" },
        "&::before": active
          ? {
              content: '""',
              position: "absolute",
              left: -8,
              top: 7,
              bottom: 7,
              width: 2,
              borderRadius: 1,
              bgcolor: "primary.main",
            }
          : undefined,
      }}
    >
      {children}
    </Box>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const { mode, tokens } = useProto();
  const { pathname } = useLocation();
  const { data } = useQueues();
  const pollMs = usePollIntervalMs();
  const queues = data?.queues ?? [];
  const currentQueue = pathname.startsWith("/queues/")
    ? decodeURIComponent(pathname.split("/")[2] ?? "")
    : null;

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <Box
        component="nav"
        sx={{
          position: "fixed",
          inset: "0 auto 0 0",
          width: SIDEBAR_WIDTH,
          display: "flex",
          flexDirection: "column",
          bgcolor: "background.paper",
          borderRight: 1,
          borderColor: "divider",
          zIndex: 10,
        }}
      >
        <Box
          component={ProtoLink}
          to={paths.HOME}
          sx={{ display: "flex", alignItems: "center", height: 56, px: 2.25 }}
        >
          <Box
            component="img"
            src={mode === "dark" ? logoDarkUrl : logoUrl}
            alt="Asynqmon"
            sx={{ height: 26, display: "block" }}
          />
        </Box>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25, pt: 0.5 }}>
          {nav.map(({ to, label, Icon }) => {
            const active =
              to === paths.HOME
                ? pathname === "/" || pathname.startsWith("/queues")
                : pathname.startsWith(to);
            return (
              <NavItem key={to} to={to} active={active}>
                <Icon sx={{ fontSize: 17, opacity: 0.85 }} />
                {label}
              </NavItem>
            );
          })}
        </Box>

        <Box sx={{ px: 2.25, pt: 3, pb: 1 }}>
          <SectionLabel>Queues</SectionLabel>
        </Box>
        <Box sx={{ flex: 1, overflowY: "auto", pb: 2 }}>
          {queues.map((q) => {
            const active = q.queue === currentQueue;
            return (
              <Box
                key={q.queue}
                component={ProtoLink}
                to={queueDetailsPath(q.queue)}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  height: 26,
                  mx: 1,
                  px: 1.25,
                  borderRadius: "5px",
                  textDecoration: "none",
                  fontFamily: monoFont,
                  fontSize: 12,
                  color: active ? "text.primary" : "text.secondary",
                  bgcolor: active ? tokens.sunken : "transparent",
                  "&:hover": { bgcolor: tokens.sunken, color: "text.primary" },
                }}
              >
                <Box
                  sx={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    flexShrink: 0,
                    border: `1.5px solid ${q.paused ? tokens.textFaint : tokens.accent}`,
                    bgcolor: q.paused ? "transparent" : tokens.accent,
                  }}
                  title={q.paused ? "Paused" : "Running"}
                />
                <Box sx={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {q.queue}
                </Box>
                <Box sx={{ color: "text.disabled", fontSize: 11 }}>{num(q.size)}</Box>
              </Box>
            );
          })}
        </Box>
        <Box
          sx={{
            borderTop: 1,
            borderColor: "divider",
            px: 2.25,
            py: 1.25,
            fontSize: 11,
            color: "text.disabled",
            fontFamily: monoFont,
          }}
        >
          polling every {pollMs / 1000}s
        </Box>
      </Box>
      <Box component="main" sx={{ ml: `${SIDEBAR_WIDTH}px`, minWidth: 0 }}>
        {children}
      </Box>
    </Box>
  );
}

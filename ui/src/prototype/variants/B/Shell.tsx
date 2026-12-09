// PROTOTYPE (#29), throwaway: variant B's frame. One slim top bar (logo,
// text tabs, a global "jump to task" box); everything below it is panes
// that fill the viewport.
import { ReactNode, useEffect, useRef, useState } from "react";
import { useLocation, useMatch, useNavigate } from "react-router";
import Box from "@mui/material/Box";
import InputBase from "@mui/material/InputBase";
import { styled } from "@mui/material/styles";
import SearchIcon from "@mui/icons-material/Search";
import logoUrl from "../../../images/logo-color.svg";
import logoDarkUrl from "../../../images/logo-white.svg";
import {
  monoFont,
  paths,
  ProtoLink,
  taskDetailsPath,
  useConfirm,
  useProto,
  useToast,
} from "../../shared";
import { deleteQueueAsk } from "./Feedback";
import { Kbd } from "./ui";

const tabs = [
  { label: "Queues", to: paths.HOME },
  { label: "Servers", to: paths.SERVERS },
  { label: "Schedulers", to: paths.SCHEDULERS },
  { label: "Metrics", to: paths.QUEUE_METRICS },
  { label: "Redis", to: paths.REDIS },
  { label: "Settings", to: paths.SETTINGS },
];

const TabLink = styled(ProtoLink)({
  display: "flex",
  alignItems: "center",
  height: "100%",
  padding: "0 10px",
  fontSize: 13,
  fontWeight: 500,
  textDecoration: "none",
  borderBottom: "2px solid transparent",
  borderTop: "2px solid transparent",
});

// ?demo=confirm or ?demo=toast opens the dialog or the snackbar on load, for
// screenshots of them.
function useDemo() {
  const { search } = useLocation();
  const confirm = useConfirm();
  const toast = useToast();
  const demo = new URLSearchParams(search).get("demo");
  useEffect(() => {
    if (demo === "confirm")
      void confirm({ ...deleteQueueAsk("default", 72), destructive: true });
    if (demo === "toast") toast('Prototype: "Run retry task retry01" is not wired');
    // once per load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export default function Shell({ children }: { children: ReactNode }) {
  const { mode, tokens } = useProto();
  const { pathname } = useLocation();
  useDemo();
  const activeTab = (to: string) =>
    to === paths.HOME
      ? pathname === "/" || pathname.startsWith("/queues/")
      : pathname.startsWith(to);
  return (
    <Box
      sx={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        bgcolor: tokens.canvas,
        color: tokens.text,
      }}
    >
      <Box
        component="header"
        sx={{
          height: 44,
          flexShrink: 0,
          display: "flex",
          alignItems: "stretch",
          gap: 2,
          px: 2,
          bgcolor: tokens.surface,
          borderBottom: `1px solid ${tokens.border}`,
        }}
      >
        <ProtoLink
          to={paths.HOME}
          style={{ display: "flex", alignItems: "center", marginRight: 8 }}
        >
          <img
            src={mode === "dark" ? logoDarkUrl : logoUrl}
            alt="Asynqmon"
            style={{ height: 20, display: "block" }}
          />
        </ProtoLink>
        <Box component="nav" sx={{ display: "flex", alignItems: "stretch" }}>
          {tabs.map((t) => {
            const on = activeTab(t.to);
            return (
              <TabLink
                key={t.label}
                to={t.to}
                sx={{
                  color: on ? tokens.text : tokens.textMuted,
                  borderBottomColor: on ? tokens.accent : "transparent",
                  "&:hover": { color: tokens.text },
                }}
              >
                {t.label}
              </TabLink>
            );
          })}
        </Box>
        <Box sx={{ flex: 1 }} />
        <JumpBox />
      </Box>
      <Box
        component="main"
        sx={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          // plain links (no class of their own) take the accent
          "& a:not([class])": {
            color: tokens.accent,
            textDecoration: "none",
            "&:hover": { textDecoration: "underline" },
          },
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

// JumpBox: "queue/taskId", or a bare ID that resolves against the queue on
// screen (the queue page, a task page, or the Dashboard's selected queue).
function JumpBox() {
  const { tokens, link } = useProto();
  const navigate = useNavigate();
  const notify = useToast();
  const { search } = useLocation();
  const queueMatch = useMatch({ path: "/queues/:qname", end: false });
  const contextQueue =
    queueMatch?.params.qname ?? new URLSearchParams(search).get("q") ?? "";
  const [value, setValue] = useState("");
  const ref = useRef<HTMLInputElement>(null);

  // "/" focuses the box from anywhere, as in most dev tools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if (e.key === "/") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = () => {
    const v = value.trim();
    if (!v) return;
    const slash = v.indexOf("/");
    const [qname, id] =
      slash > 0 ? [v.slice(0, slash), v.slice(slash + 1)] : [contextQueue, v];
    if (!qname || !id) {
      notify("Type queue/taskId, or open a queue first");
      return;
    }
    setValue("");
    ref.current?.blur();
    navigate(link(taskDetailsPath(qname, id)));
  };

  return (
    <Box
      sx={{
        alignSelf: "center",
        display: "flex",
        alignItems: "center",
        gap: 0.75,
        width: 300,
        height: 28,
        px: 1,
        border: `1px solid ${tokens.border}`,
        borderRadius: "6px",
        bgcolor: tokens.sunken,
        "&:focus-within": { borderColor: tokens.accent, bgcolor: tokens.surface },
      }}
    >
      <SearchIcon sx={{ fontSize: 16, color: tokens.textMuted }} />
      <InputBase
        inputRef={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") ref.current?.blur();
        }}
        placeholder={
          contextQueue ? `Jump to task ID in ${contextQueue}…` : "Jump to queue/taskID…"
        }
        sx={{
          flex: 1,
          fontSize: 12,
          fontFamily: monoFont,
          "& input::placeholder": { fontFamily: "inherit", opacity: 1, color: tokens.textFaint },
        }}
      />
      <Kbd>/</Kbd>
    </Box>
  );
}

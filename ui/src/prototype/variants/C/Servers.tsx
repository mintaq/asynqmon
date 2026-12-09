// PROTOTYPE (#29), throwaway: variant C's Servers. One sentence of capacity,
// then each server as a row: its queue priorities as a proportional bar (the
// same idea as the queue's state bar: width = weight), its worker slots as a
// strip of cells (busy = filled), and the tasks it is running right now.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { ServerInfo } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import {
  listServers,
  monoFont,
  ProtoLink,
  queueDetailsPath,
  taskDetailsPath,
  timeAgo,
  useProto,
} from "../../shared";
import { Column, Dot, Num, PageTitle, Pill } from "./ui";

export default function Servers() {
  const poll = usePollIntervalMs();
  const { data, isPending, isError } = useQuery({
    queryKey: ["proto-servers"],
    queryFn: listServers,
    refetchInterval: poll,
  });
  const servers = data?.servers;

  const busy = servers?.reduce((n, s) => n + s.active_workers.length, 0) ?? 0;
  const slots = servers?.reduce((n, s) => n + s.concurrency, 0) ?? 0;
  const queues = new Set(servers?.flatMap((s) => Object.keys(s.queue_priorities)) ?? []);

  return (
    <Column>
      <PageTitle title="Servers">
        {isPending ? (
          <Skeleton width={360} />
        ) : servers ? (
          <>
            <Num>{servers.length}</Num> {servers.length === 1 ? "server" : "servers"} running
            <Dot />
            <Num>{busy}</Num> of <Num>{slots}</Num> workers busy
            <Dot />
            serving <Num>{queues.size}</Num> {queues.size === 1 ? "queue" : "queues"}
          </>
        ) : null}
      </PageTitle>
      {isError && <Box sx={{ color: "error.main", py: 3 }}>Could not load the servers.</Box>}
      <Box sx={{ mt: 3, borderTop: 1, borderColor: "divider" }}>
        {isPending &&
          [0, 1].map((i) => (
            <Box key={i} sx={{ py: 2, borderBottom: 1, borderColor: "divider" }}>
              <Skeleton width={260} />
              <Skeleton variant="rectangular" height={24} sx={{ mt: 1 }} />
            </Box>
          ))}
        {servers?.length === 0 && (
          <Box sx={{ py: 6, textAlign: "center", color: "text.secondary" }}>
            No server is running. A server shows up here once it starts processing a queue.
          </Box>
        )}
        {servers?.map((s, i) => <ServerRow key={s.id} server={s} defaultOpen={i === 0} />)}
      </Box>
    </Column>
  );
}

function ServerRow({ server: s, defaultOpen }: { server: ServerInfo; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const { tokens } = useProto();
  const prios = Object.entries(s.queue_priorities).sort((a, b) => b[1] - a[1]);
  const busy = s.active_workers.length;
  return (
    <Box sx={{ py: 2, borderBottom: 1, borderColor: "divider" }}>
      {/* line 1: identity */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
        <Box sx={{ fontFamily: monoFont, fontSize: 14, fontWeight: 600 }}>
          {s.host}
          <Box component="span" sx={{ color: "text.secondary", fontWeight: 400 }}>
            :{s.pid}
          </Box>
        </Box>
        <Pill sx={s.status === "active" ? { color: "text.primary", borderColor: "text.secondary" } : undefined}>
          {s.status}
        </Pill>
        <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>started {timeAgo(s.start_time)}</Box>
        <Box sx={{ flex: 1 }} />
        <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
          <Num>{busy}</Num> / <Num>{s.concurrency}</Num> workers busy
        </Box>
      </Box>

      {/* line 2: priorities and worker slots */}
      <Box sx={{ mt: 1.5, display: "grid", gridTemplateColumns: "minmax(0,1fr) 260px", columnGap: 4 }}>
        <Box>
          <Box sx={{ fontSize: 11, color: "text.secondary", mb: 0.5 }}>
            Queue priority{s.strict_priority_enabled ? " · strict" : " · weighted"}
          </Box>
          <Box sx={{ display: "flex", gap: "2px" }}>
            {prios.map(([q, w]) => (
              <Tooltip key={q} title={`${q}: weight ${w}`} disableInteractive>
                <Box
                  component={ProtoLink}
                  to={queueDetailsPath(q)}
                  sx={{
                    flex: `${w} 1 0px`,
                    minWidth: 70,
                    height: 26,
                    px: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                    fontFamily: monoFont,
                    fontSize: 12,
                    textDecoration: "none",
                    color: "text.primary",
                    bgcolor: tokens.sunken,
                    border: 1,
                    borderColor: "divider",
                    borderRadius: "4px",
                    "&:hover": { borderColor: "primary.main" },
                  }}
                >
                  <span>{q}</span>
                  <Box component="span" sx={{ color: "text.secondary" }}>
                    {w}
                  </Box>
                </Box>
              </Tooltip>
            ))}
          </Box>
        </Box>
        <Box>
          <Box sx={{ fontSize: 11, color: "text.secondary", mb: 0.5 }}>Worker slots</Box>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: "3px" }}>
            {Array.from({ length: Math.min(s.concurrency, 96) }, (_, i) => (
              <Box
                key={i}
                sx={{
                  width: s.concurrency > 32 ? 8 : 18,
                  height: s.concurrency > 32 ? 8 : 26,
                  borderRadius: "3px",
                  bgcolor: i < busy ? "primary.main" : "transparent",
                  border: 1,
                  borderColor: i < busy ? "primary.main" : tokens.borderStrong,
                }}
              />
            ))}
          </Box>
        </Box>
      </Box>

      {/* line 3: what it is running */}
      <Box
        component="button"
        onClick={() => setOpen(!open)}
        disabled={busy === 0}
        sx={{
          all: "unset",
          mt: 1.5,
          display: "inline-flex",
          alignItems: "center",
          gap: 0.5,
          fontSize: 12.5,
          color: busy ? "text.secondary" : "text.disabled",
          cursor: busy ? "pointer" : "default",
          "&:hover": busy ? { color: "text.primary" } : {},
        }}
      >
        {busy > 0 && (
          <ExpandMoreIcon
            sx={{ fontSize: 16, transform: open ? "none" : "rotate(-90deg)", transition: "transform 120ms" }}
          />
        )}
        {busy === 0 ? "Idle: no task running" : `${busy} running ${busy === 1 ? "task" : "tasks"}`}
      </Box>
      {open && busy > 0 && (
        <Box
          component="table"
          sx={{
            mt: 1,
            width: "100%",
            borderCollapse: "collapse",
            tableLayout: "fixed",
            border: 1,
            borderColor: "divider",
            bgcolor: "background.paper",
            "& td, & th": {
              px: 1.25,
              height: 32,
              fontSize: 12.5,
              textAlign: "left",
              borderBottom: 1,
              borderColor: "divider",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            },
            "& th": { height: 28, fontSize: 11.5, fontWeight: 500, color: "text.secondary", bgcolor: tokens.sunken },
            "& tr:last-of-type td": { borderBottom: 0 },
          }}
        >
          <colgroup>
            <col style={{ width: 120 }} />
            <col style={{ width: 110 }} />
            <col style={{ width: 160 }} />
            <col />
            <col style={{ width: 100 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Task</th>
              <th>Queue</th>
              <th>Type</th>
              <th>Payload</th>
              <th>Started</th>
            </tr>
          </thead>
          <tbody>
            {s.active_workers.map((w) => (
              <tr key={w.task_id}>
                <td>
                  <Box
                    component={ProtoLink}
                    to={taskDetailsPath(w.queue, w.task_id)}
                    sx={{ fontFamily: monoFont, fontSize: 12, color: "primary.main", textDecoration: "none" }}
                  >
                    {w.task_id}
                  </Box>
                </td>
                <td>
                  <Box
                    component={ProtoLink}
                    to={queueDetailsPath(w.queue, "active")}
                    sx={{ fontFamily: monoFont, fontSize: 12, color: "text.primary", textDecoration: "none" }}
                  >
                    {w.queue}
                  </Box>
                </td>
                <Box component="td" sx={{ fontFamily: monoFont, fontSize: "12px !important" }}>
                  {w.task_type}
                </Box>
                <Box
                  component="td"
                  title={w.task_payload}
                  sx={{ fontFamily: monoFont, fontSize: "12px !important", color: "text.secondary" }}
                >
                  {w.task_payload}
                </Box>
                <Box component="td" sx={{ fontFamily: monoFont, fontSize: "12px !important" }}>
                  {timeAgo(w.start_time)}
                </Box>
              </tr>
            ))}
          </tbody>
        </Box>
      )}
    </Box>
  );
}

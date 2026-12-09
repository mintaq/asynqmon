// PROTOTYPE (#29), throwaway: variant A's Servers. One dense row per worker
// server; a row expands in place to its active workers and queue priorities.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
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
import {
  absTime,
  BodyRow,
  cellSx,
  EmptyState,
  HeadRow,
  M,
  num,
  numCellSx,
  Page,
  PageHeader,
  Panel,
  PanelHeader,
  SectionLabel,
  GridTable,
  LoadError,
  monoCellSx,
  ROW_H,
  StaleNotice,
} from "./ui";

const grid = "36px minmax(240px, 2fr) 130px 110px minmax(200px, 2fr) 170px";

function Busy({ busy, total }: { busy: number; total: number }) {
  const { tokens } = useProto();
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "100%", justifyContent: "flex-end" }}>
      <Box sx={{ display: "flex", gap: "2px" }}>
        {Array.from({ length: total }, (_, i) => (
          <Box
            key={i}
            sx={{ width: 6, height: 12, borderRadius: "1px", bgcolor: i < busy ? tokens.textMuted : tokens.border }}
          />
        )).slice(0, 32)}
      </Box>
      <span>
        {busy}
        <Box component="span" sx={{ color: "text.secondary" }}>/{total}</Box>
      </span>
    </Box>
  );
}

function Status({ status }: { status: string }) {
  const { tokens } = useProto();
  // Neutral: the accent is for links and selection, not for data.
  const ok = status === "active";
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
      <Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: ok ? tokens.textMuted : "transparent", border: `1.5px solid ${tokens.textMuted}` }} />
      {ok ? "running" : status}
    </Box>
  );
}

function Priorities({ s }: { s: ServerInfo }) {
  const { tokens } = useProto();
  const entries = Object.entries(s.queue_priorities).sort((a, b) => b[1] - a[1]);
  return (
    <Box sx={{ display: "flex", gap: 0.5, flexWrap: "nowrap", overflow: "hidden" }}>
      {entries.map(([q, p]) => (
        <Box
          key={q}
          component="span"
          sx={{
            fontFamily: monoFont,
            fontSize: 11,
            px: 0.75,
            py: 0.125,
            border: `1px solid ${tokens.border}`,
            borderRadius: "4px",
            whiteSpace: "nowrap",
          }}
        >
          {q}
          <Box component="span" sx={{ color: "text.secondary" }}>:{p}</Box>
        </Box>
      ))}
    </Box>
  );
}

function Expanded({ s }: { s: ServerInfo }) {
  const { tokens } = useProto();
  const wgrid = "minmax(140px, 1fr) minmax(130px, 1fr) 110px minmax(200px, 3fr) 110px";
  const total = Object.values(s.queue_priorities).reduce((a, b) => a + b, 0);
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 280px", gap: 2, px: 2, py: 1.75, pl: 6.5, bgcolor: tokens.sunken, borderBottom: 1, borderColor: "divider" }}>
      <Box>
        <SectionLabel>Active workers · {s.active_workers.length}</SectionLabel>
        <Panel sx={{ mt: 1 }}>
          <GridTable label={`Active workers on ${s.host}:${s.pid}`}>
          <HeadRow grid={wgrid}>
            <Box sx={cellSx}>Task ID</Box>
            <Box sx={cellSx}>Type</Box>
            <Box sx={cellSx}>Queue</Box>
            <Box sx={cellSx}>Payload</Box>
            <Box sx={{ ...cellSx, justifyContent: "flex-end" }}>Started</Box>
          </HeadRow>
          {s.active_workers.length === 0 ? (
            <EmptyState title="Idle">No task is running on this server right now.</EmptyState>
          ) : (
            s.active_workers.map((w) => (
              <BodyRow key={w.task_id} grid={wgrid}>
                <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12 }}>
                  <Box component={ProtoLink} to={taskDetailsPath(w.queue, w.task_id)} sx={{ color: "text.primary", fontWeight: 500, textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", "&:hover": { color: "primary.main", textDecoration: "underline" } }}>
                    {w.task_id}
                  </Box>
                </Box>
                <Box sx={monoCellSx}>{w.task_type}</Box>
                <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12 }}>
                  <Box component={ProtoLink} to={queueDetailsPath(w.queue, "active")} sx={{ color: "text.secondary", textDecoration: "none", "&:hover": { color: "primary.main" } }}>
                    {w.queue}
                  </Box>
                </Box>
                <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, color: "text.secondary", whiteSpace: "nowrap" }}>
                  <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>{w.task_payload}</Box>
                </Box>
                <Box sx={numCellSx}>
                  <Tooltip title={absTime(w.start_time)}>
                    <span>{timeAgo(w.start_time)}</span>
                  </Tooltip>
                </Box>
              </BodyRow>
            ))
          )}
          </GridTable>
        </Panel>
      </Box>
      <Box>
        <SectionLabel>Queue priorities</SectionLabel>
        <Panel sx={{ mt: 1, p: 1.5, display: "flex", flexDirection: "column", gap: 1 }}>
          {Object.entries(s.queue_priorities)
            .sort((a, b) => b[1] - a[1])
            .map(([q, p]) => (
              <Box key={q} sx={{ display: "grid", gridTemplateColumns: "90px 1fr 24px", alignItems: "center", gap: 1, fontFamily: monoFont, fontSize: 12 }}>
                <span>{q}</span>
                <Box sx={{ height: 4, borderRadius: 2, bgcolor: tokens.border, overflow: "hidden" }}>
                  <Box sx={{ width: `${(p / total) * 100}%`, height: "100%", bgcolor: tokens.textMuted }} />
                </Box>
                <Box sx={{ textAlign: "right", color: "text.secondary" }}>{p}</Box>
              </Box>
            ))}
          <Box sx={{ fontSize: 12, color: "text.secondary", borderTop: 1, borderColor: "divider", pt: 1, mt: 0.25 }}>
            Strict priority <M>{s.strict_priority_enabled ? "on" : "off"}</M>
          </Box>
        </Panel>
      </Box>
    </Box>
  );
}

export default function Servers() {
  const { tokens } = useProto();
  const pollMs = usePollIntervalMs();
  const { data, isPending, error, dataUpdatedAt } = useQuery({
    queryKey: ["proto-A-servers"],
    queryFn: listServers,
    refetchInterval: pollMs,
  });
  const servers = data?.servers ?? [];
  // Expanded by default: a deployment has few servers, and the workers are
  // what one comes here for.
  const [closed, setClosed] = useState<string[]>([]);
  const busy = servers.reduce((n, s) => n + s.active_workers.length, 0);
  const capacity = servers.reduce((n, s) => n + s.concurrency, 0);
  const toggle = (id: string) => setClosed(closed.includes(id) ? closed.filter((x) => x !== id) : [...closed, id]);

  return (
    <Page>
      <PageHeader
        title="Servers"
        sub={
          isPending ? (
            <Skeleton width={260} />
          ) : (
            <>
              <M>{num(servers.length)}</M> worker server{servers.length === 1 ? "" : "s"} · <M>{num(busy)}</M> of <M>{num(capacity)}</M> workers busy
            </>
          )
        }
      />
      <Panel>
        <PanelHeader title="Worker servers" />
        {data && <StaleNotice error={error} updatedAt={dataUpdatedAt} />}
        <GridTable label="Worker servers">
        <HeadRow grid={grid}>
          <Box sx={cellSx} />
          <Box sx={cellSx}>Host:PID</Box>
          <Box sx={cellSx}>Started</Box>
          <Box sx={cellSx}>Status</Box>
          <Box sx={cellSx}>Queues (priority)</Box>
          <Box sx={{ ...cellSx, justifyContent: "flex-end" }}>Workers busy</Box>
        </HeadRow>
        {error && !data ? (
          <LoadError what="servers" error={error} />
        ) : isPending ? (
          <Box sx={{ p: 1.5 }}>
            <Skeleton height={ROW_H} />
            <Skeleton height={ROW_H} />
          </Box>
        ) : servers.length === 0 ? (
          <EmptyState title="No servers running">
            A worker server shows up here while it is connected to this Redis (it sends a heartbeat every few seconds).
          </EmptyState>
        ) : (
          servers.map((s) => {
            const isOpen = !closed.includes(s.id);
            return (
              <Box key={s.id}>
                <BodyRow grid={grid} onClick={() => toggle(s.id)} sx={isOpen ? { bgcolor: tokens.sunken } : undefined}>
                  <Box sx={{ ...cellSx, justifyContent: "center", px: 0 }}>
                    <Box
                      component="button"
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? "Collapse" : "Expand"} ${s.host}:${s.pid}`}
                      onClick={(e: React.MouseEvent) => {
                        e.stopPropagation();
                        toggle(s.id);
                      }}
                      sx={{ all: "unset", cursor: "pointer", display: "grid", placeItems: "center", borderRadius: "4px" }}
                    >
                    <KeyboardArrowRightIcon sx={{ fontSize: 18, color: "text.secondary", transition: "transform 120ms", transform: isOpen ? "rotate(90deg)" : "none" }} />
                    </Box>
                  </Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, fontWeight: 500 }}>
                    <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {s.host}
                      <Box component="span" sx={{ color: "text.secondary", fontWeight: 400 }}>:{s.pid}</Box>
                    </Box>
                  </Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, color: "text.secondary" }}>
                    <Tooltip title={absTime(s.start_time)}>
                      <span>{timeAgo(s.start_time)}</span>
                    </Tooltip>
                  </Box>
                  <Box sx={{ ...cellSx, fontSize: 12 }}>
                    <Status status={s.status} />
                  </Box>
                  <Box sx={cellSx}>
                    <Priorities s={s} />
                  </Box>
                  <Box sx={numCellSx}>
                    <Busy busy={s.active_workers.length} total={s.concurrency} />
                  </Box>
                </BodyRow>
                {isOpen && <Expanded s={s} />}
              </Box>
            );
          })
        )}
        </GridTable>
      </Panel>
    </Page>
  );
}

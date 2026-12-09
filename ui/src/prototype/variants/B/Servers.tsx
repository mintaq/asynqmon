// PROTOTYPE (#29), throwaway: variant B's Servers. Two panes: the worker
// servers on the left (busy/concurrency at a glance), the selected one in
// detail on the right: its queues and priorities, and every task it is
// running now, each a link into the queue page's inspector.
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import { ServerInfo } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import {
  listServers,
  monoFont,
  ProtoLink,
  queueDetailsPath,
  timeAgo,
  useProto,
} from "../../shared";
import {
  absTime,
  Figures,
  Hint,
  ListItem,
  num,
  Pane,
  PaneBody,
  PaneHeader,
  Section,
  useParamSetter,
} from "./ui";

function since(ts: string): string {
  return timeAgo(ts).replace(/ ago$/, "");
}

export default function Servers() {
  const { tokens } = useProto();
  const poll = usePollIntervalMs();
  const { data, isPending, isError } = useQuery({
    queryKey: ["proto-B-servers"],
    queryFn: listServers,
    refetchInterval: poll,
  });
  const [params, setParam] = useParamSetter();
  const servers = [...(data?.servers ?? [])].sort((a, b) =>
    `${a.host}:${a.pid}`.localeCompare(`${b.host}:${b.pid}`)
  );
  const selected =
    servers.find((s) => s.id === params.get("server")) ?? servers[0] ?? null;
  const busy = servers.reduce((n, s) => n + s.active_workers.length, 0);
  const capacity = servers.reduce((n, s) => n + s.concurrency, 0);

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: "flex" }}>
      <Pane sx={{ width: 380, flexShrink: 0 }}>
        <PaneHeader>
          <Box sx={{ fontSize: 13, fontWeight: 600 }}>Servers</Box>
          <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>
            {data ? servers.length : ""}
          </Box>
          <Box sx={{ flex: 1 }} />
          {data && servers.length > 0 && (
            <Box sx={{ fontSize: 12, color: tokens.textMuted }}>
              <Box component="span" sx={{ fontFamily: monoFont, color: tokens.text }}>
                {busy}/{capacity}
              </Box>{" "}
              workers busy
            </Box>
          )}
        </PaneHeader>
        <PaneBody>
          {isError ? (
            <Hint>Could not load the servers. See the server logs.</Hint>
          ) : isPending ? null : servers.length === 0 ? (
            <Hint>
              No servers are running. A server shows up here once an asynq worker
              connects to this Redis.
            </Hint>
          ) : (
            servers.map((s) => (
              <ServerRow
                key={s.id}
                server={s}
                selected={s.id === selected?.id}
                onClick={() => setParam({ server: s.id })}
              />
            ))
          )}
        </PaneBody>
      </Pane>
      <Pane sx={{ flex: 1 }}>
        {selected ? (
          <ServerDetail key={selected.id} server={selected} />
        ) : (
          !isPending && <Hint sx={{ bgcolor: tokens.canvas, flex: 1 }}>No server selected.</Hint>
        )}
      </Pane>
    </Box>
  );
}

function Meter({ value, max }: { value: number; max: number }) {
  const { tokens } = useProto();
  return (
    <Box
      sx={{
        width: 56,
        height: 6,
        borderRadius: "3px",
        bgcolor: tokens.sunken,
        border: `1px solid ${tokens.border}`,
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      <Box
        sx={{
          width: `${max ? Math.min(100, (value / max) * 100) : 0}%`,
          height: "100%",
          bgcolor: tokens.accent,
        }}
      />
    </Box>
  );
}

function StatusMark({ status }: { status: string }) {
  const { tokens } = useProto();
  const on = status === "active";
  return (
    <Box
      component="span"
      sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 12 }}
    >
      <Box
        component="span"
        sx={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          bgcolor: on ? tokens.accent : tokens.textFaint,
        }}
      />
      <Box component="span" sx={{ color: on ? tokens.text : tokens.textMuted }}>
        {status}
      </Box>
    </Box>
  );
}

function ServerRow({
  server,
  selected,
  onClick,
}: {
  server: ServerInfo;
  selected: boolean;
  onClick: () => void;
}) {
  const { tokens } = useProto();
  const busy = server.active_workers.length;
  return (
    <ListItem selected={selected} onClick={onClick}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Box
          sx={{
            fontFamily: monoFont,
            fontSize: 12.5,
            fontWeight: 600,
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {server.host}:{server.pid}
        </Box>
        <StatusMark status={server.status} />
      </Box>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          mt: 0.5,
          fontSize: 12,
          color: tokens.textMuted,
        }}
      >
        <Meter value={busy} max={server.concurrency} />
        <Box component="span" sx={{ fontFamily: monoFont, color: tokens.text }}>
          {busy}/{server.concurrency}
        </Box>
        <Box component="span">· up {since(server.start_time)} ·</Box>
        <Box
          component="span"
          sx={{
            fontFamily: monoFont,
            fontSize: 11.5,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {Object.keys(server.queue_priorities).join(" ")}
        </Box>
      </Box>
    </ListItem>
  );
}

function ServerDetail({ server }: { server: ServerInfo }) {
  const { tokens } = useProto();
  const queues = Object.entries(server.queue_priorities).sort((a, b) => b[1] - a[1]);
  const total = queues.reduce((n, [, p]) => n + p, 0);
  const busy = server.active_workers.length;
  return (
    <>
      <PaneHeader sx={{ minHeight: 56, px: 2.5, gap: 1.5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
            <Box component="h1" sx={{ m: 0, fontFamily: monoFont, fontSize: 17, fontWeight: 600 }}>
              {server.host}:{server.pid}
            </Box>
            <StatusMark status={server.status} />
          </Box>
          <Box sx={{ fontSize: 12, color: tokens.textMuted, fontFamily: monoFont }}>
            {server.id}
          </Box>
        </Box>
      </PaneHeader>
      <PaneBody sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Figures
          items={[
            { label: "Busy workers", value: `${busy} / ${server.concurrency}` },
            { label: "Idle", value: num(server.concurrency - busy) },
            { label: "Started", value: timeAgo(server.start_time) },
            { label: "Strict priority", value: server.strict_priority_enabled ? "on" : "off" },
          ]}
        />

        <Section
          title="Queues"
          aside={
            server.strict_priority_enabled
              ? "strict: a lower queue waits until every higher one is empty"
              : "weighted: share of the time each queue is picked"
          }
        >
          <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: "6px", overflow: "hidden" }}>
            {queues.map(([q, p]) => (
              <Box
                key={q}
                sx={{
                  display: "grid",
                  gridTemplateColumns: "180px 60px 1fr 56px",
                  alignItems: "center",
                  gap: 1.5,
                  px: 1.5,
                  py: 0.75,
                  borderBottom: `1px solid ${tokens.border}`,
                  "&:last-of-type": { borderBottom: 0 },
                  fontSize: 12.5,
                }}
              >
                <Box sx={{ fontFamily: monoFont }}>
                  <ProtoLink to={queueDetailsPath(q)}>{q}</ProtoLink>
                </Box>
                <Box sx={{ fontFamily: monoFont, color: tokens.textMuted }}>prio {p}</Box>
                <Box sx={{ height: 6, bgcolor: tokens.sunken, borderRadius: "3px", overflow: "hidden" }}>
                  <Box
                    sx={{ width: `${total ? (p / total) * 100 : 0}%`, height: "100%", bgcolor: tokens.accent }}
                  />
                </Box>
                <Box sx={{ fontFamily: monoFont, textAlign: "right", color: tokens.textMuted }}>
                  {total ? Math.round((p / total) * 100) : 0}%
                </Box>
              </Box>
            ))}
          </Box>
        </Section>

        <Section title="Running now" aside={busy ? `${busy} tasks · open one to inspect it` : undefined}>
          {busy === 0 ? (
            <Box
              sx={{
                p: 1.5,
                fontSize: 12.5,
                color: tokens.textMuted,
                border: `1px dashed ${tokens.borderStrong}`,
                borderRadius: "6px",
              }}
            >
              Idle: no task is running on this server.
            </Box>
          ) : (
            <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: "6px", overflow: "hidden" }}>
              {server.active_workers.map((w) => (
                <Box
                  key={w.task_id}
                  component={ProtoLink}
                  to={`${queueDetailsPath(w.queue, "active")}&task=${encodeURIComponent(w.task_id)}`}
                  sx={{
                    display: "block",
                    px: 1.5,
                    py: 0.875,
                    color: tokens.text,
                    textDecoration: "none",
                    borderBottom: `1px solid ${tokens.border}`,
                    "&:last-of-type": { borderBottom: 0 },
                    "&:hover": { bgcolor: tokens.sunken },
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "baseline", gap: 1.25 }}>
                    <Box sx={{ fontFamily: monoFont, fontSize: 12.5, fontWeight: 600 }}>{w.task_id}</Box>
                    <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>{w.task_type}</Box>
                    <Box sx={{ flex: 1 }} />
                    <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>{w.queue}</Box>
                    <Box sx={{ fontSize: 12, color: tokens.textMuted, whiteSpace: "nowrap" }}>
                      started {timeAgo(w.start_time)}
                    </Box>
                  </Box>
                  <Box
                    title={absTime(w.start_time)}
                    sx={{
                      mt: 0.25,
                      fontFamily: monoFont,
                      fontSize: 11.5,
                      color: tokens.textFaint,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {w.task_payload}
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Section>
      </PaneBody>
    </>
  );
}

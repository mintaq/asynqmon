// PROTOTYPE (#29), throwaway: variant C's Schedulers. The entries share one
// time axis (12 hours back to 12 hours ahead, "now" in the middle): each
// entry is a lane with its past enqueues as dots and its next ones as rings,
// so "what fires when" reads at a glance. A lane opens into the entry's
// details and its enqueue history as a vertical timeline, like Task details.
import { ReactNode, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { SchedulerEnqueueEvent, SchedulerEntry } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import {
  durationBefore,
  listSchedulerEnqueueEvents,
  listSchedulerEntries,
  monoFont,
  prettifyPayload,
  ProtoLink,
  queueDetailsPath,
  taskDetailsPath,
  timeAgo,
  useProto,
} from "../../shared";
import { CodeBlock, Column, Dot, fmtTime, hasTime, Num, PageTitle } from "./ui";

const HALF = 12 * 3600 * 1000; // the axis spans now ± 12h
const grid = "220px minmax(0,1fr) 110px";

function queueOf(e: SchedulerEntry): string {
  for (const o of e.options) {
    const m = /^Queue\("(.*)"\)$/.exec(o);
    if (m) return m[1];
  }
  return "default";
}

// "@every 30m" / "@every 1h30m" → ms, else null (cron specs aren't projected).
function everyMs(spec: string): number | null {
  const m = /^@every\s+(.+)$/.exec(spec.trim());
  if (!m) return null;
  let ms = 0;
  for (const [, n, u] of Array.from(m[1].matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g))) {
    ms += parseFloat(n) * ({ h: 3600e3, m: 60e3, s: 1e3, ms: 1 } as Record<string, number>)[u];
  }
  return ms > 0 ? ms : null;
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function useEvents(id: string) {
  const poll = usePollIntervalMs();
  return useQuery({
    queryKey: ["proto-scheduler-events", id],
    queryFn: () => listSchedulerEnqueueEvents(id),
    refetchInterval: poll,
  });
}

export default function Schedulers() {
  const poll = usePollIntervalMs();
  const now = useNow(poll);
  const { data, isPending, isError } = useQuery({
    queryKey: ["proto-scheduler-entries"],
    queryFn: listSchedulerEntries,
    refetchInterval: poll,
  });
  const entries = [...(data?.entries ?? [])].sort(
    (a, b) => Date.parse(a.next_enqueue_at) - Date.parse(b.next_enqueue_at)
  );
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  const openId = open === undefined ? entries[0]?.id : open;
  const next = entries[0];

  return (
    <Column>
      <PageTitle title="Schedulers">
        {isPending ? (
          <Skeleton width={420} />
        ) : entries.length > 0 && next ? (
          <>
            <Num>{entries.length}</Num> periodic {entries.length === 1 ? "task" : "tasks"}
            <Dot />
            next:{" "}
            <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>
              {next.task_type}
            </Box>{" "}
            into{" "}
            <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>
              {queueOf(next)}
            </Box>{" "}
            <Num>{durationBefore(next.next_enqueue_at)}</Num>
          </>
        ) : null}
      </PageTitle>
      {isError && <Box sx={{ color: "error.main", py: 3 }}>Could not load the scheduler entries.</Box>}
      {!isPending && entries.length === 0 && !isError && (
        <Box
          sx={{
            mt: 3,
            py: 6,
            textAlign: "center",
            color: "text.secondary",
            border: 1,
            borderStyle: "dashed",
            borderColor: "divider",
            borderRadius: "6px",
          }}
        >
          No scheduler is running. Entries appear while an asynq Scheduler process is up.
        </Box>
      )}
      {entries.length > 0 && (
        <Box sx={{ mt: 3 }}>
          <Axis now={now} />
          <Box sx={{ borderTop: 1, borderColor: "divider" }}>
            {entries.map((e) => (
              <Lane
                key={e.id}
                entry={e}
                now={now}
                open={e.id === openId}
                onToggle={() => setOpen(e.id === openId ? null : e.id)}
              />
            ))}
          </Box>
        </Box>
      )}
    </Column>
  );
}

function Axis({ now }: { now: number }) {
  const ticks = [-12, -6, 0, 6, 12];
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: grid, columnGap: 2, px: 1, pb: 0.75 }}>
      <Box sx={{ fontSize: 11, color: "text.secondary" }}>Entry</Box>
      <Box sx={{ position: "relative", height: 16 }}>
        {ticks.map((h) => (
          <Box
            key={h}
            sx={{
              position: "absolute",
              left: `${((h + 12) / 24) * 100}%`,
              transform: h === -12 ? "none" : h === 12 ? "translateX(-100%)" : "translateX(-50%)",
              fontFamily: monoFont,
              fontSize: 11,
              color: h === 0 ? "primary.main" : "text.secondary",
              fontWeight: h === 0 ? 600 : 400,
              whiteSpace: "nowrap",
            }}
          >
            {h === 0
              ? `now ${new Date(now).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })}`
              : `${h > 0 ? "+" : ""}${h}h`}
          </Box>
        ))}
      </Box>
      <Box sx={{ fontSize: 11, color: "text.secondary", textAlign: "right" }}>Next</Box>
    </Box>
  );
}

function Lane({
  entry: e,
  now,
  open,
  onToggle,
}: {
  entry: SchedulerEntry;
  now: number;
  open: boolean;
  onToggle: () => void;
}) {
  const { tokens } = useProto();
  const events = useEvents(e.id);
  const start = now - HALF;
  const pos = (t: number) => ((t - start) / (2 * HALF)) * 100;
  const inWindow = (t: number) => t >= start && t <= now + HALF;

  const past = (events.data?.events ?? []).map((ev) => Date.parse(ev.enqueued_at)).filter(inWindow);
  if (e.prev_enqueue_at && hasTime(e.prev_enqueue_at)) {
    const p = Date.parse(e.prev_enqueue_at);
    if (inWindow(p) && !past.includes(p)) past.push(p);
  }
  const nextAt = Date.parse(e.next_enqueue_at);
  const period = everyMs(e.spec);
  const future: number[] = [];
  if (inWindow(nextAt)) {
    future.push(nextAt);
    if (period) for (let t = nextAt + period; t <= now + HALF && future.length < 60; t += period) future.push(t);
  }
  const beyond = nextAt > now + HALF;

  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Box
        onClick={onToggle}
        sx={{
          display: "grid",
          gridTemplateColumns: grid,
          columnGap: 2,
          alignItems: "center",
          px: 1,
          py: 1.25,
          cursor: "pointer",
          bgcolor: open ? tokens.sunken : undefined,
          "&:hover": { bgcolor: tokens.sunken },
        }}
      >
        <Box sx={{ minWidth: 0, display: "flex", alignItems: "flex-start", gap: 0.5 }}>
          <ExpandMoreIcon
            sx={{
              fontSize: 16,
              mt: 0.25,
              color: "text.secondary",
              transform: open ? "none" : "rotate(-90deg)",
              transition: "transform 120ms",
            }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ fontFamily: monoFont, fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>
              {e.task_type}
            </Box>
            <Box sx={{ fontSize: 11.5, color: "text.secondary", whiteSpace: "nowrap" }}>
              <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>
                {e.spec}
              </Box>{" "}
              → <Box component="span" sx={{ fontFamily: monoFont }}>{queueOf(e)}</Box>
            </Box>
          </Box>
        </Box>

        {/* the lane */}
        <Box sx={{ position: "relative", height: 28 }}>
          <Box sx={{ position: "absolute", left: 0, right: 0, top: "50%", borderTop: 1, borderColor: "divider" }} />
          {[25, 75].map((p) => (
            <Box key={p} sx={{ position: "absolute", left: `${p}%`, top: 6, bottom: 6, borderLeft: `1px dashed ${tokens.border}` }} />
          ))}
          <Box sx={{ position: "absolute", left: "50%", top: 0, bottom: 0, borderLeft: 2, borderColor: "primary.main" }} />
          {past.map((t) => (
            <Tooltip key={`p${t}`} title={`Enqueued ${fmtTime(new Date(t).toISOString())}`} disableInteractive>
              <Box
                sx={{
                  position: "absolute",
                  left: `${pos(t)}%`,
                  top: "50%",
                  width: 9,
                  height: 9,
                  transform: "translate(-50%,-50%)",
                  borderRadius: "50%",
                  bgcolor: "text.primary",
                }}
              />
            </Tooltip>
          ))}
          {future.map((t, i) => (
            <Tooltip key={`f${t}`} title={`${i === 0 ? "Next" : "Then"} ${fmtTime(new Date(t).toISOString())}`} disableInteractive>
              <Box
                sx={{
                  position: "absolute",
                  left: `${pos(t)}%`,
                  top: "50%",
                  width: i === 0 ? 11 : 4,
                  height: i === 0 ? 11 : 4,
                  transform: "translate(-50%,-50%)",
                  borderRadius: "50%",
                  bgcolor: i === 0 ? "background.paper" : tokens.borderStrong,
                  border: i === 0 ? 2 : 0,
                  borderColor: "primary.main",
                  zIndex: i === 0 ? 1 : 0,
                }}
              />
            </Tooltip>
          ))}
          {beyond && (
            <Box
              sx={{
                position: "absolute",
                right: 0,
                top: "50%",
                transform: "translateY(-50%)",
                fontSize: 11,
                fontFamily: monoFont,
                color: "text.secondary",
                bgcolor: "background.default",
                pl: 0.5,
              }}
            >
              →
            </Box>
          )}
        </Box>

        <Box sx={{ textAlign: "right", fontFamily: monoFont, fontSize: 12.5 }}>
          {durationBefore(e.next_enqueue_at)}
        </Box>
      </Box>
      {open && <EntryDetails entry={e} events={events.data?.events} loading={events.isPending} />}
    </Box>
  );
}

function EntryDetails({
  entry: e,
  events,
  loading,
}: {
  entry: SchedulerEntry;
  events?: SchedulerEnqueueEvent[];
  loading: boolean;
}) {
  const { tokens } = useProto();
  const q = queueOf(e);
  const sorted = [...(events ?? [])].sort((a, b) => Date.parse(b.enqueued_at) - Date.parse(a.enqueued_at));
  const label = { fontSize: 11, color: "text.secondary", mb: 0.5 } as const;
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", columnGap: 4, px: 4.5, pt: 1, pb: 2.5 }}>
      <Box>
        <Box sx={label}>Payload</Box>
        <CodeBlock maxHeight={200}>{prettifyPayload(e.task_payload)}</CodeBlock>
        <Box sx={{ ...label, mt: 1.5 }}>Options</Box>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
          {e.options.length === 0 && <Box sx={{ fontSize: 12, color: "text.disabled" }}>none</Box>}
          {e.options.map((o) => (
            <Box
              key={o}
              sx={{
                fontFamily: monoFont,
                fontSize: 11.5,
                px: 0.75,
                py: 0.25,
                border: 1,
                borderColor: "divider",
                borderRadius: "4px",
                bgcolor: "background.paper",
              }}
            >
              {o}
            </Box>
          ))}
        </Box>
        <Box sx={{ ...label, mt: 1.5 }}>Entry ID</Box>
        <Box sx={{ fontFamily: monoFont, fontSize: 12, color: "text.secondary" }}>{e.id}</Box>
      </Box>

      <Box>
        <Box sx={label}>Enqueue history</Box>
        <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, position: "relative" }}>
          <Box
            sx={{ position: "absolute", left: 6, top: 10, bottom: 10, borderLeft: `2px solid ${tokens.border}` }}
          />
          <HistoryItem
            future
            title={
              <>
                Next{" "}
                <Box component="span" sx={{ fontFamily: monoFont }}>
                  {durationBefore(e.next_enqueue_at)}
                </Box>
              </>
            }
            at={e.next_enqueue_at}
          />
          {loading && (
            <Box sx={{ pl: 3 }}>
              <Skeleton width={200} />
            </Box>
          )}
          {!loading && sorted.length === 0 && (
            <Box component="li" sx={{ pl: 3, py: 0.75, fontSize: 12.5, color: "text.secondary" }}>
              {e.prev_enqueue_at && hasTime(e.prev_enqueue_at)
                ? `Last enqueued ${timeAgo(e.prev_enqueue_at)}; no event recorded since this page loaded.`
                : "Not enqueued yet since the scheduler started."}
            </Box>
          )}
          {sorted.map((ev) => (
            <HistoryItem
              key={ev.task_id}
              title={
                <Box
                  component={ProtoLink}
                  to={taskDetailsPath(q, ev.task_id)}
                  sx={{ fontFamily: monoFont, fontSize: 12.5, color: "primary.main", textDecoration: "none" }}
                >
                  {ev.task_id}
                </Box>
              }
              at={ev.enqueued_at}
              ago
            />
          ))}
        </Box>
        <Box sx={{ mt: 1, fontSize: 12 }}>
          <Box component={ProtoLink} to={queueDetailsPath(q, "pending")} sx={{ color: "text.secondary" }}>
            Open {q} →
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

function HistoryItem({
  title,
  at,
  future,
  ago,
}: {
  title: ReactNode;
  at: string;
  future?: boolean;
  ago?: boolean;
}) {
  const { tokens } = useProto();
  return (
    <Box component="li" sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 0.625, position: "relative" }}>
      <Box
        sx={{
          width: 14,
          height: 14,
          flexShrink: 0,
          borderRadius: "50%",
          boxSizing: "border-box",
          bgcolor: future ? "background.default" : "text.primary",
          border: future ? 2 : 3,
          borderColor: future ? "primary.main" : tokens.surface,
          position: "relative",
          zIndex: 1,
        }}
      />
      <Box sx={{ flex: 1, fontSize: 12.5, color: future ? "text.secondary" : "text.primary" }}>{title}</Box>
      <Box sx={{ fontFamily: monoFont, fontSize: 11.5, color: "text.secondary", whiteSpace: "nowrap" }}>
        {ago ? `${timeAgo(at)} · ` : ""}
        {fmtTime(at)}
      </Box>
    </Box>
  );
}

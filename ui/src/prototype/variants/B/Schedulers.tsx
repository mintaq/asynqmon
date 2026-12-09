// PROTOTYPE (#29), throwaway: variant B's Schedulers. Two panes: the
// periodic entries on the left (spec, task type, when next), the selected
// entry on the right: its schedule, options, payload, and its enqueue
// history, each enqueued task a link into the queue page's inspector.
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import { SchedulerEnqueueEvent, SchedulerEntry } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import {
  durationBefore,
  listSchedulerEnqueueEvents,
  listSchedulerEntries,
  monoFont,
  ProtoLink,
  queueDetailsPath,
  taskDetailsPath,
  timeAgo,
  useProto,
} from "../../shared";
import {
  absTime,
  CodeBlock,
  Figures,
  Hint,
  ListItem,
  Pane,
  PaneBody,
  PaneHeader,
  Section,
  useParamSetter,
} from "./ui";

// The task's queue is one of its options: Queue("reports").
function queueOf(e: SchedulerEntry): string {
  for (const o of e.options) {
    const m = /^Queue\("(.*)"\)$/.exec(o);
    if (m) return m[1];
  }
  return "default";
}

const pad = (n: string) => n.padStart(2, "0");
const days = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const units: Record<string, string> = { s: "second", m: "minute", h: "hour" };

// describe turns the common cron shapes into words; anything else stays
// the spec alone.
function describe(spec: string): string | null {
  const every = /^@every\s+(\d+)([smh])$/.exec(spec.trim());
  if (every) {
    const n = Number(every[1]);
    return `every ${n === 1 ? "" : `${n} `}${units[every[2]]}${n === 1 ? "" : "s"}`;
  }
  const named: Record<string, string> = {
    "@hourly": "every hour",
    "@daily": "every day at 00:00",
    "@midnight": "every day at 00:00",
    "@weekly": "Sundays at 00:00",
    "@monthly": "on the 1st at 00:00",
  };
  if (named[spec.trim()]) return named[spec.trim()];
  const f = spec.trim().split(/\s+/);
  if (f.length !== 5) return null;
  const [min, hour, dom, mon, dow] = f;
  if (!/^\d+$/.test(min)) return null;
  if (hour === "*" && dom === "*" && mon === "*" && dow === "*")
    return `every hour at :${pad(min)}`;
  if (!/^\d+$/.test(hour) || mon !== "*") return null;
  const at = `${pad(hour)}:${pad(min)}`;
  if (dom === "*" && dow === "*") return `every day at ${at}`;
  if (dom === "*" && /^[0-6]$/.test(dow)) return `${days[Number(dow)]} at ${at}`;
  if (dom === "*" && dow === "1-5") return `weekdays at ${at}`;
  if (/^\d+$/.test(dom) && dow === "*") return `on day ${dom} of each month at ${at}`;
  return null;
}

export default function Schedulers() {
  const { tokens } = useProto();
  const poll = usePollIntervalMs();
  const { data, isPending, isError } = useQuery({
    queryKey: ["proto-B-schedulers"],
    queryFn: listSchedulerEntries,
    refetchInterval: poll,
  });
  const [params, setParam] = useParamSetter();
  const entries = [...(data?.entries ?? [])].sort(
    (a, b) => Date.parse(a.next_enqueue_at) - Date.parse(b.next_enqueue_at)
  );
  const selected = entries.find((e) => e.id === params.get("entry")) ?? entries[0] ?? null;

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: "flex" }}>
      <Pane sx={{ width: 400, flexShrink: 0 }}>
        <PaneHeader>
          <Box sx={{ fontSize: 13, fontWeight: 600 }}>Scheduler entries</Box>
          <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>
            {data ? entries.length : ""}
          </Box>
          <Box sx={{ flex: 1 }} />
          <Box sx={{ fontSize: 12, color: tokens.textMuted }}>soonest first</Box>
        </PaneHeader>
        <PaneBody>
          {isError ? (
            <Hint>Could not load the scheduler entries. See the server logs.</Hint>
          ) : isPending ? null : entries.length === 0 ? (
            <Hint>
              No periodic tasks. Entries show up here while an asynq scheduler is
              running against this Redis.
            </Hint>
          ) : (
            entries.map((e) => (
              <EntryRow
                key={e.id}
                entry={e}
                selected={e.id === selected?.id}
                onClick={() => setParam({ entry: e.id })}
              />
            ))
          )}
        </PaneBody>
      </Pane>
      <Pane sx={{ flex: 1 }}>
        {selected && <EntryDetail key={selected.id} entry={selected} />}
      </Pane>
    </Box>
  );
}

function EntryRow({
  entry,
  selected,
  onClick,
}: {
  entry: SchedulerEntry;
  selected: boolean;
  onClick: () => void;
}) {
  const { tokens } = useProto();
  const words = describe(entry.spec);
  return (
    <ListItem selected={selected} onClick={onClick}>
      <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
        <Box sx={{ fontFamily: monoFont, fontSize: 13, fontWeight: 600, whiteSpace: "nowrap" }}>
          {entry.spec}
        </Box>
        {words && (
          <Box sx={{ fontSize: 12, color: tokens.textMuted, whiteSpace: "nowrap" }}>{words}</Box>
        )}
        <Box sx={{ flex: 1 }} />
        <Box sx={{ fontSize: 12, color: tokens.text, whiteSpace: "nowrap" }}>
          {durationBefore(entry.next_enqueue_at)}
        </Box>
      </Box>
      <Box sx={{ display: "flex", gap: 1, mt: 0.375, fontFamily: monoFont, fontSize: 12 }}>
        <Box component="span">{entry.task_type}</Box>
        <Box component="span" sx={{ color: tokens.textFaint }}>
          →
        </Box>
        <Box component="span" sx={{ color: tokens.textMuted }}>
          {queueOf(entry)}
        </Box>
      </Box>
    </ListItem>
  );
}

// mergeEvents keeps every event seen since the page loaded, newest first:
// the server returns only an entry's latest events (as v0.7.2 merged them).
function mergeEvents(a: SchedulerEnqueueEvent[], b: SchedulerEnqueueEvent[]) {
  const byId = new Map<string, SchedulerEnqueueEvent>();
  for (const e of [...a, ...b]) if (!byId.has(e.task_id)) byId.set(e.task_id, e);
  return Array.from(byId.values()).sort(
    (x, y) => Date.parse(y.enqueued_at) - Date.parse(x.enqueued_at)
  );
}

function EntryDetail({ entry }: { entry: SchedulerEntry }) {
  const { tokens } = useProto();
  const poll = usePollIntervalMs();
  const queue = queueOf(entry);
  const words = describe(entry.spec);
  const key = ["proto-B-enqueue-events", entry.id];
  const { data: events = [], isPending } = useQuery({
    queryKey: key,
    queryFn: async ({ client }) =>
      mergeEvents(
        client.getQueryData<SchedulerEnqueueEvent[]>(key) ?? [],
        (await listSchedulerEnqueueEvents(entry.id)).events
      ),
    refetchInterval: poll,
    gcTime: Infinity,
  });

  return (
    <>
      <PaneHeader sx={{ minHeight: 56, px: 2.5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "baseline", gap: 1.25 }}>
            <Box component="h1" sx={{ m: 0, fontFamily: monoFont, fontSize: 17, fontWeight: 600 }}>
              {entry.spec}
            </Box>
            {words && <Box sx={{ fontSize: 13, color: tokens.textMuted }}>{words}</Box>}
          </Box>
          <Box sx={{ fontSize: 12, color: tokens.textMuted, fontFamily: monoFont }}>{entry.id}</Box>
        </Box>
      </PaneHeader>
      <PaneBody sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Figures
          items={[
            { label: "Task type", value: entry.task_type },
            {
              label: "Queue",
              value: <ProtoLink to={queueDetailsPath(queue)}>{queue}</ProtoLink>,
            },
            { label: `Next enqueue · ${absTime(entry.next_enqueue_at)}`, value: durationBefore(entry.next_enqueue_at) },
            {
              label: "Previous enqueue",
              value: entry.prev_enqueue_at ? timeAgo(entry.prev_enqueue_at) : "never",
            },
          ]}
        />
        <Section title="Options">
          {entry.options.length === 0 ? (
            <Box sx={{ fontSize: 12.5, color: tokens.textMuted }}>No options.</Box>
          ) : (
            <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
              {entry.options.map((o) => (
                <Box
                  key={o}
                  component="code"
                  sx={{
                    px: 0.75,
                    py: 0.25,
                    fontSize: 12,
                    bgcolor: tokens.sunken,
                    border: `1px solid ${tokens.border}`,
                    borderRadius: "4px",
                  }}
                >
                  {o}
                </Box>
              ))}
            </Box>
          )}
        </Section>
        <Section title="Payload">
          <CodeBlock text={entry.task_payload} maxHeight={220} />
        </Section>
        <Section
          title="Enqueue history"
          aside={events.length ? `${events.length} seen since this page loaded · newest first` : undefined}
        >
          {isPending ? null : events.length === 0 ? (
            <Box
              sx={{
                p: 1.5,
                fontSize: 12.5,
                color: tokens.textMuted,
                border: `1px dashed ${tokens.borderStrong}`,
                borderRadius: "6px",
              }}
            >
              Nothing enqueued yet. The first task goes to{" "}
              <Box component="span" sx={{ fontFamily: monoFont, color: tokens.text }}>
                {queue}
              </Box>{" "}
              {durationBefore(entry.next_enqueue_at)} ({absTime(entry.next_enqueue_at)}).
            </Box>
          ) : (
            <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: "6px", overflow: "hidden" }}>
              {events.map((ev) => (
                <Box
                  key={ev.task_id}
                  component={ProtoLink}
                  to={taskDetailsPath(queue, ev.task_id)}
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "120px 170px 1fr",
                    gap: 1.5,
                    px: 1.5,
                    py: 0.75,
                    fontSize: 12.5,
                    color: tokens.text,
                    textDecoration: "none",
                    borderBottom: `1px solid ${tokens.border}`,
                    "&:last-of-type": { borderBottom: 0 },
                    "&:hover": { bgcolor: tokens.sunken },
                  }}
                >
                  <Box>{timeAgo(ev.enqueued_at)}</Box>
                  <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>
                    {absTime(ev.enqueued_at)}
                  </Box>
                  <Box sx={{ fontFamily: monoFont, fontSize: 12, fontWeight: 600 }}>{ev.task_id}</Box>
                </Box>
              ))}
            </Box>
          )}
        </Section>
      </PaneBody>
    </>
  );
}

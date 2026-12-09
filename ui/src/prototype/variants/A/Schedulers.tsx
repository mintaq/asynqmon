// PROTOTYPE (#29), throwaway: variant A's Schedulers. The entries as a dense
// table; a row expands in place to the entry's definition and its enqueue
// history. The open entry is in ?entry=, so it survives reload and links.
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import { SchedulerEnqueueEvent, SchedulerEntry } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import {
  durationBefore,
  listSchedulerEnqueueEvents,
  listSchedulerEntries,
  monoFont,
  prettifyPayload,
  ProtoLink,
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
  Page,
  PageHeader,
  Panel,
  PanelHeader,
  SectionLabel,
  GridTable,
  KV_H,
  LoadError,
  monoCellSx,
  ROW_H,
  StaleNotice,
} from "./ui";

const grid = "36px minmax(110px, 0.8fr) 120px minmax(140px, 1fr) minmax(180px, 2fr) minmax(130px, 1fr) 110px 110px";

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// describeSpec turns the common cron shapes into words; anything else stays as is.
function describeSpec(spec: string): string | null {
  if (spec.startsWith("@every ")) return `every ${spec.slice(7)}`;
  if (spec.startsWith("@")) return spec.slice(1);
  const f = spec.split(/\s+/);
  if (f.length !== 5) return null;
  const [m, h, dom, mon, dow] = f;
  if (!/^\d+$/.test(m) || !/^\d+$/.test(h) || mon !== "*") return null;
  const at = `${h.padStart(2, "0")}:${m.padStart(2, "0")}`;
  if (dom === "*" && dow === "*") return `daily at ${at}`;
  if (dom === "*" && /^\d$/.test(dow)) return `${days[Number(dow) % 7]}s at ${at}`;
  if (/^\d+$/.test(dom) && dow === "*") return `day ${dom} of each month at ${at}`;
  return null;
}

// The queue an entry enqueues to, from its options ("Queue(\"low\")").
function queueOf(e: SchedulerEntry): string {
  const opt = e.options.find((o) => o.startsWith("Queue("));
  return opt ? opt.slice(7, -2) : "default";
}

function mergeEvents(a: SchedulerEnqueueEvent[], b: SchedulerEnqueueEvent[]) {
  const m = new Map<string, SchedulerEnqueueEvent>();
  for (const e of [...a, ...b]) if (!m.has(e.task_id)) m.set(e.task_id, e);
  return Array.from(m.values()).sort((x, y) => Date.parse(y.enqueued_at) - Date.parse(x.enqueued_at));
}

function History({ entry }: { entry: SchedulerEntry }) {
  const { tokens } = useProto();
  const pollMs = usePollIntervalMs();
  const queryKey = ["proto-A-scheduler-events", entry.id];
  // As v0.7.2: the server returns only the latest events, so every fetch is
  // merged into what this page has already seen.
  const { data: events, isPending } = useQuery({
    queryKey,
    queryFn: async ({ client }) =>
      mergeEvents(
        client.getQueryData<SchedulerEnqueueEvent[]>(queryKey) ?? [],
        (await listSchedulerEnqueueEvents(entry.id)).events
      ),
    refetchInterval: pollMs,
    gcTime: Infinity,
  });
  const queue = queueOf(entry);
  const hgrid = "180px 110px minmax(160px, 1fr)";
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(280px, 400px) minmax(0, 1fr)",
        gap: 2,
        px: 2,
        py: 1.75,
        pl: 6.5,
        bgcolor: tokens.sunken,
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Box>
        <SectionLabel>Definition</SectionLabel>
        <Panel sx={{ mt: 1 }}>
          <Box component="dl" sx={{ m: 0, px: 1.5, py: 0.5, display: "grid", gridTemplateColumns: "96px 1fr", gridAutoRows: `minmax(${KV_H}px, auto)`, alignItems: "center", columnGap: 1.5, fontSize: 12 }}>
            <Box component="dt" sx={{ color: "text.secondary" }}>Entry ID</Box>
            <Box component="dd" sx={{ m: 0, fontFamily: monoFont, wordBreak: "break-all" }}>{entry.id}</Box>
            <Box component="dt" sx={{ color: "text.secondary" }}>Spec</Box>
            <Box component="dd" sx={{ m: 0 }}>
              <M>{entry.spec}</M>
              {describeSpec(entry.spec) && <Box component="span" sx={{ color: "text.secondary", ml: 1 }}>{describeSpec(entry.spec)}</Box>}
              {/* The spec runs in the scheduler's time zone, not the browser's. */}
              <Box component="span" sx={{ fontSize: 11, color: "text.secondary", border: 1, borderColor: "divider", borderRadius: "3px", px: 0.5, ml: 0.75 }}>cron time</Box>
            </Box>
            <Box component="dt" sx={{ color: "text.secondary" }}>Options</Box>
            <Box component="dd" sx={{ m: 0, fontFamily: monoFont }}>{entry.options.length ? entry.options.join(", ") : <Box component="span" sx={{ color: "text.secondary" }}>none</Box>}</Box>
            <Box component="dt" sx={{ color: "text.secondary" }}>Next enqueue</Box>
            <Box component="dd" sx={{ m: 0, fontFamily: monoFont }}>
              {absTime(entry.next_enqueue_at)}<Box component="span" sx={{ fontSize: 11, color: "text.secondary", border: 1, borderColor: "divider", borderRadius: "3px", px: 0.5, ml: 0.75 }}>local</Box>{" "}
              <Box component="span" sx={{ color: "text.secondary" }}>{durationBefore(entry.next_enqueue_at)}</Box>
            </Box>
          </Box>
          <Box component="pre" sx={{ m: 0, px: 1.5, py: 1.25, borderTop: 1, borderColor: "divider", fontFamily: monoFont, fontSize: 12, lineHeight: 1.6, whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: 220, overflow: "auto" }}>
            {prettifyPayload(entry.task_payload)}
          </Box>
        </Panel>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <SectionLabel>Enqueue history{events ? ` · ${events.length}` : ""}</SectionLabel>
        <Panel sx={{ mt: 1 }}>
          <GridTable label="Enqueue history">
          <HeadRow grid={hgrid}>
            <Box sx={cellSx}>Enqueued at (local)</Box>
            <Box sx={cellSx}>When</Box>
            <Box sx={cellSx}>Task ID</Box>
          </HeadRow>
          {isPending ? (
            <Box sx={{ p: 1.5 }}>
              <Skeleton height={28} />
            </Box>
          ) : !events?.length ? (
            <EmptyState title="Not enqueued yet">
              The scheduler has not enqueued this entry since it started. The first task is due {durationBefore(entry.next_enqueue_at)}.
            </EmptyState>
          ) : (
            <Box sx={{ maxHeight: 280, overflow: "auto" }}>
              {events.map((e) => (
                <BodyRow key={e.task_id} grid={hgrid} height={32}>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12 }}>{absTime(e.enqueued_at)}<Box component="span" sx={{ color: "text.secondary", ml: 0.75 }}>local</Box></Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, color: "text.secondary" }}>{timeAgo(e.enqueued_at)}</Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12 }}>
                    <Box component={ProtoLink} to={taskDetailsPath(queue, e.task_id)} sx={{ color: "text.primary", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", "&:hover": { color: "primary.main", textDecoration: "underline" } }}>
                      {e.task_id}
                    </Box>
                  </Box>
                </BodyRow>
              ))}
            </Box>
          )}
          </GridTable>
        </Panel>
      </Box>
    </Box>
  );
}

export default function Schedulers() {
  const pollMs = usePollIntervalMs();
  const [params, setParams] = useSearchParams();
  const openId = params.get("entry");
  const { tokens } = useProto();
  const { data, isPending, error, dataUpdatedAt } = useQuery({
    queryKey: ["proto-A-scheduler-entries"],
    queryFn: listSchedulerEntries,
    refetchInterval: pollMs,
  });
  const entries = [...(data?.entries ?? [])].sort(
    (a, b) => Date.parse(a.next_enqueue_at) - Date.parse(b.next_enqueue_at)
  );
  const toggle = (id: string) => {
    const next = new URLSearchParams(params);
    if (openId === id) next.delete("entry");
    else next.set("entry", id);
    setParams(next, { replace: true });
  };
  const nextDue = entries[0];

  return (
    <Page>
      <PageHeader
        title="Schedulers"
        sub={
          isPending ? (
            <Skeleton width={300} />
          ) : (
            <>
              <M>{num(entries.length)}</M> periodic task{entries.length === 1 ? "" : "s"}
              {nextDue && (
                <>
                  {" "}· next: <M>{nextDue.task_type}</M> {durationBefore(nextDue.next_enqueue_at)}
                </>
              )}
            </>
          )
        }
      />
      <Panel>
        <PanelHeader title="Scheduler entries" />
        {data && <StaleNotice error={error} updatedAt={dataUpdatedAt} />}
        <GridTable label="Scheduler entries">
        <HeadRow grid={grid}>
          <Box sx={cellSx} />
          <Box sx={cellSx}>Entry ID</Box>
          <Box sx={{ ...cellSx, gap: 0.75 }}>
            Spec<Box component="span" sx={{ fontWeight: 400, fontSize: 11 }}>cron time</Box>
          </Box>
          <Box sx={cellSx}>Type</Box>
          <Box sx={cellSx}>Payload</Box>
          <Box sx={cellSx}>Options</Box>
          <Box sx={cellSx}>Next</Box>
          <Box sx={cellSx}>Previous</Box>
        </HeadRow>
        {error && !data ? (
          <LoadError what="scheduler entries" error={error} />
        ) : isPending ? (
          <Box sx={{ p: 1.5 }}>
            <Skeleton height={ROW_H} />
            <Skeleton height={ROW_H} />
          </Box>
        ) : entries.length === 0 ? (
          <EmptyState title="No scheduler entries">
            Periodic tasks registered with an <M>asynq.Scheduler</M> show up here while the scheduler is running.
          </EmptyState>
        ) : (
          entries.map((e) => {
            const isOpen = e.id === openId;
            const words = describeSpec(e.spec);
            return (
              <Box key={e.id}>
                <BodyRow grid={grid} onClick={() => toggle(e.id)} sx={isOpen ? { bgcolor: tokens.sunken } : undefined}>
                  <Box sx={{ ...cellSx, justifyContent: "center", px: 0 }}>
                    <Box
                      component="button"
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? "Hide" : "Show"} enqueue history of ${e.task_type}`}
                      onClick={(ev: React.MouseEvent) => {
                        ev.stopPropagation();
                        toggle(e.id);
                      }}
                      sx={{ all: "unset", cursor: "pointer", display: "grid", placeItems: "center", borderRadius: "4px" }}
                    >
                      <KeyboardArrowRightIcon sx={{ fontSize: 18, color: "text.secondary", transition: "transform 120ms", transform: isOpen ? "rotate(90deg)" : "none" }} />
                    </Box>
                  </Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, fontWeight: 500 }}>
                    <Box component="span" title={e.id} sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.id.split("-")[0]}</Box>
                  </Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12 }}>
                    <Tooltip title={words ? `${words} (cron time: the scheduler's time zone)` : "cron time: the scheduler's time zone"}>
                      <span>{e.spec}</span>
                    </Tooltip>
                  </Box>
                  <Box sx={monoCellSx}>{e.task_type}</Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, color: "text.secondary", whiteSpace: "nowrap" }}>
                    <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>{e.task_payload}</Box>
                  </Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, color: "text.secondary", whiteSpace: "nowrap" }}>
                    <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>{e.options.join(", ") || "—"}</Box>
                  </Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12 }}>
                    <Tooltip title={`${absTime(e.next_enqueue_at)} local`}>
                      <span>{durationBefore(e.next_enqueue_at)}</span>
                    </Tooltip>
                  </Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, color: "text.secondary" }}>
                    {e.prev_enqueue_at ? timeAgo(e.prev_enqueue_at) : <Box component="span" sx={{ color: "text.secondary" }}>never</Box>}
                  </Box>
                </BodyRow>
                {isOpen && <History entry={e} />}
              </Box>
            );
          })
        )}
        </GridTable>
      </Panel>
    </Page>
  );
}

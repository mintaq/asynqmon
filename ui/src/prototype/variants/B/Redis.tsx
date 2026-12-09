// PROTOTYPE (#29), throwaway: variant B's Redis page. Two panes: a rail of
// INFO's own sections (Overview first; the cluster views when clustered),
// and the selected section on the right, filterable. ?section= keeps it.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import InputBase from "@mui/material/InputBase";
import SearchIcon from "@mui/icons-material/Search";
import { RedisInfo, RedisInfoResponse } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import { timeAgoUnix } from "../../../utils";
import {
  durationFromSeconds,
  getRedisInfo,
  monoFont,
  stringifyDuration,
  ProtoLink,
  queueDetailsPath,
  useProto,
} from "../../shared";
import {
  CodeBlock,
  Figures,
  Hint,
  KVGrid,
  Label,
  Pane,
  PaneBody,
  PaneHeader,
  Section,
  useParamSetter,
} from "./ui";

type InfoSection = { name: string; rows: [string, string][] };

// INFO is "# Server\r\nredis_version:7.4\r\n…": split it into its sections.
function parseInfo(raw: string): InfoSection[] {
  const out: InfoSection[] = [];
  let cur: InfoSection | null = null;
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("# ")) {
      cur = { name: line.slice(2).trim(), rows: [] };
      out.push(cur);
    } else if (cur && line.includes(":")) {
      const i = line.indexOf(":");
      cur.rows.push([line.slice(0, i), line.slice(i + 1)]);
    }
  }
  return out.filter((s) => s.rows.length > 0);
}

const OVERVIEW = "Overview";
const RAW = "Raw output";
const NODES = "Cluster nodes";
const LOCATIONS = "Queue locations";

export default function Redis() {
  const { tokens } = useProto();
  const poll = usePollIntervalMs();
  const { data, isPending, isError } = useQuery({
    queryKey: ["proto-B-redis"],
    queryFn: getRedisInfo,
    refetchInterval: poll,
  });
  const [params, setParam] = useParamSetter();
  // An unsupported connection type gets index.html (a string), not JSON.
  const info = typeof data === "object" ? (data as RedisInfoResponse) : undefined;
  const sections = useMemo(() => parseInfo(info?.raw_info ?? ""), [info?.raw_info]);
  const rail = [
    OVERVIEW,
    ...(info?.cluster ? [LOCATIONS, NODES] : []),
    ...sections.map((s) => s.name),
    RAW,
  ];
  const section = rail.includes(params.get("section") ?? "") ? params.get("section")! : OVERVIEW;

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: "flex" }}>
      <Pane sx={{ width: 232, flexShrink: 0 }}>
        <Box sx={{ px: 1.5, pt: 1.25, pb: 1.5, borderBottom: `1px solid ${tokens.border}` }}>
          <Box sx={{ fontSize: 15, fontWeight: 600 }}>
            {info?.cluster ? "Redis cluster" : "Redis"}
          </Box>
          <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted, mt: 0.25 }}>
            {info ? (info.cluster ? `${info.queue_locations?.length ?? 0} queues located` : info.address) : ""}
          </Box>
        </Box>
        <PaneBody sx={{ py: 0.75 }}>
          {info &&
            rail.map((name) => {
              const on = name === section;
              const count = sections.find((s) => s.name === name)?.rows.length;
              return (
                <Box
                  key={name}
                  component="button"
                  onClick={() => setParam({ section: name === OVERVIEW ? null : name })}
                  sx={{
                    all: "unset",
                    boxSizing: "border-box",
                    cursor: "pointer",
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    height: 30,
                    pl: 1.5,
                    pr: 1.5,
                    fontSize: 13,
                    color: on ? tokens.text : tokens.textMuted,
                    fontWeight: on ? 600 : 400,
                    borderLeft: `2px solid ${on ? tokens.accent : "transparent"}`,
                    bgcolor: on ? tokens.sunken : "transparent",
                    "&:hover": { bgcolor: tokens.sunken, color: tokens.text },
                  }}
                >
                  <Box sx={{ flex: 1 }}>{name}</Box>
                  {count !== undefined && (
                    <Box component="span" sx={{ fontFamily: monoFont, fontSize: 11.5, color: tokens.textFaint }}>
                      {count}
                    </Box>
                  )}
                </Box>
              );
            })}
        </PaneBody>
      </Pane>
      <Pane sx={{ flex: 1 }}>
        {isError ? (
          <Hint>Could not load Redis info. See the server logs.</Hint>
        ) : isPending ? null : !info ? (
          <Hint>
            This connection type has no Redis info endpoint (only a single client or
            a cluster client has one).
          </Hint>
        ) : section === OVERVIEW ? (
          <Overview info={info} />
        ) : section === RAW ? (
          <RawView title={info.cluster ? "CLUSTER INFO" : "INFO"} text={info.raw_info} />
        ) : section === NODES ? (
          <RawView title="CLUSTER NODES" text={info.raw_cluster_nodes} />
        ) : section === LOCATIONS ? (
          <Locations info={info} />
        ) : (
          <SectionView key={section} section={sections.find((s) => s.name === section)!} />
        )}
      </Pane>
    </Box>
  );
}

function Header({ title, sub }: { title: string; sub?: string }) {
  const { tokens } = useProto();
  return (
    <PaneHeader sx={{ minHeight: 48, px: 2.5 }}>
      <Box component="h1" sx={{ m: 0, fontSize: 15, fontWeight: 600 }}>
        {title}
      </Box>
      {sub && <Box sx={{ fontSize: 12, color: tokens.textMuted }}>{sub}</Box>}
    </PaneHeader>
  );
}

function Overview({ info }: { info: RedisInfoResponse }) {
  const { tokens } = useProto();
  const r = info.info as RedisInfo & Record<string, string>;
  const hits = Number(r.keyspace_hits ?? 0);
  const misses = Number(r.keyspace_misses ?? 0);
  const keyspace = Object.keys(r)
    .filter((k) => /^db\d+$/.test(k))
    .sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
  return (
    <>
      <Header title="Overview" sub={`Redis ${r.redis_version ?? ""} · ${r.redis_mode ?? "standalone"} · ${info.address}`} />
      <PaneBody sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Section title="Server">
          <Figures
            items={[
              { label: "Version", value: r.redis_version },
              { label: "Uptime", value: `${r.uptime_in_days} days` },
              { label: "Ops / sec", value: r.instantaneous_ops_per_sec ?? "–" },
              {
                label: "Keyspace hit rate",
                value: hits + misses ? `${((hits / (hits + misses)) * 100).toFixed(1)}%` : "–",
              },
            ]}
          />
        </Section>
        <Section title="Memory">
          <Figures
            items={[
              { label: "Used", value: r.used_memory_human },
              { label: "Peak", value: r.used_memory_peak_human },
              { label: "Fragmentation ratio", value: r.mem_fragmentation_ratio },
              { label: "Max memory", value: r.maxmemory_human === "0B" ? "no limit" : r.maxmemory_human },
            ]}
          />
        </Section>
        <Section title="Connections">
          <Figures
            items={[
              { label: "Connected clients", value: r.connected_clients },
              { label: "Blocked clients", value: r.blocked_clients ?? "–" },
              { label: "Connected replicas", value: r.connected_slaves },
              { label: "Rejected connections", value: r.rejected_connections ?? "–" },
            ]}
          />
        </Section>
        <Section title="Persistence">
          <Figures
            items={[
              { label: "Last save to disk", value: timeAgoUnix(parseInt(r.rdb_last_save_time)) },
              { label: "Changes since last save", value: r.rdb_changes_since_last_save },
              { label: "AOF", value: r.aof_enabled === "1" ? "on" : "off" },
              { label: "Last bgsave", value: r.rdb_last_bgsave_status ?? "–" },
            ]}
          />
        </Section>
        {keyspace.length > 0 && (
          <Section title="Keyspace" aside="keys per database">
            <Keyspace dbs={keyspace.map((k) => [k, r[k]])} />
          </Section>
        )}
        <Box sx={{ fontSize: 12, color: tokens.textMuted }}>
          Every INFO field is in the sections on the left.
        </Box>
      </PaneBody>
    </>
  );
}

// Keyspace: "keys=161,expires=7,avg_ttl=4443205008" per database, as a
// table with the key count drawn against the largest database.
function Keyspace({ dbs }: { dbs: [string, string][] }) {
  const { tokens } = useProto();
  const rows = dbs.map(([db, v]) => {
    const f = Object.fromEntries(v.split(",").map((kv) => kv.split("=")));
    return { db, keys: Number(f.keys ?? 0), expires: Number(f.expires ?? 0), ttl: Number(f.avg_ttl ?? 0) };
  });
  const max = Math.max(1, ...rows.map((r) => r.keys));
  const cols = "80px 90px 1fr 90px 120px";
  return (
    <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: "6px", overflow: "hidden" }}>
      <Box sx={{ display: "grid", gridTemplateColumns: cols, gap: 1.5, px: 1.5, py: 0.5, bgcolor: tokens.sunken, borderBottom: `1px solid ${tokens.border}` }}>
        <Label>DB</Label>
        <Label sx={{ textAlign: "right" }}>Keys</Label>
        <span />
        <Label sx={{ textAlign: "right" }}>Expiring</Label>
        <Label sx={{ textAlign: "right" }}>Avg TTL</Label>
      </Box>
      {rows.map((r) => (
        <Box
          key={r.db}
          sx={{
            display: "grid",
            gridTemplateColumns: cols,
            gap: 1.5,
            alignItems: "center",
            px: 1.5,
            py: 0.5,
            fontFamily: monoFont,
            fontSize: 12.5,
            borderBottom: `1px solid ${tokens.border}`,
            "&:last-of-type": { borderBottom: 0 },
          }}
        >
          <Box sx={{ color: tokens.textMuted }}>{r.db}</Box>
          <Box sx={{ textAlign: "right" }}>{r.keys.toLocaleString()}</Box>
          <Box sx={{ height: 6, bgcolor: tokens.sunken, borderRadius: "3px", overflow: "hidden" }}>
            <Box sx={{ width: `${(r.keys / max) * 100}%`, height: "100%", bgcolor: tokens.accent }} />
          </Box>
          <Box sx={{ textAlign: "right", color: tokens.textMuted }}>{r.expires.toLocaleString()}</Box>
          <Box sx={{ textAlign: "right", color: tokens.textMuted }}>
            {r.ttl ? stringifyDuration(durationFromSeconds(Math.round(r.ttl / 1000))) : "–"}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

function SectionView({ section }: { section: InfoSection }) {
  const { tokens } = useProto();
  const [filter, setFilter] = useState("");
  const rows = section.rows.filter(
    ([k, v]) => !filter || k.includes(filter.toLowerCase()) || v.toLowerCase().includes(filter.toLowerCase())
  );
  return (
    <>
      <PaneHeader sx={{ minHeight: 48, px: 2.5, gap: 1.5 }}>
        <Box component="h1" sx={{ m: 0, fontSize: 15, fontWeight: 600 }}>
          {section.name}
        </Box>
        <Box sx={{ fontFamily: monoFont, fontSize: 12, color: tokens.textMuted }}>
          {rows.length === section.rows.length ? section.rows.length : `${rows.length} of ${section.rows.length}`} fields
        </Box>
        <Box sx={{ flex: 1 }} />
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 0.75,
            width: 240,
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
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter fields…"
            sx={{ flex: 1, fontSize: 12, fontFamily: monoFont }}
          />
        </Box>
      </PaneHeader>
      <PaneBody sx={{ p: 2.5 }}>
        {rows.length === 0 ? (
          <Hint sx={{ p: 0 }}>No field matches.</Hint>
        ) : (
          <Box sx={{ maxWidth: 900 }}>
            <KVGrid keyWidth={300} monoKeys rows={rows.map(([k, v]) => ({ k, v, mono: true }))} />
          </Box>
        )}
      </PaneBody>
    </>
  );
}

function RawView({ title, text }: { title: string; text: string }) {
  return (
    <>
      <Header title={title} sub="command output" />
      <PaneBody sx={{ p: 2.5 }}>
        <CodeBlock text={text} />
      </PaneBody>
    </>
  );
}

function Locations({ info }: { info: RedisInfoResponse }) {
  const { tokens } = useProto();
  const locs = info.queue_locations ?? [];
  return (
    <>
      <Header title="Queue locations" sub="which node holds each queue's keyslot" />
      <PaneBody sx={{ p: 2.5 }}>
        <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: "6px", maxWidth: 900 }}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "200px 100px 1fr",
              px: 1.5,
              py: 0.5,
              bgcolor: tokens.sunken,
              borderBottom: `1px solid ${tokens.border}`,
            }}
          >
            <Label>Queue</Label>
            <Label>Keyslot</Label>
            <Label>Nodes</Label>
          </Box>
          {locs.map((l) => (
            <Box
              key={l.queue}
              sx={{
                display: "grid",
                gridTemplateColumns: "200px 100px 1fr",
                px: 1.5,
                py: 0.75,
                fontFamily: monoFont,
                fontSize: 12.5,
                borderBottom: `1px solid ${tokens.border}`,
                "&:last-of-type": { borderBottom: 0 },
              }}
            >
              <ProtoLink to={queueDetailsPath(l.queue)}>{l.queue}</ProtoLink>
              <Box>{l.keyslot}</Box>
              <Box>{l.nodes.join(", ")}</Box>
            </Box>
          ))}
        </Box>
      </PaneBody>
    </>
  );
}

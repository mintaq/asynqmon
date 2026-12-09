// PROTOTYPE (#29), throwaway: variant C's Redis page. One sentence says what
// it is; memory is a bar (used against peak); the rest are quiet labelled
// lists in two columns, then where each queue lives (cluster only) and the
// raw INFO on demand.
import { ReactNode, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import { RedisInfoResponse } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import {
  durationFromSeconds,
  getRedisInfo,
  monoFont,
  ProtoLink,
  queueDetailsPath,
  stringifyDuration,
  timeAgo,
  useProto,
} from "../../shared";
import { CodeBlock, Column, Dot, fmtBytes, fmtNum, Num, PageTitle, SectionLabel } from "./ui";

export default function Redis() {
  const poll = usePollIntervalMs();
  const { data, isPending, isError } = useQuery({
    queryKey: ["proto-redis-info"],
    queryFn: getRedisInfo,
    refetchInterval: poll,
  });
  // Without a *redis.Client the route doesn't exist and the SPA fallback
  // answers with index.html (a string), as described in CLAUDE.md.
  const ok = data && typeof data === "object" && "info" in data;

  if (isPending) {
    return (
      <Column>
        <PageTitle title="Redis">
          <Skeleton width={420} />
        </PageTitle>
        <Skeleton variant="rectangular" height={14} sx={{ mt: 4 }} />
      </Column>
    );
  }
  if (isError || !ok) {
    return (
      <Column>
        <PageTitle title="Redis">
          {isError ? "Could not load the Redis info." : "Redis info isn't available for this kind of connection."}
        </PageTitle>
      </Column>
    );
  }
  return <RedisBody data={data as RedisInfoResponse} />;
}

function RedisBody({ data }: { data: RedisInfoResponse }) {
  const i = data.info;
  const { tokens } = useProto();
  const [raw, setRaw] = useState(false);
  const used = Number(i.used_memory) || 0;
  const peak = Number(i.used_memory_peak) || used;
  const max = Number(i.maxmemory) || 0;
  const hits = Number(i.keyspace_hits) || 0;
  const misses = Number(i.keyspace_misses) || 0;
  const hitRatio = hits + misses > 0 ? hits / (hits + misses) : 0;
  const lastSave = Number(i.rdb_last_save_time) || 0;
  const uptime = stringifyDuration(durationFromSeconds(Number(i.uptime_in_seconds) || 0));

  return (
    <Column>
      <PageTitle title="Redis">
        <Num>{i.redis_version}</Num> at{" "}
        <Box component="span" sx={{ fontFamily: monoFont, color: "text.primary" }}>
          {data.address}
        </Box>
        <Dot />
        {data.cluster ? "cluster" : i.redis_mode}
        <Dot />
        {i.role}
        <Dot />
        up <Num>{uptime}</Num>
      </PageTitle>

      <SectionLabel>Used memory</SectionLabel>
      <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, mb: 1 }}>
        <Box sx={{ fontFamily: monoFont, fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em" }}>
          {i.used_memory_human}
        </Box>
        <Box sx={{ fontSize: 13, color: "text.secondary" }}>
          used of a <Num>{i.used_memory_peak_human}</Num> peak
          <Dot />
          {max > 0 ? (
            <>
              limit <Num>{i.maxmemory_human}</Num> ({i.maxmemory_policy})
            </>
          ) : (
            <>
              no maxmemory limit, <Num>{i.total_system_memory_human}</Num> on the host
            </>
          )}
        </Box>
      </Box>
      <Box sx={{ position: "relative", height: 12, borderRadius: "3px", bgcolor: tokens.sunken, border: 1, borderColor: "divider" }}>
        <Box
          sx={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: `${Math.min(100, (used / (max || peak || 1)) * 100)}%`,
            bgcolor: "primary.main",
            borderRadius: "2px",
          }}
        />
        {max > 0 && (
          <Box
            sx={{
              position: "absolute",
              left: `${(peak / max) * 100}%`,
              top: -3,
              bottom: -3,
              borderLeft: 2,
              borderColor: "text.secondary",
            }}
          />
        )}
      </Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", mt: 0.5, fontFamily: monoFont, fontSize: 11, color: "text.secondary" }}>
        <span>0</span>
        <span>{max > 0 ? `${i.maxmemory_human} limit` : `${i.used_memory_peak_human} peak`}</span>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 5 }}>
        <Facts
          title="Memory"
          rows={[
            ["Used (RSS)", i.used_memory_rss_human],
            ["Dataset", fmtBytes(Number(i.used_memory_dataset) || 0)],
            ["Fragmentation ratio", i.mem_fragmentation_ratio],
            ["Eviction policy", i.maxmemory_policy],
          ]}
        />
        <Facts
          title="Clients"
          rows={[
            ["Connected clients", fmtNum(Number(i.connected_clients) || 0)],
            ["Blocked clients", fmtNum(Number(i.blocked_clients) || 0)],
            ["Connected replicas", fmtNum(Number(i.connected_slaves) || 0)],
            ["Rejected connections", fmtNum(Number(i.rejected_connections) || 0)],
          ]}
        />
        <Facts
          title="Persistence"
          rows={[
            ["Last save to disk", lastSave ? timeAgo(new Date(lastSave * 1000).toISOString()) : "never"],
            ["Changes since last save", fmtNum(Number(i.rdb_changes_since_last_save) || 0)],
            ["Last save status", i.rdb_last_bgsave_status],
            ["AOF", i.aof_enabled === "1" ? "on" : "off"],
          ]}
        />
        <Facts
          title="Throughput"
          rows={[
            ["Ops per second", fmtNum(Number(i.instantaneous_ops_per_sec) || 0)],
            ["Commands processed", fmtNum(Number(i.total_commands_processed) || 0)],
            [
              "Keyspace hit ratio",
              <Box key="hr" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
                <Box sx={{ width: 80, height: 6, borderRadius: "3px", bgcolor: tokens.sunken, overflow: "hidden" }}>
                  <Box sx={{ width: `${hitRatio * 100}%`, height: "100%", bgcolor: "primary.main" }} />
                </Box>
                {(hitRatio * 100).toFixed(1)}%
              </Box>,
            ],
            ["Expired / evicted keys", `${fmtNum(Number(i.expired_keys) || 0)} / ${fmtNum(Number(i.evicted_keys) || 0)}`],
          ]}
        />
      </Box>

      {data.cluster && data.queue_locations && (
        <>
          <SectionLabel>Queue locations</SectionLabel>
          {data.queue_locations.map((l) => (
            <Box
              key={l.queue}
              sx={{ display: "grid", gridTemplateColumns: "200px 100px 1fr", py: 1, borderBottom: 1, borderColor: "divider", fontSize: 12.5 }}
            >
              <Box component={ProtoLink} to={queueDetailsPath(l.queue)} sx={{ fontFamily: monoFont, color: "text.primary" }}>
                {l.queue}
              </Box>
              <Box sx={{ fontFamily: monoFont, color: "text.secondary" }}>slot {l.keyslot}</Box>
              <Box sx={{ fontFamily: monoFont }}>{l.nodes.join(", ")}</Box>
            </Box>
          ))}
          <SectionLabel>Cluster nodes</SectionLabel>
          <CodeBlock maxHeight={240}>{data.raw_cluster_nodes}</CodeBlock>
        </>
      )}

      <SectionLabel
        right={
          <Button color="inherit" sx={{ color: "text.secondary", fontSize: 12 }} onClick={() => setRaw(!raw)}>
            {raw ? "Hide" : "Show"}
          </Button>
        }
      >
        Raw INFO
      </SectionLabel>
      {raw ? (
        <CodeBlock maxHeight={520}>{data.raw_info}</CodeBlock>
      ) : (
        <Box sx={{ fontSize: 12.5, color: "text.secondary" }}>
          The full output of <code>INFO</code>, {data.raw_info.split("\n").length} lines.
        </Box>
      )}
    </Column>
  );
}

function Facts({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return (
    <Box>
      <SectionLabel>{title}</SectionLabel>
      {rows.map(([k, v]) => (
        <Box
          key={k}
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            py: 0.75,
            borderBottom: 1,
            borderColor: "divider",
            fontSize: 13,
          }}
        >
          <Box sx={{ color: "text.secondary" }}>{k}</Box>
          <Box sx={{ fontFamily: monoFont, fontSize: 12.5 }}>{v}</Box>
        </Box>
      ))}
    </Box>
  );
}

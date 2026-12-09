// PROTOTYPE (#29), throwaway: variant A's Redis page. The figures an
// operator checks, in four key-value panels, then the whole INFO output as a
// filterable key-value table (sections as a jump bar). A cluster adds its
// nodes and the queue → node map.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import InputBase from "@mui/material/InputBase";
import Skeleton from "@mui/material/Skeleton";
import SearchIcon from "@mui/icons-material/Search";
import { RedisInfo } from "../../../api";
import { usePollIntervalMs } from "../../../hooks";
import { timeAgoUnix } from "../../../utils";
import { getRedisInfo, monoFont, useProto } from "../../shared";
import {
  BodyRow,
  cellSx,
  EmptyState,
  HeadRow,
  M,
  Page,
  PageHeader,
  Panel,
  PanelHeader,
  Count,
  GAP,
  GridTable,
  KV_H,
  LoadError,
  SECTION_GAP,
  StaleNotice,
} from "./ui";

function Facts({ title, rows }: { title: string; rows: [string, string | undefined][] }) {
  return (
    <Panel>
      <PanelHeader title={title} />
      <Box component="dl" sx={{ m: 0, px: 1.5, py: 0.5, display: "grid", gridTemplateColumns: "1fr auto", gridAutoRows: `${KV_H}px`, alignItems: "center", columnGap: 2, fontSize: 12 }}>
        {rows.map(([k, v]) => (
          <Box key={k} sx={{ display: "contents" }}>
            <Box component="dt" sx={{ color: "text.secondary" }}>{k}</Box>
            <Box component="dd" sx={{ m: 0, fontFamily: monoFont, textAlign: "right" }}>
              {v ?? <Box component="span" sx={{ color: "text.secondary" }}>—</Box>}
            </Box>
          </Box>
        ))}
      </Box>
    </Panel>
  );
}

function parseInfo(raw: string): { section: string; key: string; value: string }[] {
  const out: { section: string; key: string; value: string }[] = [];
  let section = "";
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("#")) section = line.slice(1).trim();
    else if (line.includes(":")) {
      const i = line.indexOf(":");
      out.push({ section, key: line.slice(0, i), value: line.slice(i + 1) });
    }
  }
  return out;
}

function RawInfo({ raw }: { raw: string }) {
  const { tokens } = useProto();
  const rows = useMemo(() => parseInfo(raw), [raw]);
  const sections = Array.from(new Set(rows.map((r) => r.section)));
  const [filter, setFilter] = useState("");
  const [section, setSection] = useState<string | null>(null);
  const f = filter.trim().toLowerCase();
  const shown = rows.filter(
    (r) => (!section || r.section === section) && (!f || r.key.includes(f) || r.value.toLowerCase().includes(f))
  );
  const grid = "120px minmax(220px, 1fr) minmax(0, 2fr)";
  return (
    <Panel>
      <PanelHeader title={<>INFO <Count>{shown.length}/{rows.length}</Count></>}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, height: 28, width: 240, px: 1, border: `1px solid ${tokens.border}`, borderRadius: "5px", "&:focus-within": { borderColor: tokens.accent }, "& input:focus-visible": { outline: "none" } }}>
          <SearchIcon sx={{ fontSize: 15, color: "text.secondary" }} />
          <InputBase value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter keys and values" inputProps={{ "aria-label": "Filter INFO keys and values" }} sx={{ flex: 1, fontSize: 12, fontFamily: monoFont, "& input": { p: 0 } }} />
        </Box>
      </PanelHeader>
      <Box role="group" aria-label="INFO section" sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", px: 1.5, py: 1, borderBottom: 1, borderColor: "divider" }}>
        {[null, ...sections].map((s) => {
          const active = s === section;
          return (
            <Box
              key={s ?? "all"}
              component="button"
              aria-pressed={active}
              onClick={() => setSection(s)}
              sx={{
                all: "unset",
                cursor: "pointer",
                px: 1,
                py: 0.25,
                fontSize: 12,
                borderRadius: "4px",
                border: `1px solid ${active ? tokens.borderStrong : "transparent"}`,
                bgcolor: active ? tokens.sunken : "transparent",
                color: active ? "text.primary" : "text.secondary",
                fontWeight: active ? 600 : 400,
                "&:hover": { color: "text.primary" },
                "&:focus-visible": { outline: `2px solid ${tokens.accent}` },
              }}
            >
              {s ?? "All"}
            </Box>
          );
        })}
      </Box>
      <GridTable label="Redis INFO">
      <HeadRow grid={grid}>
        <Box sx={cellSx}>Section</Box>
        <Box sx={cellSx}>Key</Box>
        <Box sx={cellSx}>Value</Box>
      </HeadRow>
      <Box sx={{ maxHeight: 520, overflow: "auto" }}>
        {shown.length === 0 ? (
          <EmptyState title="No match">Nothing in INFO matches <M>{filter}</M>.</EmptyState>
        ) : (
          shown.map((r) => (
            <BodyRow key={r.section + r.key} grid={grid} height={KV_H}>
              <Box sx={{ ...cellSx, fontSize: 12, color: "text.secondary" }}>{r.section}</Box>
              <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, color: "text.secondary" }}>{r.key}</Box>
              <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, wordBreak: "break-all", py: 0.5 }}>{r.value}</Box>
            </BodyRow>
          ))
        )}
      </Box>
      </GridTable>
    </Panel>
  );
}

function Summary({ info }: { info: RedisInfo }) {
  const lastSave = parseInt(info.rdb_last_save_time);
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 2, mb: SECTION_GAP }}>
      <Facts
        title="Server"
        rows={[
          ["Version", info.redis_version],
          ["Mode", info.redis_mode],
          ["Role", info.role],
          ["Uptime", `${info.uptime_in_days} days`],
        ]}
      />
      <Facts
        title="Memory"
        rows={[
          ["Used", info.used_memory_human],
          ["Peak", info.used_memory_peak_human],
          ["Max", info.maxmemory_human === "0B" ? "no limit" : info.maxmemory_human],
          ["Fragmentation", info.mem_fragmentation_ratio],
        ]}
      />
      <Facts
        title="Connections"
        rows={[
          ["Clients", info.connected_clients],
          ["Blocked clients", info.blocked_clients],
          ["Replicas", info.connected_slaves],
          ["Rejected", info.rejected_connections],
        ]}
      />
      <Facts
        title="Persistence"
        rows={[
          ["Last save", lastSave ? timeAgoUnix(lastSave) : undefined],
          ["Changes since", info.rdb_changes_since_last_save],
          ["Last save status", info.rdb_last_bgsave_status],
          ["AOF", info.aof_enabled === "1" ? "on" : "off"],
        ]}
      />
    </Box>
  );
}

export default function Redis() {
  const pollMs = usePollIntervalMs();
  const { data, isPending, error, dataUpdatedAt } = useQuery({
    queryKey: ["proto-A-redis"],
    queryFn: getRedisInfo,
    refetchInterval: pollMs,
  });
  // The route exists only for a *redis.Client or *redis.ClusterClient; for
  // other connection types the SPA fallback answers with index.html.
  const supported = data && typeof data === "object" && "address" in data;

  return (
    <Page>
      <PageHeader
        title={data?.cluster ? "Redis cluster" : "Redis"}
        sub={
          isPending ? (
            <Skeleton width={320} />
          ) : supported ? (
            <>
              <M>{data.address}</M> · Redis <M>{data.info?.redis_version}</M> · up <M>{data.info?.uptime_in_days}</M> days
            </>
          ) : null
        }
      />
      {data && error && (
        <Panel sx={{ mb: GAP }}>
          <StaleNotice error={error} updatedAt={dataUpdatedAt} />
        </Panel>
      )}
      {error && !data ? (
        <Panel>
          <LoadError what="Redis info" error={error} />
        </Panel>
      ) : isPending ? (
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: GAP }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} variant="rounded" height={150} />
          ))}
        </Box>
      ) : !supported ? (
        <Panel>
          <EmptyState title="Redis info not available">
            This connection type does not expose INFO to asynqmon (only a single client or a cluster client does).
          </EmptyState>
        </Panel>
      ) : (
        <>
          {data.info && !data.cluster && <Summary info={data.info} />}
          {data.cluster && data.queue_locations && (
            <Panel sx={{ mb: SECTION_GAP }}>
              <PanelHeader title="Queue locations" />
              <HeadRow grid="minmax(160px, 1fr) 120px minmax(0, 3fr)">
                <Box sx={cellSx}>Queue</Box>
                <Box sx={cellSx}>Key slot</Box>
                <Box sx={cellSx}>Nodes</Box>
              </HeadRow>
              {data.queue_locations.map((l) => (
                <BodyRow key={l.queue} grid="minmax(160px, 1fr) 120px minmax(0, 3fr)" height={32}>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12 }}>{l.queue}</Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12 }}>{l.keyslot}</Box>
                  <Box sx={{ ...cellSx, fontFamily: monoFont, fontSize: 12, color: "text.secondary" }}>{l.nodes.join(", ")}</Box>
                </BodyRow>
              ))}
            </Panel>
          )}
          {data.cluster && data.raw_cluster_nodes && (
            <Panel sx={{ mb: SECTION_GAP }}>
              <PanelHeader title="CLUSTER NODES" />
              <Box component="pre" sx={{ m: 0, p: 1.5, fontFamily: monoFont, fontSize: 12, lineHeight: 1.6, overflow: "auto" }}>
                {data.raw_cluster_nodes}
              </Box>
            </Panel>
          )}
          {data.raw_info && <RawInfo raw={data.raw_info} />}
        </>
      )}
    </Page>
  );
}

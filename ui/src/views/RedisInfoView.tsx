import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import InputBase from "@mui/material/InputBase";
import Skeleton from "@mui/material/Skeleton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { Theme } from "@mui/material/styles";
import SearchIcon from "@mui/icons-material/Search";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { getRedisInfo, RedisInfo, RedisInfoResponse } from "../api";
import { usePollIntervalMs } from "../hooks";
import { queryKeys } from "../queryKeys";
import { timeAgoUnix, toErrorString } from "../utils";
import { Page, PageHeader, Panel } from "../components/shared/Panel";
import Mono from "../components/shared/Mono";
import StaleDataNotice from "../components/shared/StaleDataNotice";
import QueueLocationTable from "../components/QueueLocationTable";
import { iconSize } from "../theme";

// The Redis page: the figures an operator checks, in four key/value panels,
// then the whole INFO output as a filterable key/value table. A cluster
// shows instead where each queue lives, the CLUSTER NODES output and the
// CLUSTER INFO table.
export default function RedisInfoView() {
  const pollIntervalMs = usePollIntervalMs();
  const { data, error, isPending, dataUpdatedAt } = useQuery({
    queryKey: queryKeys.redis(),
    queryFn: getRedisInfo,
    refetchInterval: pollIntervalMs,
  });
  // handler.go registers /api/redis_info only for *redis.Client and
  // *redis.ClusterClient. With any other connection type the request falls
  // through to the SPA fallback, which answers 200 with index.html: data is
  // then a string, and the page says the connection has no INFO.
  const info = isRedisInfoResponse(data) ? data : null;

  return (
    <Page>
      <PageHeader
        title={info?.cluster ? "Redis cluster" : "Redis"}
        subtitle={
          isPending ? (
            <Skeleton width={320} />
          ) : (
            info &&
            !info.cluster && (
              <>
                <Mono>{info.address}</Mono> · Redis{" "}
                <Mono>{info.info.redis_version}</Mono> · up{" "}
                <Mono>{info.info.uptime_in_days}</Mono> days
              </>
            )
          )
        }
      />
      {data !== undefined && error && (
        <Panel sx={(theme) => ({ mb: theme.shell.gap })}>
          <StaleDataNotice error={error} updatedAt={dataUpdatedAt} />
        </Panel>
      )}
      {error && data === undefined ? (
        <Panel>
          <LoadError message={toErrorString(error)} />
        </Panel>
      ) : isPending ? (
        <Box sx={fourColumnsSx}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} variant="rounded" height={150} />
          ))}
        </Box>
      ) : !info ? (
        <Panel>
          <Box sx={{ px: 2.5, py: 4, textAlign: "center" }}>
            <Box sx={{ fontWeight: 600 }}>Redis info not available</Box>
            <Box sx={{ color: "text.secondary", mt: 0.5 }}>
              This connection type does not give asynqmon the INFO command
              (only a single Redis client or a cluster client does).
            </Box>
          </Box>
        </Panel>
      ) : (
        <RedisDetails info={info} />
      )}
    </Page>
  );
}

function isRedisInfoResponse(data: unknown): data is RedisInfoResponse {
  return typeof data === "object" && data !== null && "address" in data;
}

const fourColumnsSx = (theme: Theme) => ({
  display: "grid",
  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
  gap: theme.shell.gap,
});

const sectionGapSx = (theme: Theme) => ({ mb: theme.shell.sectionGap });

function RedisDetails({ info }: { info: RedisInfoResponse }) {
  return (
    <>
      {!info.cluster && info.info && <Summary info={info.info} />}
      {info.cluster && info.queue_locations && info.queue_locations.length > 0 && (
        <Panel title="Queue locations" sx={sectionGapSx}>
          <QueueLocationTable queueLocations={info.queue_locations} />
        </Panel>
      )}
      {info.cluster && info.raw_cluster_nodes && (
        <Panel title="CLUSTER NODES" sx={sectionGapSx}>
          <Box
            component="pre"
            sx={{ m: 0, p: 1.5, typography: "mono", lineHeight: 1.6, overflow: "auto" }}
          >
            {info.raw_cluster_nodes}
          </Box>
        </Panel>
      )}
      {info.raw_info && (
        <InfoTable
          title={info.cluster ? "CLUSTER INFO" : "INFO"}
          raw={info.raw_info}
        />
      )}
    </>
  );
}

// The four panels of a single server's figures.
function Summary({ info }: { info: RedisInfo }) {
  const lastSave = parseInt(info.rdb_last_save_time);
  return (
    <Box sx={[fourColumnsSx, sectionGapSx]}>
      <Facts
        title="Server"
        rows={[
          ["Version", info.redis_version],
          ["Mode", info.redis_mode],
          ["Role", info.role],
          ["Uptime", info.uptime_in_days && `${info.uptime_in_days} days`],
        ]}
      />
      <Facts
        title="Memory"
        rows={[
          ["Used", info.used_memory_human],
          ["Peak", info.used_memory_peak_human],
          [
            "Max",
            info.maxmemory_human === "0B" ? "no limit" : info.maxmemory_human,
          ],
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

// A panel of key/value rows. A value INFO doesn't have shows as a dash.
function Facts({
  title,
  rows,
}: {
  title: string;
  rows: [label: string, value: string | undefined][];
}) {
  return (
    <Panel title={title}>
      <Box
        component="dl"
        sx={(theme) => ({
          m: 0,
          px: 1.5,
          py: 0.5,
          display: "grid",
          gridTemplateColumns: "1fr auto",
          gridAutoRows: `${theme.shell.density.kvRow}px`,
          alignItems: "center",
          columnGap: 2,
          typography: "caption",
        })}
      >
        {rows.map(([label, value]) => (
          <Box key={label} sx={{ display: "contents" }}>
            <Box component="dt" sx={{ color: "text.secondary" }}>
              {label}
            </Box>
            <Box component="dd" sx={{ m: 0, typography: "mono", textAlign: "right" }}>
              {value || (
                <Box component="span" sx={{ color: "text.secondary" }}>
                  —
                </Box>
              )}
            </Box>
          </Box>
        ))}
      </Box>
    </Panel>
  );
}

interface InfoEntry {
  section: string; // "" when the output has no "# Section" lines
  key: string;
  value: string;
}

// parseInfo reads the "key:value" lines of INFO (or CLUSTER INFO) output,
// each under the last "# Section" line before it.
export function parseInfo(raw: string): InfoEntry[] {
  const entries: InfoEntry[] = [];
  let section = "";
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("#")) {
      section = line.slice(1).trim();
      continue;
    }
    const i = line.indexOf(":");
    if (i > 0) {
      entries.push({ section, key: line.slice(0, i), value: line.slice(i + 1) });
    }
  }
  return entries;
}

const kvCellSx = (theme: Theme) => ({
  height: theme.shell.density.kvRow,
  py: 0.5,
  px: 1.5,
  typography: "mono",
  verticalAlign: "top",
}) as const;

// The whole INFO output: a filter on keys and values, a button per section,
// and a table that scrolls inside the panel.
function InfoTable({ title, raw }: { title: string; raw: string }) {
  const entries = useMemo(() => parseInfo(raw), [raw]);
  const sections = useMemo(
    () => Array.from(new Set(entries.map((e) => e.section))).filter(Boolean),
    [entries]
  );
  const [filter, setFilter] = useState("");
  const [section, setSection] = useState<string | null>(null);
  const needle = filter.trim().toLowerCase();
  const shown = entries.filter(
    (e) =>
      (section === null || e.section === section) &&
      (needle === "" ||
        e.key.toLowerCase().includes(needle) ||
        e.value.toLowerCase().includes(needle))
  );
  const hasSections = sections.length > 0;
  const columns = hasSections ? 3 : 2;

  return (
    <Panel
      title={title}
      count={`${shown.length}/${entries.length}`}
      actions={<FilterInput value={filter} onChange={setFilter} />}
    >
      {hasSections && (
        <Box
          role="group"
          aria-label="INFO section"
          sx={{
            display: "flex",
            flexWrap: "wrap",
            gap: 0.5,
            px: 1.5,
            py: 1,
            borderBottom: 1,
            borderColor: "divider",
          }}
        >
          {[null, ...sections].map((s) => (
            <SectionButton
              key={s ?? ""}
              pressed={s === section}
              onClick={() => setSection(s)}
            >
              {s ?? "All"}
            </SectionButton>
          ))}
        </Box>
      )}
      <Box sx={{ maxHeight: 520, overflow: "auto" }}>
        <Table stickyHeader size="small" aria-label={title}>
          <TableHead>
            <TableRow>
              {hasSections && (
                <TableCell sx={{ width: 120, px: 1.5 }}>Section</TableCell>
              )}
              <TableCell sx={{ width: "34%", px: 1.5 }}>Key</TableCell>
              <TableCell sx={{ px: 1.5 }}>Value</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns}
                  sx={{ py: 3, textAlign: "center", color: "text.secondary" }}
                >
                  Nothing in {title} matches <Mono>{filter}</Mono>.
                </TableCell>
              </TableRow>
            ) : (
              shown.map((e) => (
                <TableRow key={e.section + "\n" + e.key}>
                  {hasSections && (
                    <TableCell
                      sx={[kvCellSx, { typography: "caption", color: "text.secondary" }]}
                    >
                      {e.section}
                    </TableCell>
                  )}
                  <TableCell sx={[kvCellSx, { color: "text.secondary" }]}>
                    {e.key}
                  </TableCell>
                  <TableCell sx={[kvCellSx, { wordBreak: "break-all" }]}>
                    {e.value}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Box>
    </Panel>
  );
}

function FilterInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 0.75,
        height: 28,
        width: 240,
        px: 1,
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        "&:focus-within": { borderColor: "accent" },
        // The box draws the focus, not the input inside it.
        "& input:focus-visible": { outline: "none" },
      }}
    >
      <SearchIcon sx={{ fontSize: iconSize("sm"), color: "text.secondary" }} />
      <InputBase
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Filter keys and values"
        inputProps={{ "aria-label": "Filter INFO keys and values" }}
        sx={{ flex: 1, typography: "mono", "& input": { p: 0 } }}
      />
    </Box>
  );
}

function SectionButton({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <ButtonBase
      aria-pressed={pressed}
      onClick={onClick}
      sx={(theme) => ({
        px: 1,
        py: 0.25,
        typography: "caption",
        borderRadius: `${theme.shell.radius.chip}px`,
        border: 1,
        borderColor: pressed ? "borderStrong" : "transparent",
        bgcolor: pressed ? "background.sunken" : "transparent",
        color: pressed ? "text.primary" : "text.secondary",
        fontWeight: pressed ? 600 : 400,
        "&:hover": { color: "text.primary" },
      })}
    >
      {children}
    </ButtonBase>
  );
}

function LoadError({ message }: { message: string }) {
  return (
    <Box
      role="alert"
      sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, py: 2 }}
    >
      <ErrorOutlineIcon sx={{ fontSize: iconSize("lg"), color: "error.main" }} />
      <span>
        Could not load Redis info:{" "}
        <Box component="span" sx={{ color: "text.secondary" }}>
          {message}
        </Box>
      </span>
    </Box>
  );
}

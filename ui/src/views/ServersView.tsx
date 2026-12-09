import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import ServersTable from "../components/ServersTable";
import ServersGrid, { GridSelection } from "../components/ServersGrid";
import { buildServerGrid } from "../components/serverGrid";
import SegmentedControl from "../components/SegmentedControl";
import { Page, PageHeader, Panel } from "../components/shared/Panel";
import Message from "../components/shared/Message";
import Mono from "../components/shared/Mono";
import StaleDataNotice from "../components/shared/StaleDataNotice";
import { listServers, ServerInfo } from "../api";
import { queryKeys } from "../queryKeys";
import { usePollIntervalMs } from "../hooks";
import { toErrorString } from "../utils";
import { formatCount } from "../components/queueFormat";

type View = "grid" | "table";

const viewOptions = [
  ["Grid", "grid"],
  ["Table", "table"],
] as const;

// "3 queues", "1 host".
const counted = (n: number, noun: string) => (
  <>
    <Mono>{formatCount(n)}</Mono> {noun}
    {n === 1 ? "" : "s"}
  </>
);

export default function ServersView() {
  const pollIntervalMs = usePollIntervalMs();
  const { data, error, dataUpdatedAt } = useQuery({
    queryKey: queryKeys.servers(),
    queryFn: listServers,
    refetchInterval: pollIntervalMs,
  });
  const servers = data?.servers;
  const grid = useMemo(() => servers && buildServerGrid(servers), [servers]);

  // The view is in ?view= (the grid when absent), the grid's selection in
  // ?host= and ?queue=, so reload and back/forward restore them.
  const [searchParams, setSearchParams] = useSearchParams();
  const view: View = searchParams.get("view") === "table" ? "table" : "grid";
  const selection: GridSelection = {
    host: searchParams.get("host"),
    queue: searchParams.get("queue"),
  };
  const setView = (v: View) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (v === "table") next.set("view", "table");
      else next.delete("view");
      return next;
    });
  const select = (s: GridSelection) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      const same =
        next.get("host") === s.host && next.get("queue") === s.queue;
      next.delete("host");
      next.delete("queue");
      if (!same) {
        if (s.host !== null) next.set("host", s.host);
        if (s.queue !== null) next.set("queue", s.queue);
      }
      return next;
    });

  let subtitle;
  if (servers && grid) {
    const busy = servers.reduce((n, s) => n + s.active_workers.length, 0);
    const capacity = servers.reduce((n, s) => n + s.concurrency, 0);
    subtitle = (
      <>
        {counted(grid.hosts.length, "host")} ·{" "}
        {counted(servers.length, "server")} ·{" "}
        {counted(grid.rows.length, "queue")} · <Mono>{formatCount(busy)}</Mono>{" "}
        of <Mono>{formatCount(capacity)}</Mono> workers busy
      </>
    );
  } else if (!error) {
    subtitle = <Skeleton width={360} />;
  }

  const loadError = !data && error ? toErrorString(error) : undefined;
  let gridBody;
  if (loadError) {
    gridBody = <Message error>Could not load servers: {loadError}</Message>;
  } else if (!servers || !grid) {
    gridBody = <Skeleton variant="rectangular" height={160} sx={{ m: 1.5 }} />;
  } else if (servers.length === 0) {
    gridBody = (
      <Message title="No servers running">
        A worker server shows up here while it is connected to this Redis (it
        sends a heartbeat every few seconds).
      </Message>
    );
  } else {
    gridBody = <ServersGrid grid={grid} selection={selection} onSelect={select} />;
  }

  return (
    <Page>
      <PageHeader
        title="Servers"
        subtitle={subtitle}
        actions={
          <SegmentedControl
            aria-label="View"
            options={viewOptions}
            value={view}
            onChange={setView}
          />
        }
      />
      <Panel title="Worker servers">
        {data && <StaleDataNotice error={error} updatedAt={dataUpdatedAt} />}
        {view === "table" ? (
          <ServersTable servers={servers} loadError={loadError} />
        ) : (
          gridBody
        )}
      </Panel>
      {view === "grid" && servers && servers.length > 0 && (selection.host !== null || selection.queue !== null) && (
        <SelectedServers servers={servers} selection={selection} onClose={() => select(selection)} />
      )}
    </Page>
  );
}

// The Servers behind the selected cell, queue total or Host total.
function selectedServers(
  servers: ServerInfo[],
  { host, queue }: GridSelection
): ServerInfo[] {
  return servers.filter(
    (s) =>
      (host === null || s.host === host) &&
      (queue === null ||
        Object.prototype.hasOwnProperty.call(s.queue_priorities, queue))
  );
}

// SelectedServers shows the selection's Servers below the grid, in the
// table's rows. A selection no Server matches any more (a pod gone in a
// rolling deploy) stays, and says so, until closed.
function SelectedServers({
  servers,
  selection,
  onClose,
}: {
  servers: ServerInfo[];
  selection: GridSelection;
  onClose: () => void;
}) {
  const { host, queue } = selection;
  const matching = selectedServers(servers, selection);
  let title;
  let none;
  if (host !== null && queue !== null) {
    title = <>Servers on <Mono>{host}</Mono> serving <Mono>{queue}</Mono></>;
    none = <>No server on <Mono>{host}</Mono> serves <Mono>{queue}</Mono> right now.</>;
  } else if (queue !== null) {
    title = <>Servers serving <Mono>{queue}</Mono></>;
    none = <>No server serves <Mono>{queue}</Mono> right now.</>;
  } else {
    title = <>Servers on <Mono>{host}</Mono></>;
    none = <>No server runs on <Mono>{host}</Mono> right now.</>;
  }
  return (
    <Panel
      title={title}
      count={matching.length > 0 ? formatCount(matching.length) : undefined}
      actions={
        <Button size="small" onClick={onClose}>
          Close
        </Button>
      }
      sx={(theme) => ({ mt: theme.shell.sectionGap })}
    >
      {matching.length > 0 ? (
        <ServersTable servers={matching} />
      ) : (
        <Message title="No matching servers">{none}</Message>
      )}
    </Panel>
  );
}

import { useQuery } from "@tanstack/react-query";
import Skeleton from "@mui/material/Skeleton";
import ServersTable from "../components/ServersTable";
import { Page, PageHeader, Panel } from "../components/shared/Panel";
import Mono from "../components/shared/Mono";
import StaleDataNotice from "../components/shared/StaleDataNotice";
import { listServers } from "../api";
import { queryKeys } from "../queryKeys";
import { usePollIntervalMs } from "../hooks";
import { toErrorString } from "../utils";
import { formatCount } from "../components/queueFormat";

export default function ServersView() {
  const pollIntervalMs = usePollIntervalMs();
  const { data, error, dataUpdatedAt } = useQuery({
    queryKey: queryKeys.servers(),
    queryFn: listServers,
    refetchInterval: pollIntervalMs,
  });
  const servers = data?.servers;

  let subtitle;
  if (servers) {
    const busy = servers.reduce((n, s) => n + s.active_workers.length, 0);
    const capacity = servers.reduce((n, s) => n + s.concurrency, 0);
    subtitle = (
      <>
        <Mono>{formatCount(servers.length)}</Mono> worker server
        {servers.length === 1 ? "" : "s"} ·{" "}
        <Mono>{formatCount(busy)}</Mono> of{" "}
        <Mono>{formatCount(capacity)}</Mono> workers busy
      </>
    );
  } else if (!error) {
    subtitle = <Skeleton width={260} />;
  }

  return (
    <Page>
      <PageHeader title="Servers" subtitle={subtitle} />
      <Panel title="Worker servers">
        {data && <StaleDataNotice error={error} updatedAt={dataUpdatedAt} />}
        <ServersTable
          servers={servers}
          loadError={!data && error ? toErrorString(error) : undefined}
        />
      </Panel>
    </Page>
  );
}

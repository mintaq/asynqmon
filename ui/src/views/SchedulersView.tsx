import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import Skeleton from "@mui/material/Skeleton";
import SchedulerEntriesTable, {
  sortByNextEnqueue,
} from "../components/SchedulerEntriesTable";
import { Page, PageHeader, Panel } from "../components/shared/Panel";
import Mono from "../components/shared/Mono";
import StaleDataNotice from "../components/shared/StaleDataNotice";
import { listSchedulerEntries } from "../api";
import { queryKeys } from "../queryKeys";
import { usePollIntervalMs } from "../hooks";
import { durationBefore, toErrorString } from "../utils";
import { formatCount } from "../components/queueFormat";

export default function SchedulersView() {
  const pollIntervalMs = usePollIntervalMs();
  const { data, error, dataUpdatedAt } = useQuery({
    queryKey: queryKeys.schedulers(),
    queryFn: listSchedulerEntries,
    refetchInterval: pollIntervalMs,
  });
  const entries = data?.entries;

  // The open entry is in ?entry=, so reload and back/forward restore it.
  const [searchParams, setSearchParams] = useSearchParams();
  const openEntryId = searchParams.get("entry");
  const toggleEntry = (entryId: string) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (next.get("entry") === entryId) {
        next.delete("entry");
      } else {
        next.set("entry", entryId);
      }
      return next;
    });

  let subtitle;
  if (entries) {
    const next = sortByNextEnqueue(entries)[0];
    subtitle = (
      <>
        <Mono>{formatCount(entries.length)}</Mono> periodic task
        {entries.length === 1 ? "" : "s"}
        {next && (
          <>
            {" · next: "}
            <Mono>{next.task_type}</Mono> {durationBefore(next.next_enqueue_at)}
          </>
        )}
      </>
    );
  } else if (!error) {
    subtitle = <Skeleton width={300} />;
  }

  return (
    <Page>
      <PageHeader title="Schedulers" subtitle={subtitle} />
      <Panel title="Scheduler entries">
        {data && <StaleDataNotice error={error} updatedAt={dataUpdatedAt} />}
        <SchedulerEntriesTable
          entries={entries}
          loadError={!data && error ? toErrorString(error) : undefined}
          openEntryId={openEntryId}
          onToggle={toggleEntry}
        />
      </Panel>
    </Page>
  );
}

// The aggregating tab: its tasks are listed one aggregation group at a time,
// picked in the toolbar's group select.
import { ReactNode, useState } from "react";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import { GroupInfo } from "../api";
import { useGroups } from "../hooks/queueQueries";
import { toErrorString } from "../utils";
import GroupSelect from "./GroupSelect";
import Mono from "./shared/Mono";
import { Panel } from "./shared/Panel";
import { StateDot } from "./shared/StateChip";
import TaskIdSearch from "./TaskIdSearch";
import TasksTable from "./TasksTable";
import { taskColumns } from "./taskColumns";

interface Props {
  queue: string;
}

// The toolbar and a message panel, for when there is no table to show.
function NoTable({ toolbar, children }: { toolbar: ReactNode; children: ReactNode }) {
  return (
    <>
      <Box
        sx={(theme) => ({
          display: "flex",
          alignItems: "center",
          gap: 1,
          mb: theme.shell.gap,
          minHeight: 30,
        })}
      >
        {toolbar}
      </Box>
      <Panel sx={{ py: 6, px: 2, textAlign: "center" }}>{children}</Panel>
    </>
  );
}

export default function AggregatingTasksTableContainer({ queue }: Props) {
  const [selectedGroup, setSelectedGroup] = useState<GroupInfo | null>(null);
  const { data, error, isPending } = useGroups(queue);
  const groups = data?.groups ?? [];
  const search = <TaskIdSearch qname={queue} />;

  if (error && !data) {
    return (
      <NoTable toolbar={search}>
        <Box role="alert" sx={{ color: "error.main" }}>
          Could not load the groups: {toErrorString(error)}
        </Box>
      </NoTable>
    );
  }
  if (isPending) {
    return (
      <NoTable toolbar={search}>
        <Skeleton />
      </NoTable>
    );
  }
  if (groups.length === 0) {
    return (
      <NoTable toolbar={search}>
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1, fontWeight: 500 }}>
          <StateDot state="aggregating" size={8} />
          No aggregating tasks
        </Box>
        <Box sx={{ mt: 0.5, typography: "caption", color: "text.secondary" }}>
          Queue <Mono>{queue}</Mono> has no aggregation groups right now.
        </Box>
      </NoTable>
    );
  }

  // The selection keeps the group it was made with; its size comes from the
  // latest poll. A group missing from the poll has no tasks left (the list
  // only has groups with tasks), so its size is 0, not its last known one.
  const currentGroup =
    selectedGroup &&
    (groups.find((g) => g.group === selectedGroup.group) ?? {
      ...selectedGroup,
      size: 0,
    });
  const toolbar = (
    <>
      {search}
      <GroupSelect
        selected={selectedGroup}
        onSelect={setSelectedGroup}
        groups={groups}
      />
    </>
  );

  if (currentGroup === null) {
    return (
      <NoTable toolbar={toolbar}>
        <Box sx={{ fontWeight: 500 }}>Select a group</Box>
        <Box sx={{ mt: 0.5, typography: "caption", color: "text.secondary" }}>
          Aggregating tasks are listed by group:{" "}
          {groups.length.toLocaleString()}{" "}
          {groups.length === 1 ? "group" : "groups"} in <Mono>{queue}</Mono>.
        </Box>
      </NoTable>
    );
  }

  // Keyed by group: a new group starts on its first page with nothing
  // selected, so no batch action reaches it with the old group's IDs.
  return (
    <TasksTable
      key={currentGroup.group}
      queue={queue}
      taskState="aggregating"
      group={currentGroup.group}
      totalTaskCount={currentGroup.size}
      columns={taskColumns.aggregating}
      toolbarStart={toolbar}
    />
  );
}

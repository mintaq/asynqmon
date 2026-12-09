// The aggregating tab: its tasks are listed one aggregation group at a time,
// picked in the toolbar's group select.
import { ReactNode, useState } from "react";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import { GroupInfo } from "../api";
import { useGroups } from "../hooks/queueQueries";
import { toErrorString } from "../utils";
import GroupSelect from "./GroupSelect";
import Message from "./shared/Message";
import Mono from "./shared/Mono";
import { Panel } from "./shared/Panel";
import { StateDot } from "./shared/StateChip";
import TaskIdSearch from "./TaskIdSearch";
import TasksTable from "./TasksTable";
import { taskColumns } from "./taskColumns";
import { formatCount } from "./queueFormat";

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
      <Panel>{children}</Panel>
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
        <Message error>Could not load the groups: {toErrorString(error)}</Message>
      </NoTable>
    );
  }
  if (isPending) {
    return (
      <NoTable toolbar={search}>
        <Box sx={{ px: 2, py: 5 }}>
          <Skeleton />
        </Box>
      </NoTable>
    );
  }
  if (groups.length === 0) {
    return (
      <NoTable toolbar={search}>
        <Message
          title="No aggregating tasks"
          mark={<StateDot state="aggregating" size={8} />}
        >
          Queue <Mono>{queue}</Mono> has no aggregation groups right now.
        </Message>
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
        <Message title="Select a group">
          Aggregating tasks are listed by group: {formatCount(groups.length)}{" "}
          {groups.length === 1 ? "group" : "groups"} in <Mono>{queue}</Mono>.
        </Message>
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

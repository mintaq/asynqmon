import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import { useState } from "react";
import { GroupInfo } from "../api";
import { useGroups } from "../hooks/queueQueries";
import { toErrorString } from "../utils";
import AggregatingTasksTable from "./AggregatingTasksTable";
import GroupSelect from "./GroupSelect";
import { flushAlertSx } from "./tableStyles";

interface Props {
  queue: string;
}

export default function AggregatingTasksTableContainer(props: Props) {
  const [selectedGroup, setSelectedGroup] = useState<GroupInfo | null>(null);
  const { data, error } = useGroups(props.queue);
  const groups = data?.groups ?? [];
  const groupsError = error ? toErrorString(error) : "";

  if (groupsError.length > 0) {
    return (
      <Alert severity="error" sx={flushAlertSx}>
        <AlertTitle>Error</AlertTitle>
        {groupsError}
      </Alert>
    );
  }
  if (groups.length === 0) {
    return (
      <Alert severity="info" sx={flushAlertSx}>
        <AlertTitle>Info</AlertTitle>
        No aggregating tasks at this time.
      </Alert>
    );
  }

  // The selection keeps the group it was made with; its size comes from the
  // latest poll while the group still exists.
  const currentGroup =
    groups.find((g) => g.group === selectedGroup?.group) ?? selectedGroup;

  return (
    <div>
      <Box sx={{ py: 1, px: 2 }}>
        <GroupSelect
          selected={selectedGroup}
          onSelect={setSelectedGroup}
          groups={groups}
          error={groupsError}
        />
      </Box>
      {currentGroup !== null ? (
        // Keyed by group: a new group starts on its first page with nothing
        // selected, so no batch action reaches it with the old group's IDs.
        <AggregatingTasksTable
          key={currentGroup.group}
          queue={props.queue}
          totalTaskCount={currentGroup.size}
          selectedGroup={currentGroup.group}
        />
      ) : (
        <Alert severity="info" sx={flushAlertSx}>
          <AlertTitle>Info</AlertTitle>
          <div>Please select group</div>
        </Alert>
      )}
    </div>
  );
}

import React, { useState } from "react";
import { connect, ConnectedProps } from "react-redux";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Chip, { chipClasses } from "@mui/material/Chip";
import InputBase, { inputBaseClasses } from "@mui/material/InputBase";
import { SxProps, Theme } from "@mui/material/styles";
import SearchIcon from "@mui/icons-material/Search";
import ActiveTasksTable from "./ActiveTasksTable";
import PendingTasksTable from "./PendingTasksTable";
import ScheduledTasksTable from "./ScheduledTasksTable";
import RetryTasksTable from "./RetryTasksTable";
import ArchivedTasksTable from "./ArchivedTasksTable";
import CompletedTasksTable from "./CompletedTasksTable";
import AggregatingTasksTableContainer from "./AggregatingTasksTableContainer";
import { countBadgeSx } from "./TasksTable";
import { useHistory } from "react-router-dom";
import { queueDetailsPath, taskDetailsPath } from "../paths";
import { QueueInfo } from "../reducers/queuesReducer";
import { AppState } from "../store";
import { isDarkTheme } from "../theme";

interface TabPanelProps {
  children?: React.ReactNode;
  selected: string; // currently selected value
  value: string; // tab panel will be shown if selected value equals to the value
}

function TabPanel(props: TabPanelProps) {
  const { children, value, selected, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== selected}
      id={`scrollable-auto-tabpanel-${selected}`}
      aria-labelledby={`scrollable-auto-tab-${selected}`}
      style={{ flex: 1, overflowY: "scroll" }}
      {...other}
    >
      {value === selected && children}
    </div>
  );
}

function mapStatetoProps(state: AppState, ownProps: Props) {
  // TODO: Add loading state for each queue.
  const queueInfo = state.queues.data.find(
    (q: QueueInfo) => q.name === ownProps.queue
  );
  const currentStats = queueInfo
    ? queueInfo.currentStats
    : {
        queue: ownProps.queue,
        paused: false,
        size: 0,
        groups: 0,
        active: 0,
        pending: 0,
        aggregating: 0,
        scheduled: 0,
        retry: 0,
        archived: 0,
        completed: 0,
        processed: 0,
        failed: 0,
        timestamp: "n/a",
      };
  return { currentStats };
}

const connector = connect(mapStatetoProps);

type ReduxProps = ConnectedProps<typeof connector>;

interface Props {
  queue: string;
  selected: string;
}

// MUI v4's outlined Chip had a translucent border (a full-strength one in
// the primary colour) and 12px of label padding; the new one uses grey[400]
// or grey[700], primary at 70% and 11px.
const chipSx: SxProps<Theme> = (theme) => ({
  ml: 1,
  [`&.${chipClasses.outlined}`]: {
    borderColor: isDarkTheme(theme)
      ? "rgba(255, 255, 255, 0.23)"
      : "rgba(0, 0, 0, 0.23)",
  },
  [`&.${chipClasses.colorPrimary}`]: {
    borderColor: theme.palette.primary.main,
  },
  [`& .${chipClasses.label}`]: {
    px: "12px",
  },
});

const searchSx: SxProps<Theme> = (theme) => ({
  position: "relative",
  maxWidth: 400,
  borderRadius: "18px",
  bgcolor: isDarkTheme(theme) ? "grey.A400" : "grey.100",
  "&:hover, &:focus": {
    bgcolor: isDarkTheme(theme) ? "grey.A400" : "grey.200",
  },
});

const searchInputSx: SxProps<Theme> = {
  color: "inherit",
  width: "100%",
  [`& .${inputBaseClasses.input}`]: {
    py: 1,
    pr: 1,
    // vertical padding + font size from the search icon
    pl: (theme) => `calc(1em + ${theme.spacing(4)})`,
    width: "100%",
    fontSize: "0.85rem",
    // MUI v4's input height; the new MUI's is 1.4375em.
    height: "1.1876em",
  },
};

function TasksTableContainer(props: Props & ReduxProps) {
  const { currentStats } = props;
  const history = useHistory();
  const chips = [
    { key: "active", label: "Active", count: currentStats.active },
    { key: "pending", label: "Pending", count: currentStats.pending },
    {
      key: "aggregating",
      label: "Aggregating",
      count: currentStats.aggregating,
    },
    { key: "scheduled", label: "Scheduled", count: currentStats.scheduled },
    { key: "retry", label: "Retry", count: currentStats.retry },
    { key: "archived", label: "Archived", count: currentStats.archived },
    { key: "completed", label: "Completed", count: currentStats.completed },
  ];

  const [searchQuery, setSearchQuery] = useState<string>("");

  return (
    <Paper
      variant="outlined"
      sx={{ width: "100%", height: "100%", bgcolor: "background.paper" }}
    >
      <Box sx={{ display: "flex", alignItems: "center", pt: 1 }}>
        <Typography color="textPrimary" sx={{ py: 1, px: 2 }}>
          Tasks
        </Typography>
        <div>
          {chips.map((c) => (
            <Chip
              key={c.key}
              sx={chipSx}
              label={
                <div>
                  {c.label}{" "}
                  <Box component="span" sx={[countBadgeSx, { ml: "2px" }]}>
                    {c.count}
                  </Box>
                </div>
              }
              variant="outlined"
              color={props.selected === c.key ? "primary" : "default"}
              onClick={() => history.push(queueDetailsPath(props.queue, c.key))}
            />
          ))}
        </div>
        <Box sx={{ px: 1, mr: 1, flex: 1 }}>
          <Box sx={searchSx}>
            <Box
              sx={{
                px: 2,
                height: "100%",
                position: "absolute",
                pointerEvents: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <SearchIcon />
            </Box>
            <InputBase
              placeholder="Search by ID"
              sx={searchInputSx}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
              }}
              inputProps={{
                "aria-label": "search",
                onKeyDown: (e) => {
                  if (e.key === "Enter") {
                    history.push(
                      taskDetailsPath(props.queue, searchQuery.trim())
                    );
                  }
                },
              }}
            />
          </Box>
        </Box>
      </Box>
      <TabPanel value="active" selected={props.selected}>
        <ActiveTasksTable
          queue={props.queue}
          totalTaskCount={currentStats.active}
        />
      </TabPanel>
      <TabPanel value="pending" selected={props.selected}>
        <PendingTasksTable
          queue={props.queue}
          totalTaskCount={currentStats.pending}
        />
      </TabPanel>
      <TabPanel value="aggregating" selected={props.selected}>
        <AggregatingTasksTableContainer queue={props.queue} />
      </TabPanel>
      <TabPanel value="scheduled" selected={props.selected}>
        <ScheduledTasksTable
          queue={props.queue}
          totalTaskCount={currentStats.scheduled}
        />
      </TabPanel>
      <TabPanel value="retry" selected={props.selected}>
        <RetryTasksTable
          queue={props.queue}
          totalTaskCount={currentStats.retry}
        />
      </TabPanel>
      <TabPanel value="archived" selected={props.selected}>
        <ArchivedTasksTable
          queue={props.queue}
          totalTaskCount={currentStats.archived}
        />
      </TabPanel>
      <TabPanel value="completed" selected={props.selected}>
        <CompletedTasksTable
          queue={props.queue}
          totalTaskCount={currentStats.completed}
        />
      </TabPanel>
    </Paper>
  );
}

export default connector(TasksTableContainer);

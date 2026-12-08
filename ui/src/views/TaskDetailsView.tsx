import { useMemo, useEffect } from "react";
import { connect, ConnectedProps } from "react-redux";
import { useNavigate, useParams } from "react-router";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import QueueBreadCrumb from "../components/QueueBreadcrumb";
import { AppState } from "../store";
import { getTaskInfoAsync } from "../actions/tasksActions";
import { TaskDetailsRouteParams } from "../paths";
import { usePolling } from "../hooks";
import { useSettings } from "../settings";
import { listQueuesAsync } from "../actions/queuesActions";
import SyntaxHighlighter from "../components/SyntaxHighlighter";
import { flushAlertSx } from "../components/tableStyles";
import {
  durationFromSeconds,
  stringifyDuration,
  timeAgo,
  prettifyPayload,
} from "../utils";

function mapStateToProps(state: AppState) {
  return {
    loading: state.tasks.taskInfo.loading,
    error: state.tasks.taskInfo.error,
    taskInfo: state.tasks.taskInfo.data,
    queues: state.queues.data.map((q) => q.name), // FIXME: This data may not be available
  };
}

const connector = connect(mapStateToProps, {
  getTaskInfoAsync,
  listQueuesAsync,
});

const infoRowSx = { display: "flex", alignItems: "center", pt: 1 } as const;
const infoKeyCellSx = { width: "140px" } as const;
const infoValueCellSx = { width: "auto" } as const;

type Props = ConnectedProps<typeof connector>;

function TaskDetailsView(props: Props) {
  // Rendered only by the TASK_DETAILS route, so both params are present.
  const { qname, taskId } = useParams() as TaskDetailsRouteParams;
  const { getTaskInfoAsync, listQueuesAsync, taskInfo } = props;
  const { pollInterval } = useSettings();
  const navigate = useNavigate();

  const fetchTaskInfo = useMemo(() => {
    return () => {
      getTaskInfoAsync(qname, taskId);
    };
  }, [qname, taskId, getTaskInfoAsync]);

  usePolling(fetchTaskInfo, pollInterval);

  // Fetch queues data to populate props.queues
  useEffect(() => {
    listQueuesAsync();
  }, [listQueuesAsync]);

  return (
    <Container maxWidth="lg" sx={{ pt: 2 }}>
      <Grid container spacing={0}>
        <Grid size={12} sx={{ mb: 2 }}>
          <QueueBreadCrumb
            queues={props.queues}
            queueName={qname}
            taskId={taskId}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          {props.error ? (
            <Alert severity="error" sx={flushAlertSx}>
              <AlertTitle>Error</AlertTitle>
              {props.error}
            </Alert>
          ) : (
            <Paper sx={{ p: 2, mt: 2 }} variant="outlined">
              <Typography variant="h6">Task Info</Typography>
              <div>
                <Box sx={infoRowSx}>
                  <Typography variant="subtitle2" sx={infoKeyCellSx}>
                    ID:{" "}
                  </Typography>
                  <Typography sx={infoValueCellSx}>{taskInfo?.id}</Typography>
                </Box>
                <Box sx={infoRowSx}>
                  <Typography variant="subtitle2" sx={infoKeyCellSx}>
                    Type:{" "}
                  </Typography>
                  <Typography sx={infoValueCellSx}>{taskInfo?.type}</Typography>
                </Box>
                <Box sx={infoRowSx}>
                  <Typography variant="subtitle2" sx={infoKeyCellSx}>
                    State:{" "}
                  </Typography>
                  <Typography sx={infoValueCellSx}>
                    {taskInfo?.state}
                  </Typography>
                </Box>
                <Box sx={infoRowSx}>
                  <Typography variant="subtitle2" sx={infoKeyCellSx}>
                    Queue:{" "}
                  </Typography>
                  <Typography sx={infoValueCellSx}>
                    {taskInfo?.queue}
                  </Typography>
                </Box>
                <Box sx={infoRowSx}>
                  <Typography variant="subtitle2" sx={infoKeyCellSx}>
                    Retry:{" "}
                  </Typography>
                  <Typography sx={infoValueCellSx}>
                    {taskInfo?.retried}/{taskInfo?.max_retry}
                  </Typography>
                </Box>
                <Box sx={infoRowSx}>
                  <Typography variant="subtitle2" sx={infoKeyCellSx}>
                    Last Failure:{" "}
                  </Typography>
                  <Typography component="div" sx={infoValueCellSx}>
                    {taskInfo?.last_failed_at ? (
                      <Typography>
                        {taskInfo?.error_message} ({taskInfo?.last_failed_at})
                      </Typography>
                    ) : (
                      <Typography> - </Typography>
                    )}
                  </Typography>
                </Box>
                <Box sx={infoRowSx}>
                  <Typography variant="subtitle2" sx={infoKeyCellSx}>
                    Next Process Time:{" "}
                  </Typography>
                  {taskInfo?.next_process_at ? (
                    <Typography>{taskInfo?.next_process_at}</Typography>
                  ) : (
                    <Typography> - </Typography>
                  )}
                </Box>
              </div>
              <Box sx={infoRowSx}>
                <Typography variant="subtitle2" sx={infoKeyCellSx}>
                  Timeout:{" "}
                </Typography>
                <Typography component="div" sx={infoValueCellSx}>
                  {taskInfo?.timeout_seconds ? (
                    <Typography>{taskInfo?.timeout_seconds} seconds</Typography>
                  ) : (
                    <Typography> - </Typography>
                  )}
                </Typography>
              </Box>
              <Box sx={infoRowSx}>
                <Typography variant="subtitle2" sx={infoKeyCellSx}>
                  Deadline:{" "}
                </Typography>
                <Typography component="div" sx={infoValueCellSx}>
                  {taskInfo?.deadline ? (
                    <Typography>{taskInfo?.deadline}</Typography>
                  ) : (
                    <Typography> - </Typography>
                  )}
                </Typography>
              </Box>
              <Box sx={infoRowSx}>
                <Typography variant="subtitle2" sx={infoKeyCellSx}>
                  Payload:{" "}
                </Typography>
                <Box sx={infoValueCellSx}>
                  {taskInfo?.payload && (
                    <SyntaxHighlighter
                      language="json"
                      customStyle={{ margin: 0, maxWidth: 400 }}
                    >
                      {prettifyPayload(taskInfo.payload)}
                    </SyntaxHighlighter>
                  )}
                </Box>
              </Box>
              {
                /* Completed Task Only */ taskInfo?.state === "completed" && (
                  <>
                    <Box sx={infoRowSx}>
                      <Typography variant="subtitle2" sx={infoKeyCellSx}>
                        Completed:{" "}
                      </Typography>
                      <Box sx={infoValueCellSx}>
                        <Typography>
                          {timeAgo(taskInfo.completed_at)} (
                          {taskInfo.completed_at})
                        </Typography>
                      </Box>
                    </Box>
                    <Box sx={infoRowSx}>
                      <Typography variant="subtitle2" sx={infoKeyCellSx}>
                        Result:{" "}
                      </Typography>
                      <Box sx={infoValueCellSx}>
                        <SyntaxHighlighter
                          language="json"
                          customStyle={{ margin: 0, maxWidth: 400 }}
                        >
                          {prettifyPayload(taskInfo.result)}
                        </SyntaxHighlighter>
                      </Box>
                    </Box>
                    <Box sx={infoRowSx}>
                      <Typography variant="subtitle2" sx={infoKeyCellSx}>
                        TTL:{" "}
                      </Typography>
                      <Typography component="div" sx={infoValueCellSx}>
                        <Typography>
                          {taskInfo.ttl_seconds > 0
                            ? `${stringifyDuration(
                                durationFromSeconds(taskInfo.ttl_seconds)
                              )} left`
                            : "expired"}
                        </Typography>
                      </Typography>
                    </Box>
                  </>
                )
              }
            </Paper>
          )}
          <Box sx={{ pt: 3, pb: 3 }}>
            {/* inherit: MUI v4's default button colour was the text colour. */}
            <Button
              color="inherit"
              startIcon={<ArrowBackIcon />}
              onClick={() => navigate(-1)}
            >
              Go Back
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Container>
  );
}

export default connector(TaskDetailsView);

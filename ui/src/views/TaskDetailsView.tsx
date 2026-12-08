import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import { AxiosError } from "axios";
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
import { getTaskInfo, listQueues } from "../api";
import { queryKeys } from "../queryKeys";
import { TaskDetailsRouteParams } from "../paths";
import { usePollIntervalMs } from "../hooks";
import SyntaxHighlighter from "../components/SyntaxHighlighter";
import { flushAlertSx } from "../components/tableStyles";
import {
  durationFromSeconds,
  stringifyDuration,
  timeAgo,
  prettifyPayload,
  toErrorString,
} from "../utils";

const infoRowSx = { display: "flex", alignItems: "center", pt: 1 } as const;
const infoKeyCellSx = { width: "140px" } as const;
const infoValueCellSx = { width: "auto" } as const;

// The API answers 404 when the task, or its queue, no longer exists: a task
// that was processed (and not retained), whose retention expired, or that was
// deleted while this page was open.
function isNotFound(error: AxiosError | null): boolean {
  return error?.response?.status === 404;
}

export default function TaskDetailsView() {
  // Rendered only by the TASK_DETAILS route, so both params are present.
  const { qname, taskId } = useParams() as TaskDetailsRouteParams;
  const navigate = useNavigate();
  const pollIntervalMs = usePollIntervalMs();

  const { data: taskInfo, error } = useQuery({
    queryKey: queryKeys.task(qname, taskId),
    queryFn: () => getTaskInfo(qname, taskId),
    // A task that is gone stays gone: stop polling rather than log a 404 at
    // every interval. Returning to the tab still checks once more.
    refetchInterval: (query) =>
      isNotFound(query.state.error) ? false : pollIntervalMs,
  });

  // Queue names for the breadcrumb's menu. Not polled: v0.7.2 fetched them
  // once on mount.
  const { data: queues } = useQuery({
    queryKey: queryKeys.queues(),
    queryFn: listQueues,
    select: (resp) => resp.queues.map((q) => q.queue),
  });

  return (
    <Container maxWidth="lg" sx={{ pt: 2 }}>
      <Grid container spacing={0}>
        <Grid size={12} sx={{ mb: 2 }}>
          <QueueBreadCrumb
            queues={queues ?? []}
            queueName={qname}
            taskId={taskId}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          {isNotFound(error) ? (
            <Alert severity="warning" sx={flushAlertSx}>
              <AlertTitle>Task not found</AlertTitle>
              {`Task ${taskId} no longer exists in queue "${qname}". It may have been processed, expired or deleted.`}
            </Alert>
          ) : error ? (
            <Alert severity="error" sx={flushAlertSx}>
              <AlertTitle>Error</AlertTitle>
              {toErrorString(error)}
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

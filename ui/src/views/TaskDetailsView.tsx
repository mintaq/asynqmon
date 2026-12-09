// Task details (#46): the task's ID, state, type and actions in the header,
// its last error across the page, its facts on the left (Identity, Timing,
// Retries) and its payload and result on the right. A task that no longer
// exists (404) shows "Task not found" and stops polling.
import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink, useNavigate, useParams } from "react-router";
import { AxiosError } from "axios";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { getTaskInfo } from "../api";
import { queryKeys } from "../queryKeys";
import { queueDetailsPath, TaskDetailsRouteParams } from "../paths";
import { usePollIntervalMs } from "../hooks";
import { TaskActionKind, useTaskAction } from "../hooks/taskActions";
import { useNotify } from "../notifications";
import { TaskState, taskStateLabel } from "../types/taskState";
import { toErrorString } from "../utils";
import { Page, Panel } from "../components/shared/Panel";
import { StateChip } from "../components/shared/StateChip";
import StaleDataNotice from "../components/shared/StaleDataNotice";
import CodePanel from "../components/taskDetails/CodePanel";
import CopyButton from "../components/taskDetails/CopyButton";
import LastError from "../components/taskDetails/LastError";
import TaskActionButtons from "../components/taskDetails/TaskActionButtons";
import TaskFacts from "../components/taskDetails/TaskFacts";
import TaskNotFound from "../components/taskDetails/TaskNotFound";
import { iconSize } from "../theme";

// The API answers 404 when the task, or its queue, no longer exists: a task
// that was processed (and not retained), whose retention expired, or that was
// deleted while this page was open.
function isNotFound(error: AxiosError | null): boolean {
  return error?.response?.status === 404;
}

// hasActions tells whether the header offers the state's actions. An
// aggregating task's actions are routed through its group, which the task
// API doesn't return: they are offered on the queue page's aggregating tab,
// which lists each group's tasks.
function hasActions(state: TaskState): boolean {
  return !window.READ_ONLY && state !== "aggregating";
}

// BackLink leads to the queue, on the tab of the task's state once known.
function BackLink({ qname, state }: { qname: string; state?: TaskState }) {
  return (
    <Box
      component={RouterLink}
      to={queueDetailsPath(qname, state)}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        whiteSpace: "pre",
        mb: 1,
        typography: "caption",
        color: "text.secondary",
        textDecoration: "none",
        "&:hover": { color: "text.primary" },
      }}
    >
      <ArrowBackIcon aria-hidden="true" sx={{ fontSize: iconSize("xs"), mr: 0.5 }} />
      <Box component="span" sx={{ typography: "mono" }}>
        {qname}
      </Box>
      {state && <span>{` · ${taskStateLabel[state]}`}</span>}
    </Box>
  );
}

export default function TaskDetailsView() {
  // Rendered only by the TASK_DETAILS route, so both params are present.
  const { qname, taskId } = useParams() as TaskDetailsRouteParams;
  const pollIntervalMs = usePollIntervalMs();
  const navigate = useNavigate();
  const notify = useNotify();

  const { data, error, dataUpdatedAt } = useQuery({
    queryKey: queryKeys.task(qname, taskId),
    queryFn: () => getTaskInfo(qname, taskId),
    // A task that is gone stays gone: stop polling rather than log a 404 at
    // every interval. Returning to the tab still checks once more.
    refetchInterval: (query) =>
      isNotFound(query.state.error) ? false : pollIntervalMs,
  });
  // The actions act on the task's current state. Before the task has loaded
  // there are no buttons, so the placeholder state is never acted on. An
  // aggregating task has none either (see hasActions), so no group is needed.
  const action = useTaskAction(
    { qname, state: (data?.state ?? "pending") as TaskState, group: "" },
    taskId
  );
  const pendingKind = action.isPending ? action.variables?.kind : undefined;
  const act = (kind: TaskActionKind) => {
    const from = data?.state;
    action.mutate(
      { kind },
      {
        onSuccess: () => {
          if (kind === "delete") {
            // Back to the list the task was in; the deleted task's page is
            // left out of the history.
            navigate(queueDetailsPath(qname, from), { replace: true });
          } else if (kind === "cancel") {
            // The queue page says nothing for one task either (its row turns
            // to "Canceling"); this page has no row.
            notify(`Cancelation signal sent to task ${taskId}`);
          }
        },
      }
    );
  };

  // A delete in flight refetches the task, which is gone by then: the page
  // keeps showing it until the navigation back to the queue.
  const notFound = isNotFound(error) && pendingKind !== "delete";
  // A task that is gone is not shown any more, even though the cache keeps
  // the last one fetched.
  const task = notFound ? undefined : data;
  const state = task?.state as TaskState | undefined;

  return (
    <Page>
      <BackLink qname={qname} state={state} />
      <Box
        sx={(theme) => ({
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1.5,
          minHeight: 34,
          mb: theme.shell.sectionGap,
        })}
      >
        {/* The h1 size, in the mono font of every task ID. */}
        <Box
          component="h1"
          sx={(theme) => ({
            ...theme.typography.h1,
            fontFamily: theme.typography.mono.fontFamily,
            m: 0,
          })}
        >
          {taskId}
        </Box>
        <CopyButton text={taskId} what="task ID" />
        {state ? (
          <StateChip state={state} />
        ) : (
          !error && <Skeleton width={80} height={24} />
        )}
        {task && (
          <Box
            component="span"
            sx={{ typography: "mono", color: "text.secondary" }}
          >
            {task.type}
          </Box>
        )}
        <Box sx={{ flex: 1 }} />
        {state && hasActions(state) && (
          <TaskActionButtons
            taskId={taskId}
            state={state}
            pendingKind={pendingKind}
            onAction={act}
          />
        )}
      </Box>
      {notFound ? (
        <TaskNotFound qname={qname} taskId={taskId} />
      ) : !task ? (
        error ? (
          <Panel sx={{ p: 3 }}>
            <Box role="alert" sx={{ color: "error.main" }}>
              Could not load the task: {toErrorString(error)}
            </Box>
          </Panel>
        ) : (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "minmax(340px, 420px) 1fr",
              gap: 2,
            }}
          >
            <Skeleton variant="rounded" height={420} />
            <Skeleton variant="rounded" height={260} />
          </Box>
        )
      ) : (
        <>
          {error && !isNotFound(error) && (
            <Panel sx={(theme) => ({ mb: theme.shell.gap })}>
              <StaleDataNotice error={error} updatedAt={dataUpdatedAt} />
            </Panel>
          )}
          {task.error_message && (
            <LastError message={task.error_message} at={task.last_failed_at} />
          )}
          <Box
            sx={(theme) => ({
              display: "grid",
              gridTemplateColumns: {
                xs: "minmax(0, 1fr)",
                md: "minmax(340px, 420px) minmax(0, 1fr)",
              },
              gap: theme.shell.gap,
              alignItems: "start",
            })}
          >
            <TaskFacts task={task} />
            <Box
              sx={(theme) => ({
                display: "flex",
                flexDirection: "column",
                gap: theme.shell.gap,
                minWidth: 0,
              })}
            >
              <CodePanel title="Payload" value={task.payload} />
              {task.state === "completed" && (
                <CodePanel title="Result" value={task.result} />
              )}
            </Box>
          </Box>
        </>
      )}
    </Page>
  );
}

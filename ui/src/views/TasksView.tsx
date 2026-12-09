import { useParams, useSearchParams } from "react-router";
import TasksTableContainer from "../components/TasksTableContainer";
import QueueHeader from "../components/QueueHeader";
import { Page } from "../components/shared/Panel";
import { QueueDetailsRouteParams } from "../paths";
import { TaskState, taskStates } from "../types/taskState";

const defaultStatus: TaskState = "active";

export default function TasksView() {
  // Rendered only by the QUEUE_DETAILS route, so qname is present.
  const { qname } = useParams() as QueueDetailsRouteParams;
  const [searchParams] = useSearchParams();
  const status = searchParams.get("status") as TaskState | null;
  const selected =
    status && taskStates.includes(status) ? status : defaultStatus;

  return (
    <Page>
      <QueueHeader qname={qname} />
      {/* Keyed by queue: another queue starts on its first page with
          nothing selected and no group picked, so no action reaches it with
          the old queue's task IDs. */}
      <TasksTableContainer key={qname} queue={qname} selected={selected} />
    </Page>
  );
}

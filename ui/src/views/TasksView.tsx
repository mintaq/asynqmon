import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import TasksTableContainer from "../components/TasksTableContainer";
import QueueInfoBanner from "../components/QueueInfoBanner";
import QueueBreadCrumb from "../components/QueueBreadcrumb";
import { useParams, useSearchParams } from "react-router";
import { QueueDetailsRouteParams } from "../paths";
import { useQueueNames } from "../hooks/queueQueries";

const validStatus = [
  "active",
  "pending",
  "aggregating",
  "scheduled",
  "retry",
  "archived",
  "completed",
];
const defaultStatus = "active";

export default function TasksView() {
  // Rendered only by the QUEUE_DETAILS route, so qname is present.
  const { qname } = useParams() as QueueDetailsRouteParams;
  const [searchParams] = useSearchParams();
  let selected = searchParams.get("status");
  if (!selected || !validStatus.includes(selected)) {
    selected = defaultStatus;
  }
  // Not polled, as in v0.7.2; the banner polls the same list.
  const queues = useQueueNames({ poll: false }).data ?? [];

  return (
    <Container maxWidth="lg">
      <Grid container spacing={0} sx={{ pt: 2 }}>
        <Grid size={12} sx={{ mb: 2 }}>
          <QueueBreadCrumb queues={queues} queueName={qname} />
        </Grid>
        <Grid size={12} sx={{ mb: 2 }}>
          <QueueInfoBanner qname={qname} />
        </Grid>
        <Grid size={12} sx={{ mb: 4 }}>
          <TasksTableContainer queue={qname} selected={selected} />
        </Grid>
      </Grid>
    </Container>
  );
}

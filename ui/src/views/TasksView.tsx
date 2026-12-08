import { useEffect } from "react";
import { connect, ConnectedProps } from "react-redux";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import TasksTableContainer from "../components/TasksTableContainer";
import QueueInfoBanner from "../components/QueueInfoBanner";
import QueueBreadCrumb from "../components/QueueBreadcrumb";
import { useParams, useSearchParams } from "react-router";
import { listQueuesAsync } from "../actions/queuesActions";
import { AppState } from "../store";
import { QueueDetailsRouteParams } from "../paths";

function mapStateToProps(state: AppState) {
  return {
    queues: state.queues.data.map((q) => q.name),
  };
}

const connector = connect(mapStateToProps, { listQueuesAsync });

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

function TasksView(props: ConnectedProps<typeof connector>) {
  // Rendered only by the QUEUE_DETAILS route, so qname is present.
  const { qname } = useParams() as QueueDetailsRouteParams;
  const [searchParams] = useSearchParams();
  let selected = searchParams.get("status");
  if (!selected || !validStatus.includes(selected)) {
    selected = defaultStatus;
  }
  const { listQueuesAsync } = props;

  useEffect(() => {
    listQueuesAsync();
  }, [listQueuesAsync]);

  return (
    <Container maxWidth="lg">
      <Grid container spacing={0} sx={{ pt: 2 }}>
        <Grid size={12} sx={{ mb: 2 }}>
          <QueueBreadCrumb queues={props.queues} queueName={qname} />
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

export default connector(TasksView);

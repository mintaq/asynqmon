import React from "react";
import { connect, ConnectedProps } from "react-redux";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import prettyBytes from "pretty-bytes";
import { AppState } from "../store";
import { percentage } from "../utils";

const bannerItemSx = {
  flexGrow: 1,
  borderLeft: 1,
  borderColor: "divider",
  px: 2,
} as const;

interface Props {
  qname: string;
}

function mapStateToProps(state: AppState, ownProps: Props) {
  const queueInfo = state.queues.data.find((q) => q.name === ownProps.qname);
  return {
    queue: queueInfo?.currentStats,
  };
}

const connector = connect(mapStateToProps);

type ReduxProps = ConnectedProps<typeof connector>;

function QueueInfoBanner(props: Props & ReduxProps) {
  const { queue, qname } = props;
  return (
    <Box sx={{ py: 2, display: "flex" }}>
      <Box sx={bannerItemSx}>
        <Typography variant="subtitle2" color="textPrimary" gutterBottom>
          Queue name
        </Typography>
        <Typography color="textSecondary">{qname}</Typography>
      </Box>

      <Box sx={bannerItemSx}>
        <Typography variant="subtitle2" color="textPrimary" gutterBottom>
          Queue state
        </Typography>
        <Typography color="textSecondary">
          {queue ? (queue.paused ? "paused" : "run") : "-"}
        </Typography>
      </Box>

      <Box sx={bannerItemSx}>
        <Typography variant="subtitle2" color="textPrimary" gutterBottom>
          Queue size
        </Typography>
        <Typography color="textSecondary">
          {queue ? queue.size : "-"}
        </Typography>
      </Box>

      <Box sx={bannerItemSx}>
        <Typography variant="subtitle2" color="textPrimary" gutterBottom>
          Task groups
        </Typography>
        <Typography color="textSecondary">
          {queue ? queue.groups : "-"}
        </Typography>
      </Box>

      <Box sx={bannerItemSx}>
        <Typography variant="subtitle2" color="textPrimary" gutterBottom>
          Memory usage
        </Typography>
        <Typography color="textSecondary">
          {queue ? prettyBytes(queue.memory_usage_bytes) : "-"}
        </Typography>
      </Box>

      <Box sx={bannerItemSx}>
        <Typography variant="subtitle2" color="textPrimary" gutterBottom>
          Latency
        </Typography>
        <Typography color="textSecondary">
          {queue ? queue.display_latency : "-"}
        </Typography>
      </Box>

      <Box sx={bannerItemSx}>
        <Typography variant="subtitle2" color="textPrimary" gutterBottom>
          Processed
        </Typography>
        <Typography color="textSecondary">
          {queue ? queue.processed : "-"}
        </Typography>
      </Box>

      <Box sx={bannerItemSx}>
        <Typography variant="subtitle2" color="textPrimary" gutterBottom>
          Failed
        </Typography>
        <Typography color="textSecondary">
          {queue ? queue.failed : "-"}
        </Typography>
      </Box>

      <Box sx={bannerItemSx}>
        <Typography variant="subtitle2" color="textPrimary" gutterBottom>
          Error rate
        </Typography>
        <Typography color="textSecondary">
          {queue ? percentage(queue.failed, queue.processed) : "-"}
        </Typography>
      </Box>
    </Box>
  );
}

export default connector(QueueInfoBanner);

// QueueHeader is the top of the queue page: the breadcrumb back to the
// queues, the queue name (mono h1) with a PAUSED badge, one line of its
// numbers, and the Pause/Resume button. A paused queue also gets a banner
// that says what pausing means.
import { ReactNode } from "react";
import { Link } from "react-router";
import prettyBytes from "pretty-bytes";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import PauseCircleOutlineIcon from "@mui/icons-material/PauseCircleOutlineOutlined";
import PlayCircleOutlineIcon from "@mui/icons-material/PlayCircleOutlineOutlined";
import { Queue } from "../api";
import { useQueueActions } from "../hooks/queueActions";
import { useQueueInfo } from "../hooks/queueQueries";
import { paths } from "../paths";
import { toErrorString } from "../utils";
import PausedBadge from "./shared/PausedBadge";
import { errorRate, formatCount as num } from "./queueFormat";
import { iconSize } from "../theme";

function Breadcrumb({ qname }: { qname: string }) {
  return (
    <Box
      component="nav"
      aria-label="Breadcrumb"
      sx={{
        typography: "caption",
        color: "text.secondary",
        mb: 1,
        "& a": {
          color: "inherit",
          textDecoration: "none",
          "&:hover": { color: "text.primary" },
        },
      }}
    >
      <Link to={paths.HOME}>Queues</Link>
      <Box component="span" aria-hidden="true" sx={{ mx: 0.75, color: "text.disabled" }}>
        /
      </Box>
      <Box component="span" aria-current="page" sx={{ typography: "mono" }}>
        {qname}
      </Box>
    </Box>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box
      component="li"
      sx={{ display: "inline-flex", gap: 0.75, alignItems: "baseline" }}
    >
      <Box component="span" sx={{ color: "text.secondary" }}>
        {label}
      </Box>
      <Box component="span" sx={{ typography: "mono", color: "text.primary" }}>
        {children}
      </Box>
    </Box>
  );
}

function Stats({ queue }: { queue: Queue }) {
  return (
    <Box
      component="ul"
      aria-label="Queue stats"
      sx={{
        display: "flex",
        flexWrap: "wrap",
        columnGap: 2.5,
        rowGap: 0.5,
        listStyle: "none",
        m: 0,
        p: 0,
      }}
    >
      <Stat label="Size">{num(queue.size)}</Stat>
      <Stat label="Latency">{queue.display_latency}</Stat>
      <Stat label="Memory">{prettyBytes(queue.memory_usage_bytes)}</Stat>
      <Stat label="Processed today">{num(queue.processed)}</Stat>
      <Stat label="Failed today">
        <Box
          component="span"
          sx={{ color: queue.failed ? "error.main" : undefined }}
        >
          {num(queue.failed)}
        </Box>
        <Box component="span" sx={{ color: "text.secondary" }}>
          {` (${errorRate(queue.failed, queue.processed)})`}
        </Box>
      </Stat>
    </Box>
  );
}

export default function QueueHeader({ qname }: { qname: string }) {
  const { data: queue, isPending, error } = useQueueInfo(qname);
  const actions = useQueueActions();

  let statsLine: ReactNode;
  if (queue) {
    statsLine = <Stats queue={queue} />;
  } else if (isPending) {
    statsLine = <Skeleton width={420} />;
  } else if (error) {
    statsLine = (
      <Box sx={{ color: "error.main" }}>
        Could not load the queue: {toErrorString(error)}
      </Box>
    );
  } else {
    statsLine = (
      <Box sx={{ color: "text.secondary" }}>
        This queue does not exist (or has no tasks left).
      </Box>
    );
  }

  return (
    <Box component="header">
      <Breadcrumb qname={qname} />
      <Box
        sx={(theme) => ({
          display: "flex",
          alignItems: "flex-start",
          gap: 2,
          mb: theme.shell.sectionGap,
        })}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box
            component="h1"
            sx={(theme) => ({
              ...theme.typography.h1,
              fontFamily: theme.typography.mono.fontFamily,
              m: 0,
              display: "flex",
              alignItems: "center",
              gap: 1.25,
              overflowWrap: "anywhere",
            })}
          >
            {qname}
            {queue?.paused && <PausedBadge />}
          </Box>
          <Box sx={{ mt: 0.75, minHeight: 20 }}>{statsLine}</Box>
        </Box>
        {queue && !window.READ_ONLY && (
          <Button
            variant="outlined"
            color="inherit"
            size="small"
            disabled={actions.pendingQueues.includes(qname)}
            startIcon={
              queue.paused ? <PlayCircleOutlineIcon /> : <PauseCircleOutlineIcon />
            }
            onClick={() =>
              queue.paused ? actions.resume(qname) : actions.pause(qname)
            }
            sx={{ borderColor: "divider", flexShrink: 0 }}
          >
            {queue.paused ? "Resume queue" : "Pause queue"}
          </Button>
        )}
      </Box>
      {queue?.paused && (
        <Box
          sx={(theme) => ({
            display: "flex",
            alignItems: "center",
            gap: 1,
            mb: theme.shell.gap,
            px: 1.5,
            py: 1,
            border: 1,
            borderStyle: "dashed",
            borderColor: "borderStrong",
            borderRadius: 1,
            color: "text.secondary",
          })}
        >
          <PauseCircleOutlineIcon sx={{ fontSize: iconSize("lg") }} />
          This queue is paused: workers pick up none of its tasks until it is
          resumed. Tasks can still be enqueued.
        </Box>
      )}
    </Box>
  );
}

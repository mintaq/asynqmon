import { Link as RouterLink } from "react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import SearchOffIcon from "@mui/icons-material/SearchOff";
import { paths, queueDetailsPath } from "../../paths";
import { Panel } from "../shared/Panel";
import Mono from "../shared/Mono";
import { iconSize } from "../../theme";

// TaskNotFound replaces the task once the API says it no longer exists.
export default function TaskNotFound({
  qname,
  taskId,
}: {
  qname: string;
  taskId: string;
}) {
  return (
    <Panel sx={{ py: 7, px: 2, textAlign: "center" }}>
      <SearchOffIcon
        aria-hidden="true"
        sx={{ fontSize: iconSize("xl"), color: "text.secondary" }}
      />
      <Box component="h2" sx={{ typography: "h3", m: 0, mt: 1 }}>
        Task not found
      </Box>
      <Box
        sx={{ color: "text.secondary", mt: 0.75, maxWidth: 460, mx: "auto" }}
      >
        <Mono>{taskId}</Mono> no longer exists in <Mono>{qname}</Mono>. It may
        have been processed, expired or deleted.
      </Box>
      <Box
        sx={{ display: "flex", gap: 1, justifyContent: "center", mt: 2.5 }}
      >
        <Button
          variant="outlined"
          color="inherit"
          component={RouterLink}
          to={queueDetailsPath(qname)}
          sx={{ borderColor: "divider" }}
        >
          Back to {qname}
        </Button>
        <Button color="inherit" component={RouterLink} to={paths.HOME}>
          All queues
        </Button>
      </Box>
    </Panel>
  );
}

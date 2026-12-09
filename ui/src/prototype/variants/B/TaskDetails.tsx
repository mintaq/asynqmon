// PROTOTYPE (#29), throwaway: variant B's Task details route: the same
// inspector as the queue page's right pane, given the whole viewport, with a
// breadcrumb header and tabs.
import { useParams } from "react-router";
import Box from "@mui/material/Box";
import { TaskDetailsRouteParams } from "../../../paths";
import { useProto } from "../../shared";
import TaskInspector from "./Inspector";

export default function TaskDetails() {
  const { qname, taskId } = useParams() as TaskDetailsRouteParams;
  const { tokens } = useProto();
  return (
    <Box sx={{ flex: 1, minHeight: 0, display: "flex", bgcolor: tokens.canvas }}>
      <TaskInspector key={`${qname}/${taskId}`} qname={qname} taskId={taskId} layout="page" />
    </Box>
  );
}

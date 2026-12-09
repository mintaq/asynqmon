// PROTOTYPE (#29), throwaway: variant B, "Inspector". Master-detail panes
// that fill the viewport: pick on the left, read on the right, never leave
// the page to triage.
import { Variant } from "../types";
import Shell from "./Shell";
import { ConfirmDialog, Toast } from "./Feedback";
import Dashboard from "./Dashboard";
import Tasks from "./Tasks";
import TaskDetails from "./TaskDetails";
import Servers from "./Servers";
import Schedulers from "./Schedulers";
import Redis from "./Redis";
import Metrics from "./Metrics";
import Settings from "./Settings";
import NotFound from "./NotFound";

const variantB: Variant = {
  name: "Inspector",
  Shell,
  Toast,
  ConfirmDialog,
  Dashboard,
  Tasks,
  TaskDetails,
  Servers,
  Schedulers,
  Redis,
  Metrics,
  Settings,
  NotFound,
};
export default variantB;

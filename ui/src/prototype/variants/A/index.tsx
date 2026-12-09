// PROTOTYPE (#29), throwaway: variant A, "Console". A classic dev-tool
// console: a narrow fixed sidebar, dense tables as the primary element,
// rows that expand in place, charts and detail secondary.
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

const variantA: Variant = {
  name: "Console",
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
export default variantA;

// PROTOTYPE (#29), throwaway: variant C, "Flow". Top bar with the breadcrumb
// as navigation, one calm centred column, and the queue's shape (a bar of its
// seven states, each as wide as its count) as the thing you read first: on the
// Dashboard per queue, on the queue page as the state selector, and on Task
// details the task's own path through those states as a lifecycle timeline.
// The other pages follow suit: proportional bars for server priorities and
// Redis memory, a shared time axis for scheduler entries, one metric per row.
import { Variant } from "../types";
import Shell from "./Shell";
import Dashboard from "./Dashboard";
import Tasks from "./Tasks";
import TaskDetails from "./TaskDetails";
import Servers from "./Servers";
import Schedulers from "./Schedulers";
import Redis from "./Redis";
import Metrics from "./Metrics";
import { NotFound, Settings } from "./Settings";
import { ConfirmDialog, Toast } from "./Feedback";

const variantC: Variant = {
  name: "Flow",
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
export default variantC;

import {
  combineReducers,
  configureStore,
  createListenerMiddleware,
} from "@reduxjs/toolkit";
import queuesReducer from "./reducers/queuesReducer";
import tasksReducer from "./reducers/tasksReducer";
import groupsReducer from "./reducers/groupsReducer";
import schedulerEntriesReducer from "./reducers/schedulerEntriesReducer";
import queueStatsReducer from "./reducers/queueStatsReducer";
import redisInfoReducer from "./reducers/redisInfoReducer";
import metricsReducer from "./reducers/metricsReducer";

const rootReducer = combineReducers({
  queues: queuesReducer,
  tasks: tasksReducer,
  groups: groupsReducer,
  schedulerEntries: schedulerEntriesReducer,
  queueStats: queueStatsReducer,
  redis: redisInfoReducer,
  metrics: metricsReducer,
});

// AppState is the top-level application state maintained by redux store.
export type AppState = ReturnType<typeof rootReducer>;

// listenerMiddleware lets ReduxNotifications (reduxNotifications.tsx) show a
// notification for each task action the thunks dispatch.
export const listenerMiddleware = createListenerMiddleware();

const store = configureStore({
  reducer: rootReducer,
  // Listener entries carry functions, so the middleware goes before the
  // serializability check.
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().prepend(listenerMiddleware.middleware),
});

export default store;

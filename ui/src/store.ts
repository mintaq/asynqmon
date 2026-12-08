import { combineReducers, configureStore } from "@reduxjs/toolkit";
import queuesReducer from "./reducers/queuesReducer";
import queueStatsReducer from "./reducers/queueStatsReducer";

const rootReducer = combineReducers({
  queues: queuesReducer,
  queueStats: queueStatsReducer,
});

// AppState is the top-level application state maintained by redux store.
export type AppState = ReturnType<typeof rootReducer>;

const store = configureStore({
  reducer: rootReducer,
});

export default store;

import {
  combineReducers,
  configureStore,
  createListenerMiddleware,
} from "@reduxjs/toolkit";
import tasksReducer from "./reducers/tasksReducer";

const rootReducer = combineReducers({
  tasks: tasksReducer,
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

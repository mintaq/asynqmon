import { configureStore } from "@reduxjs/toolkit";

// Every screen has moved to TanStack Query and React context, so the store
// holds no state any more. It stays, with its Provider in index.tsx and the
// Redux dependencies, until #27 removes them. The reducer is a no-op because
// combineReducers({}) warns on every dispatch that it has no reducer.
const store = configureStore({
  reducer: (state: Record<string, never> = {}) => state,
});

export default store;

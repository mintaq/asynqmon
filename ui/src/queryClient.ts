import { QueryCache, QueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toErrorStringWithHttpStatus } from "./utils";

// Every queryFn is a function from api.ts, so every query error is an axios
// error. Registering it types `error` in useQuery and in the cache callbacks.
declare module "@tanstack/react-query" {
  interface Register {
    defaultError: AxiosError<string>;
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    // The Redux thunks logged each failed request; keep that for every query.
    onError: (error, query) => {
      console.error(
        `${JSON.stringify(query.queryKey)}: ${toErrorStringWithHttpStatus(error)}`
      );
    },
  }),
  defaultOptions: {
    queries: {
      // The views poll, and the next poll is the retry. Query's default of
      // three retries with backoff would delay the error alert by seconds,
      // where the Redux views showed it after the first failed request.
      retry: false,
      // The default, "online", pauses queries while the browser reports no
      // network: no request, no error alert, a stale table. asynqmon is often
      // on localhost, which answers offline too, and Redux always fetched.
      networkMode: "always",
      // refetchIntervalInBackground stays at its default (false): polling
      // pauses while the tab is hidden. refetchOnWindowFocus stays at its
      // default (true): with staleTime 0, returning to the tab refetches.
    },
  },
});

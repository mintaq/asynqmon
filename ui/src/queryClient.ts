import { QueryCache, QueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toErrorStringWithHttpStatus } from "./utils";
import { queryKeys } from "./queryKeys";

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

// invalidateQueue is what a mutation on qname calls once it succeeds (#5:
// invalidate, no optimistic updates). It refetches the queue's own keys (task
// pages, task details, groups) and the queue list, because the queue page's
// banner reads its counts from that list; the Redux reducers update those
// counts after each action today. queueStats is left alone: acting on a task
// doesn't change the daily processed/failed counts.
export function invalidateQueue(qname: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.queue(qname) }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.queues(),
      exact: true,
    }),
  ]);
}

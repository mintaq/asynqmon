// Route paths, relative to the router's basename (see routerBasename).
// The router adds window.ROOT_PATH to every link and navigation, so these
// paths and the helpers below must never add it themselves.
export const paths = {
  HOME: "/",
  SETTINGS: "/settings",
  SERVERS: "/servers",
  SCHEDULERS: "/schedulers",
  QUEUE_DETAILS: "/queues/:qname",
  REDIS: "/redis",
  TASK_DETAILS: "/queues/:qname/tasks/:taskId",
  QUEUE_METRICS: "/q/metrics",
};

/**************************************************************
                        Router basename
 **************************************************************/

// routerBasename returns the basename for <BrowserRouter> under the given
// root path ("" or "/monitoring"; never a trailing slash).
//
// The trailing slash keeps the home URL "/monitoring/", as before: with a
// basename of "/monitoring", React Router writes links to "/" as
// "/monitoring". A server request for "/monitoring" itself is handled by
// canonicalizeRootURL, because that path lies outside a "/monitoring/" basename.
export function routerBasename(rootPath: string): string {
  return `${rootPath}/`;
}

// canonicalizeRootURL rewrites the browser URL from "/monitoring" to
// "/monitoring/" (keeping the query string and hash) without a reload, so
// that the URL is inside routerBasename(rootPath). Call it before rendering
// the router.
export function canonicalizeRootURL(rootPath: string): void {
  const { pathname, search, hash } = window.location;
  if (rootPath !== "" && pathname === rootPath) {
    window.history.replaceState(
      window.history.state,
      "",
      `${rootPath}/${search}${hash}`
    );
  }
}

/**************************************************************
                        Path Helper functions
 **************************************************************/

export function queueDetailsPath(qname: string, taskStatus?: string): string {
  const path = paths.QUEUE_DETAILS.replace(":qname", qname);
  if (taskStatus) {
    return `${path}?status=${taskStatus}`;
  }
  return path;
}

export function taskDetailsPath(qname: string, taskId: string): string {
  return paths.TASK_DETAILS.replace(":qname", qname).replace(":taskId", taskId);
}

/**************************************************************
                        URL Params
 **************************************************************/

export type QueueDetailsRouteParams = {
  qname: string;
};

export type TaskDetailsRouteParams = {
  qname: string;
  taskId: string;
};

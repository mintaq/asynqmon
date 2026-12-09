// PROTOTYPE (#29), throwaway: what every variant may share. Data hooks (the
// real ones, read-only), links that keep ?variant= and ?mode=, the fixed
// state chip, and a stub for actions. No layout lives here: each variant
// owns its own shell.
import {
  createContext,
  FC,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Link as RouterLink, LinkProps } from "react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import { SxProps, Theme } from "@mui/material/styles";
import {
  getMetrics,
  getTaskInfo,
  listQueueStats,
  Metrics,
  MetricsResponse,
  PrometheusMetricsResponse,
} from "../api";
import { queryKeys } from "../queryKeys";
import { usePollIntervalMs } from "../hooks";
import { monoFont, ProtoMode, protoTokens, ProtoTokens } from "./theme";
import { stateLabel, stateTone } from "./stateColors";
import { TaskState } from "../types/taskState";

export {
  useQueues,
  useQueueInfo,
  useQueueNames,
  useTasksPage,
  useGroups,
} from "../hooks/queueQueries";
export { stateTone, stateLabel, taskStates } from "./stateColors";
export { monoFont, sansFont } from "./theme";
export { queueDetailsPath, taskDetailsPath, paths } from "../paths";
export { useSettings, useUpdateSettings, ThemePreference } from "../settings";
export {
  listServers,
  listSchedulerEntries,
  listSchedulerEnqueueEvents,
  getRedisInfo,
} from "../api";
export {
  timeAgo,
  durationBefore,
  prettifyPayload,
  uuidPrefix,
  stringifyDuration,
  durationFromSeconds,
} from "../utils";

export const variantKeys = ["0", "A", "B", "C"] as const;
export type VariantKey = (typeof variantKeys)[number];

interface ProtoState {
  variant: VariantKey;
  mode: ProtoMode;
}

export const ProtoContext = createContext<ProtoState>({
  variant: "0",
  mode: "light",
});

export function useProto() {
  const { variant, mode } = useContext(ProtoContext);
  return {
    variant,
    mode,
    tokens: protoTokens(mode) as ProtoTokens,
    // link adds ?variant= and ?mode= to an app path (which may already carry
    // ?status=), so navigation stays inside the variant being judged.
    link: (path: string) => withProtoParams(path, variant, mode),
  };
}

export function withProtoParams(
  path: string,
  variant: string,
  mode: string
): string {
  const [pathname, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.set("variant", variant);
  params.set("mode", mode);
  return `${pathname}?${params.toString()}`;
}

// ProtoLink is a router Link whose target keeps the prototype params.
export function ProtoLink({ to, ...rest }: LinkProps & { to: string }) {
  const { link } = useProto();
  return <RouterLink to={link(to)} {...rest} />;
}

export function useTask(qname: string, taskId: string) {
  const pollIntervalMs = usePollIntervalMs();
  return useQuery({
    queryKey: queryKeys.task(qname, taskId),
    queryFn: () => getTaskInfo(qname, taskId),
    enabled: taskId !== "",
    // As the real view: a task that is gone (404) stops polling.
    refetchInterval: (query) =>
      query.state.error?.response?.status === 404 ? false : pollIntervalMs,
  });
}

// Daily processed/failed counts per queue (last 90 days), not polled.
export function useQueueStats() {
  return useQuery({
    queryKey: queryKeys.queueStats(),
    queryFn: listQueueStats,
  });
}

// Prototype buttons never mutate: they only say what they would have done.
/**************************************************************
  Snackbar and confirm dialog: state here, look in the variant
  (Variant.Toast, Variant.ConfirmDialog). Use useToast instead of
  ../notifications' useNotify inside a variant.
 **************************************************************/

export interface ToastOptions {
  // An error stays until dismissed (role="alert"); anything else auto-hides
  // after 4s, the timer paused while hovered or focused.
  error?: boolean;
}
type Toast = (message: string, opts?: ToastOptions) => void;

// What the variant's Toast can read about the toast it shows: whether it is
// an error, and pause/resume for its auto-hide timer (call them on hover and
// focus). Variants that ignore it still auto-hide.
export interface ToastMeta {
  error: boolean;
  pause: () => void;
  resume: () => void;
}
const ToastMetaContext = createContext<ToastMeta>({
  error: false,
  pause: () => {},
  resume: () => {},
});
export function useToastMeta(): ToastMeta {
  return useContext(ToastMetaContext);
}
interface ConfirmRequest {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
}
type Confirm = (req: ConfirmRequest) => Promise<boolean>;

const ToastContext = createContext<Toast>(() => {});
const ConfirmContext = createContext<Confirm>(async () => false);

export function useToast(): Toast {
  return useContext(ToastContext);
}

// useConfirm opens the variant's ConfirmDialog; resolves true on confirm.
export function useConfirm(): Confirm {
  return useContext(ConfirmContext);
}

export function ProtoFeedbackProvider({
  Toast: ToastView,
  ConfirmDialog,
  children,
}: {
  Toast: FC<{ message: string; onClose: () => void }>;
  ConfirmDialog: FC<{
    open: boolean;
    title: string;
    body: ReactNode;
    confirmLabel: string;
    destructive: boolean;
    onConfirm: () => void;
    onCancel: () => void;
  }>;
  children: ReactNode;
}) {
  const [toast, setToast] = useState<{
    message: string;
    n: number;
    error: boolean;
  } | null>(null);
  const [paused, setPaused] = useState(false);
  const [confirm, setConfirm] = useState<
    (ConfirmRequest & { resolve: (ok: boolean) => void }) | null
  >(null);
  const [open, setOpen] = useState(false);

  const showToast = useCallback<Toast>(
    (message, opts) => {
      setPaused(false);
      setToast((t) => ({ message, n: (t?.n ?? 0) + 1, error: !!opts?.error }));
    },
    []
  );
  // Restarts on a new toast and on resume (a full 4s after the pointer or
  // focus leaves); errors never auto-hide.
  useEffect(() => {
    if (!toast || toast.error || paused) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast, paused]);
  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => setPaused(false), []);

  const ask = useCallback<Confirm>(
    (req) =>
      new Promise<boolean>((resolve) => {
        setConfirm({ ...req, resolve });
        setOpen(true);
      }),
    []
  );
  const close = (ok: boolean) => {
    confirm?.resolve(ok);
    setOpen(false);
  };

  return (
    <ToastContext.Provider value={showToast}>
      <ConfirmContext.Provider value={ask}>
        {children}
        {toast && (
          <ToastMetaContext.Provider
            value={{ error: toast.error, pause, resume }}
          >
            <ToastView
              key={toast.n}
              message={toast.message}
              onClose={() => {
                setToast(null);
                setPaused(false);
              }}
            />
          </ToastMetaContext.Provider>
        )}
        {confirm && (
          <ConfirmDialog
            open={open}
            title={confirm.title}
            body={confirm.body}
            confirmLabel={confirm.confirmLabel}
            destructive={confirm.destructive ?? false}
            onConfirm={() => close(true)}
            onCancel={() => close(false)}
          />
        )}
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}

// Prototype buttons never mutate: they only say what they would have done
// (in the variant's snackbar).
export function useStubAction() {
  const toast = useToast();
  return (label: string) => () => toast(`Prototype: "${label}" is not wired`);
}

/**************************************************************
  Metrics. Without a Prometheus server (the dev setup) the API has no
  metrics, so the prototype makes up a plausible series for every queue,
  flagged isSample, so the charts can be judged. ?prometheus=off shows
  the "Prometheus not configured" state instead (data undefined,
  configured false).
 **************************************************************/

export function useProtoMetrics(
  endTimeSec: number,
  durationSec: number,
  queues: string[],
  allQueueNames: string[]
) {
  const off =
    new URLSearchParams(window.location.search).get("prometheus") === "off";
  const real = !!window.PROMETHEUS_SERVER_ADDRESS;
  const query = useQuery({
    queryKey: ["prototype-metrics", { endTimeSec, durationSec, queues, real }],
    queryFn: () =>
      real
        ? getMetrics(endTimeSec, durationSec, queues)
        : Promise.resolve(
            sampleMetrics(
              endTimeSec,
              durationSec,
              queues.length ? queues : allQueueNames
            )
          ),
    enabled: !off && (real || allQueueNames.length > 0),
    placeholderData: keepPreviousData,
  });
  return {
    configured: !off,
    isSample: !real,
    data: off ? undefined : (query.data as MetricsResponse | undefined),
    isLoading: query.isLoading,
    error: query.error,
  };
}

function sampleMetrics(
  end: number,
  duration: number,
  queues: string[]
): MetricsResponse {
  const steps = 60;
  const step = duration / steps;
  const series = (
    name: string,
    f: (q: number, i: number) => number,
    extra?: Partial<Metrics["metric"]>
  ): PrometheusMetricsResponse => ({
    status: "success",
    data: {
      resultType: "matrix",
      result: queues.map((queue, q) => ({
        metric: { __name__: name, instance: "sample", job: "asynq", queue, ...extra },
        values: Array.from({ length: steps + 1 }, (_, i) => [
          end - duration + i * step,
          String(Math.max(0, f(q, i))),
        ]),
      })),
    },
  });
  const wave = (q: number, i: number, amp: number, base: number) =>
    base * (1 + q * 0.6) + amp * Math.sin((i + q * 7) / 6) + amp * 0.4 * Math.sin((i * 3 + q) / 2.3);
  return {
    queue_size: series("asynq_queue_size", (q, i) => Math.round(wave(q, i, 12, 40))),
    queue_latency_seconds: series("asynq_queue_latency_seconds", (q, i) => wave(q, i, 2, 4)),
    queue_memory_usage_approx_bytes: series("asynq_queue_memory_usage_approx_bytes", (q, i) => Math.round(wave(q, i, 20000, 180000))),
    tasks_processed_per_second: series("asynq_tasks_processed_total", (q, i) => wave(q, i, 0.8, 2.5)),
    tasks_failed_per_second: series("asynq_tasks_failed_total", (q, i) => wave(q, i, 0.08, 0.1)),
    error_rate: series("error_rate", (q, i) => wave(q, i, 0.015, 0.02)),
    pending_tasks_by_queue: series("asynq_tasks_enqueued_total", (q, i) => Math.round(wave(q, i, 8, 25)), { state: "pending" }),
    retry_tasks_by_queue: series("asynq_tasks_enqueued_total", (q, i) => Math.round(wave(q, i, 2, 3)), { state: "retry" }),
    archived_tasks_by_queue: series("asynq_tasks_enqueued_total", (q, i) => Math.round(wave(q, i, 1, 1.5)), { state: "archived" }),
  };
}

export function StateChip({
  state,
  count,
  sx,
}: {
  state: string;
  count?: number;
  sx?: SxProps<Theme>;
}) {
  const { mode } = useProto();
  const tone = stateTone(state, mode);
  return (
    <Box
      component="span"
      sx={[
        {
          display: "inline-flex",
          alignItems: "center",
          gap: 0.75,
          height: 20,
          px: 0.875,
          borderRadius: "4px",
          border: `1px solid ${tone.border}`,
          bgcolor: tone.bg,
          color: tone.fg,
          fontSize: 12,
          fontWeight: 500,
          lineHeight: 1,
          whiteSpace: "nowrap",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <StateDot state={state} />
      {stateLabel[state as TaskState] ?? state}
      {count !== undefined && (
        <Box component="span" sx={{ fontFamily: monoFont, opacity: 0.8 }}>
          {count.toLocaleString()}
        </Box>
      )}
    </Box>
  );
}

export function StateDot({ state, size = 6 }: { state: string; size?: number }) {
  const { mode } = useProto();
  return (
    <Box
      component="span"
      sx={{
        width: size,
        height: size,
        borderRadius: "50%",
        flexShrink: 0,
        bgcolor: stateTone(state, mode).solid,
      }}
    />
  );
}

export function Mono({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return (
    <Box
      component="span"
      sx={[{ fontFamily: monoFont, fontSize: 12 }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {children}
    </Box>
  );
}

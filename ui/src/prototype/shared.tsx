// PROTOTYPE (#29), throwaway: what every variant may share. Data hooks (the
// real ones, read-only), links that keep ?variant= and ?mode=, the fixed
// state chip, and a stub for actions. No layout lives here: each variant
// owns its own shell.
import { createContext, ReactNode, useContext } from "react";
import { Link as RouterLink, LinkProps } from "react-router";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import { SxProps, Theme } from "@mui/material/styles";
import { getTaskInfo, listQueueStats } from "../api";
import { queryKeys } from "../queryKeys";
import { usePollIntervalMs } from "../hooks";
import { useNotify } from "../notifications";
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
    refetchInterval: pollIntervalMs,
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
export function useStubAction() {
  const notify = useNotify();
  return (label: string) => () => notify(`Prototype: "${label}" is not wired`);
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

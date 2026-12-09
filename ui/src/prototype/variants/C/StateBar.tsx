// PROTOTYPE (#29), throwaway: variant C's one recurring element, the queue's
// shape: a bar of the seven task states, each segment as wide as its count.
// On the Dashboard it is a thin bar per queue (segments link to the state's
// tab); on the queue page the same bar, large, is the state selector.
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import { Queue } from "../../../api";
import { TaskState } from "../../../types/taskState";
import {
  monoFont,
  ProtoLink,
  queueDetailsPath,
  stateLabel,
  stateTone,
  taskStates,
  useProto,
} from "../../shared";
import { fmtNum } from "./ui";

const GAP = 2; // px of surface between segments, so grey segments still read

export function DistributionBar({ queue, height = 10 }: { queue: Queue; height?: number }) {
  const { mode, tokens } = useProto();
  const present = taskStates.filter((s) => queue[s] > 0);
  if (present.length === 0) {
    return (
      <Box
        sx={{
          height,
          borderRadius: "3px",
          border: `1px dashed ${tokens.borderStrong}`,
        }}
        title="No tasks"
      />
    );
  }
  return (
    <Box sx={{ display: "flex", gap: `${GAP}px`, height, bgcolor: "background.paper" }}>
      {present.map((s, i) => (
        <Tooltip
          key={s}
          title={
            <Box component="span">
              {stateLabel[s]}{" "}
              <Box component="span" sx={{ fontFamily: monoFont }}>
                {fmtNum(queue[s])}
              </Box>
            </Box>
          }
          placement="top"
          disableInteractive
        >
          <Box
            component={ProtoLink}
            to={queueDetailsPath(queue.queue, s)}
            aria-label={`${stateLabel[s]}: ${queue[s]}`}
            sx={{
              flex: `${queue[s]} 1 0px`,
              minWidth: 4,
              bgcolor: stateTone(s, mode).solid,
              borderTopLeftRadius: i === 0 ? 3 : 0,
              borderBottomLeftRadius: i === 0 ? 3 : 0,
              borderTopRightRadius: i === present.length - 1 ? 3 : 0,
              borderBottomRightRadius: i === present.length - 1 ? 3 : 0,
              transition: "filter 120ms, transform 120ms",
              "&:hover": {
                filter: mode === "light" ? "brightness(0.85)" : "brightness(1.25)",
                transform: "scaleY(1.5)",
              },
            }}
          />
        </Tooltip>
      ))}
    </Box>
  );
}

// The legend, once, above the queue list: the seven states in bar order.
export function StateLegend() {
  const { mode } = useProto();
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, rowGap: 0.5 }}>
      {taskStates.map((s) => (
        <Box
          key={s}
          sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 12, color: "text.secondary" }}
        >
          <Box sx={{ width: 10, height: 10, borderRadius: "2px", bgcolor: stateTone(s, mode).solid }} />
          {stateLabel[s]}
        </Box>
      ))}
    </Box>
  );
}

// The queue page's state selector: every state is a segment, its width
// proportional to its count (with a floor so all seven stay clickable), the
// selected one raised and outlined in the accent.
export function StateSelector({
  queue,
  selected,
}: {
  queue: Queue;
  selected: TaskState;
}) {
  const { mode, tokens } = useProto();
  return (
    <Box
      role="tablist"
      sx={{
        display: "flex",
        gap: `${GAP + 2}px`,
        alignItems: "stretch",
      }}
    >
      {taskStates.map((s) => {
        const count = queue[s];
        const tone = stateTone(s, mode);
        const isSel = s === selected;
        return (
          <Box
            key={s}
            component={ProtoLink}
            to={queueDetailsPath(queue.queue, s)}
            replace
            role="tab"
            aria-selected={isSel}
            sx={{
              flex: `${count} 1 0px`,
              minWidth: s === "aggregating" ? 96 : s === "completed" || s === "scheduled" ? 88 : 72,
              display: "flex",
              flexDirection: "column",
              textDecoration: "none",
              color: "inherit",
              borderRadius: "6px",
              border: 1,
              borderColor: isSel ? "primary.main" : tokens.border,
              outline: isSel ? `1px solid ${tokens.accent}` : "none",
              bgcolor: isSel ? "background.paper" : tokens.sunken,
              overflow: "hidden",
              transform: isSel ? "translateY(-3px)" : "none",
              transition: "transform 140ms, border-color 140ms, background-color 140ms",
              "&:hover": isSel
                ? {}
                : { borderColor: tokens.borderStrong, bgcolor: "background.paper" },
            }}
          >
            <Box
              sx={{
                height: 8,
                bgcolor: count > 0 ? tone.solid : "transparent",
                borderBottom: count > 0 ? "none" : `1px dashed ${tokens.borderStrong}`,
              }}
            />
            <Box sx={{ px: 1.25, pt: 0.75, pb: 0.875, whiteSpace: "nowrap" }}>
              <Box
                sx={{
                  fontSize: 11.5,
                  fontWeight: isSel ? 600 : 500,
                  color: isSel ? "text.primary" : count > 0 ? "text.secondary" : "text.disabled",
                }}
              >
                {stateLabel[s]}
              </Box>
              <Box
                sx={{
                  fontFamily: monoFont,
                  fontSize: 17,
                  fontWeight: 600,
                  lineHeight: 1.3,
                  letterSpacing: "-0.02em",
                  color: count > 0 ? (isSel ? "primary.main" : "text.primary") : "text.disabled",
                }}
              >
                {fmtNum(count)}
              </Box>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

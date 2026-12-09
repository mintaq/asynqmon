// PROTOTYPE (#29), throwaway: one fixed colour per task state (#5), shared by
// every variant: chips, dots, distribution bars and chart segments.
import { TaskState } from "../types/taskState";
import { ProtoMode } from "./theme";

// A few hues, each in the steps the chips need (Tailwind's 50/200/600/700 for
// light mode, 950/800/400/300 for dark mode). The light solid is the 600 step
// so dots and bar segments reach 3:1 on white (500 gave 2.15-2.77 for amber,
// teal, emerald and sky); zinc keeps 500 (4.83).
const hues = {
  zinc: { l: ["#fafafa", "#e4e4e7", "#71717a", "#3f3f46"], d: ["#18181b", "#3f3f46", "#a1a1aa", "#d4d4d8"] },
  blue: { l: ["#eff6ff", "#bfdbfe", "#2563eb", "#1d4ed8"], d: ["#172554", "#1e40af", "#60a5fa", "#93c5fd"] },
  sky: { l: ["#f0f9ff", "#bae6fd", "#0284c7", "#0369a1"], d: ["#082f49", "#075985", "#38bdf8", "#7dd3fc"] },
  indigo: { l: ["#eef2ff", "#c7d2fe", "#4f46e5", "#4338ca"], d: ["#1e1b4b", "#3730a3", "#818cf8", "#a5b4fc"] },
  fuchsia: { l: ["#fdf4ff", "#f5d0fe", "#c026d3", "#a21caf"], d: ["#4a044e", "#86198f", "#e879f9", "#f0abfc"] },
  violet: { l: ["#f5f3ff", "#ddd6fe", "#7c3aed", "#6d28d9"], d: ["#2e1065", "#5b21b6", "#a78bfa", "#c4b5fd"] },
  amber: { l: ["#fffbeb", "#fde68a", "#d97706", "#b45309"], d: ["#451a03", "#92400e", "#fbbf24", "#fcd34d"] },
  orange: { l: ["#fff7ed", "#fed7aa", "#ea580c", "#c2410c"], d: ["#431407", "#9a3412", "#fb923c", "#fdba74"] },
  red: { l: ["#fef2f2", "#fecaca", "#dc2626", "#b91c1c"], d: ["#450a0a", "#991b1b", "#f87171", "#fca5a5"] },
  rose: { l: ["#fff1f2", "#fecdd3", "#e11d48", "#be123c"], d: ["#4c0519", "#9f1239", "#fb7185", "#fda4af"] },
  emerald: { l: ["#ecfdf5", "#a7f3d0", "#059669", "#047857"], d: ["#022c22", "#065f46", "#34d399", "#6ee7b7"] },
  teal: { l: ["#f0fdfa", "#99f6e4", "#0d9488", "#0f766e"], d: ["#042f2e", "#115e59", "#2dd4bf", "#5eead4"] },
} as const;

export type Hue = keyof typeof hues;

// The hue of each task state: the one colour decision #5 fixes for good;
// every chip and every chart uses it.
//
// - active: indigo, "running now": a deeper, more saturated blue-violet
//   than pending, so the tasks being worked on stand out from the queue.
// - pending: sky, "ready, waiting for a worker". It is the bulk of most
//   queues, so it gets the lighter, calmer hue (grey read as disabled and
//   made the distribution bars dull). Both stay apart from the accent blue,
//   which is for links, selection and primary buttons.
// - aggregating (teal) and scheduled (fuchsia): waiting too, but on a
//   condition (a group, a time). Scheduled is fuchsia, not violet, because
//   violet sat too close to indigo in the bars.
// - retry: amber, failing but will try again. archived: rose, gave up. Told
//   apart at a glance, and rose rather than red so it never reads as the
//   error colour of failed counts and delete buttons.
// - completed: emerald, the happy path.
//
// What was weighed:
// - Which states need attention? retry (failing, will try again) and archived
//   (gave up) are the two an operator scans for; should they share a family
//   (amber/red) or be told apart at a glance (amber vs rose)?
// - active is "running now": the accent blue makes it the loudest thing on
//   screen; a different hue (sky, violet) keeps the accent for links/buttons.
// - pending vs scheduled vs aggregating are all "waiting": close hues read as
//   a group, distinct hues make the distribution bar easier to read.
// - completed is the happy path: emerald, or zinc so it fades into the
//   background?
const stateHue: Record<TaskState, Hue> = {
  active: "indigo",
  pending: "sky",
  aggregating: "teal",
  scheduled: "fuchsia",
  retry: "amber",
  archived: "rose",
  completed: "emerald",
};

export interface StateTone {
  bg: string; // chip background
  border: string; // chip border
  solid: string; // dots, bars, chart segments
  fg: string; // chip text
}

export function stateTone(state: string, mode: ProtoMode): StateTone {
  const hue = hues[stateHue[state as TaskState] ?? "zinc"];
  const [bg, border, solid, fg] = mode === "light" ? hue.l : hue.d;
  return { bg, border, solid, fg };
}

export const taskStates: TaskState[] = [
  "active",
  "pending",
  "aggregating",
  "scheduled",
  "retry",
  "archived",
  "completed",
];

export const stateLabel: Record<TaskState, string> = {
  active: "Active",
  pending: "Pending",
  aggregating: "Aggregating",
  scheduled: "Scheduled",
  retry: "Retry",
  archived: "Archived",
  completed: "Completed",
};

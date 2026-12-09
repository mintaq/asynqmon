// PROTOTYPE (#29), throwaway: variant B's building blocks. Panes that fill
// the viewport and scroll on their own, their headers, a key-value grid, a
// code block, action buttons.
import { ReactNode, useState } from "react";
import { useSearchParams } from "react-router";
import ButtonBase from "@mui/material/ButtonBase";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { SxProps, Theme } from "@mui/material/styles";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import CheckIcon from "@mui/icons-material/Check";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import BlockIcon from "@mui/icons-material/Block";
import PauseIcon from "@mui/icons-material/Pause";
import { TaskState } from "../../../types/taskState";
import { monoFont, useProto } from "../../shared";

type Sx = SxProps<Theme>;
const merge = (base: Sx, sx?: Sx): Sx =>
  [base, ...(Array.isArray(sx) ? sx : [sx])] as Sx;

export const num = (n: number | undefined) =>
  n === undefined ? "–" : n.toLocaleString();

/* ----------------------------------------------------------------- panes */

export function Pane({
  children,
  sx,
}: {
  children: ReactNode;
  sx?: Sx;
}) {
  const { tokens } = useProto();
  return (
    <Box
      sx={merge(
        {
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          minWidth: 0,
          bgcolor: tokens.surface,
          borderRight: `1px solid ${tokens.border}`,
          "&:last-of-type": { borderRight: 0 },
        },
        sx
      )}
    >
      {children}
    </Box>
  );
}

export function PaneHeader({
  children,
  sx,
}: {
  children: ReactNode;
  sx?: Sx;
}) {
  const { tokens } = useProto();
  return (
    <Box
      sx={merge(
        {
          flexShrink: 0,
          minHeight: 40,
          px: 1.5,
          display: "flex",
          alignItems: "center",
          gap: 1,
          borderBottom: `1px solid ${tokens.border}`,
        },
        sx
      )}
    >
      {children}
    </Box>
  );
}

export function PaneBody({ children, sx }: { children: ReactNode; sx?: Sx }) {
  return (
    <Box sx={merge({ flex: 1, minHeight: 0, overflow: "auto" }, sx)}>
      {children}
    </Box>
  );
}

export function Label({ children, sx }: { children: ReactNode; sx?: Sx }) {
  const { tokens } = useProto();
  return (
    <Box
      component="span"
      sx={merge(
        {
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: "0.05em",
          textTransform: "uppercase",
          color: tokens.textMuted,
        },
        sx
      )}
    >
      {children}
    </Box>
  );
}

export function Hint({ children, sx }: { children: ReactNode; sx?: Sx }) {
  const { tokens } = useProto();
  return (
    <Box sx={merge({ p: 2, color: tokens.textMuted, fontSize: 13 }, sx)}>
      {children}
    </Box>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  const { tokens } = useProto();
  return (
    <Box
      component="kbd"
      sx={{
        display: "inline-block",
        minWidth: 16,
        px: 0.5,
        fontSize: 11,
        lineHeight: "16px",
        textAlign: "center",
        color: tokens.textMuted,
        border: `1px solid ${tokens.borderStrong}`,
        borderRadius: "4px",
        bgcolor: tokens.sunken,
      }}
    >
      {children}
    </Box>
  );
}

// PausedMark: the queue is paused. Neutral on purpose: the accent stays for
// what you can click, the state colours for task states.
export function PausedMark({ compact = false }: { compact?: boolean }) {
  const { tokens } = useProto();
  return (
    <Box
      component="span"
      title="Paused: workers don't pick up its tasks"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.25,
        height: 18,
        pl: 0.25,
        pr: compact ? 0.25 : 0.75,
        fontSize: 11,
        fontWeight: 600,
        color: tokens.text,
        bgcolor: tokens.sunken,
        border: `1px solid ${tokens.borderStrong}`,
        borderRadius: "4px",
        flexShrink: 0,
      }}
    >
      <PauseIcon sx={{ fontSize: 13 }} />
      {!compact && "paused"}
    </Box>
  );
}

/* --------------------------------------------------------------- actions */

export type ActionKind = "run" | "archive" | "delete" | "cancel";

// What each state offers, in button order (as hooks/taskActions.ts maps
// them, run first since it is the triage action).
export const stateActions: Record<TaskState, ActionKind[]> = {
  active: ["cancel"],
  pending: ["archive", "delete"],
  aggregating: ["run", "archive", "delete"],
  scheduled: ["run", "archive", "delete"],
  retry: ["run", "archive", "delete"],
  archived: ["run", "delete"],
  completed: ["delete"],
};

export const actionLabel: Record<ActionKind, string> = {
  run: "Run",
  archive: "Archive",
  delete: "Delete",
  cancel: "Cancel",
};

const actionIcon: Record<ActionKind, ReactNode> = {
  run: <PlayArrowIcon />,
  archive: <ArchiveOutlinedIcon />,
  delete: <DeleteOutlineIcon />,
  cancel: <BlockIcon />,
};

export function ActionButton({
  kind,
  label,
  icon,
  onClick,
  primary = false,
  disabled = false,
}: {
  kind?: ActionKind;
  label?: string;
  icon?: ReactNode;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  const { tokens } = useProto();
  const danger = kind === "delete";
  return (
    <Button
      variant={primary ? "contained" : "outlined"}
      color={primary ? "primary" : "inherit"}
      disabled={disabled}
      startIcon={icon ?? (kind ? actionIcon[kind] : undefined)}
      onClick={onClick}
      sx={{
        height: 26,
        px: 1,
        minWidth: 0,
        fontSize: 12,
        whiteSpace: "nowrap",
        "& .MuiButton-startIcon": { mr: 0.5 },
        "& .MuiButton-startIcon svg": { fontSize: 16 },
        ...(!primary && {
          borderColor: tokens.border,
          bgcolor: tokens.surface,
          color: danger ? "error.main" : tokens.text,
          "&:hover": { borderColor: tokens.borderStrong, bgcolor: tokens.sunken },
        }),
      }}
    >
      {label ?? (kind ? actionLabel[kind] : "")}
    </Button>
  );
}

export function CopyButton({ text, title = "Copy" }: { text: string; title?: string }) {
  const [done, setDone] = useState(false);
  const { tokens } = useProto();
  return (
    <Tooltip title={done ? "Copied" : title}>
      <IconButton
        size="small"
        onClick={(e) => {
          e.stopPropagation();
          navigator.clipboard?.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        }}
        sx={{ p: 0.25, color: tokens.textMuted }}
      >
        {done ? (
          <CheckIcon sx={{ fontSize: 14 }} />
        ) : (
          <ContentCopyIcon sx={{ fontSize: 14 }} />
        )}
      </IconButton>
    </Tooltip>
  );
}

/* ----------------------------------------------------------- key / value */

export interface KV {
  k: string;
  v: ReactNode;
  mono?: boolean;
  wide?: boolean; // spans both columns of a two-column grid
}

export function KVGrid({
  rows,
  columns = 1,
  keyWidth = 132,
  monoKeys = false,
}: {
  rows: KV[];
  columns?: 1 | 2;
  keyWidth?: number;
  monoKeys?: boolean;
}) {
  const { tokens } = useProto();
  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: "grid",
        gridTemplateColumns:
          columns === 2 ? `repeat(2, ${keyWidth}px 1fr)` : `${keyWidth}px 1fr`,
        border: `1px solid ${tokens.border}`,
        borderRadius: "6px",
        overflow: "hidden",
        "& dt, & dd": {
          m: 0,
          px: 1.25,
          py: 0.75,
          borderBottom: `1px solid ${tokens.border}`,
          fontSize: 12.5,
          minWidth: 0,
        },
        "& dt": {
          color: tokens.textMuted,
          bgcolor: tokens.sunken,
          overflowWrap: "anywhere",
          fontFamily: monoKeys ? monoFont : undefined,
          fontSize: monoKeys ? "12px !important" : undefined,
        },
        "& dd": { color: tokens.text, overflowWrap: "anywhere" },
        // the last row has no bottom border (the grid's own border is there)
        "& > div:last-of-type > *": { borderBottom: 0 },
      }}
    >
      {rows.map((r) => (
        <Box key={r.k} sx={{ display: "contents" }}>
          <Box component="dt">{r.k}</Box>
          <Box
            component="dd"
            sx={{
              fontFamily: r.mono ? monoFont : undefined,
              fontSize: r.mono ? "12px !important" : undefined,
              gridColumn: r.wide && columns === 2 ? "span 3" : undefined,
            }}
          >
            {r.v}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/* ------------------------------------------------------------ code block */

const jsonToken =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

// A light JSON colouring: keys muted, numbers and literals in the accent,
// strings in the text colour. Anything that isn't JSON shows as is.
function highlight(text: string, tokens: ReturnType<typeof useProto>["tokens"]) {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  const re = new RegExp(jsonToken.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const idx = m.index;
    if (idx > last) out.push(text.slice(last, idx));
    const t = m[0];
    const color = t.startsWith('"')
      ? t.trimEnd().endsWith(":")
        ? tokens.textMuted
        : tokens.text
      : tokens.accent;
    out.push(
      <span key={i++} style={{ color }}>
        {t}
      </span>
    );
    last = idx + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function isJson(s: string) {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
}

// looseFormat indents JSON-like text even when it isn't valid JSON: the API
// truncates long payloads and results (they end in "…"), and those should
// still read as structure. Returns null for text that doesn't start like JSON.
export function looseFormat(src: string): string | null {
  const t = src.trim();
  if (!(t.startsWith("{") || t.startsWith("["))) return null;
  let out = "";
  let indent = 0;
  let inStr = false;
  let esc = false;
  const nl = () => "\n" + "  ".repeat(Math.max(indent, 0));
  for (let i = 0; i < t.length; i++) {
    const ch = t.charAt(i);
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
    } else if (ch === "{" || ch === "[") {
      const next = t.charAt(i + 1);
      if (next === "}" || next === "]") {
        out += ch + next;
        i++;
      } else {
        indent++;
        out += ch + nl();
      }
    } else if (ch === "}" || ch === "]") {
      indent--;
      out += nl() + ch;
    } else if (ch === ",") {
      out += "," + nl();
    } else if (ch === ":") {
      out += ": ";
    } else if (!/\s/.test(ch)) {
      out += ch;
    }
  }
  return out;
}

export function CodeBlock({
  text,
  maxHeight,
  tone = "plain",
}: {
  text: string;
  maxHeight?: number | string;
  tone?: "plain" | "error";
}) {
  const { tokens } = useProto();
  const formatted =
    tone !== "plain"
      ? null
      : isJson(text)
        ? JSON.stringify(JSON.parse(text), null, 2)
        : looseFormat(text);
  return (
    <Box sx={{ position: "relative" }}>
      <Box sx={{ position: "absolute", top: 4, right: 4 }}>
        <CopyButton text={text} />
      </Box>
      <Box
        component="pre"
        sx={{
          m: 0,
          p: 1.25,
          pr: 4,
          maxHeight,
          overflow: "auto",
          fontFamily: monoFont,
          fontSize: 12,
          lineHeight: 1.6,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          color: tokens.text,
          bgcolor: tokens.sunken,
          border: `1px solid ${tokens.border}`,
          borderLeft:
            tone === "error"
              ? (t) => `3px solid ${t.palette.error.main}`
              : `1px solid ${tokens.border}`,
          borderRadius: "6px",
        }}
      >
        {formatted !== null ? highlight(formatted, tokens) : text}
      </Box>
    </Box>
  );
}

/* ------------------------------------------------------- shared helpers */

// useParamSetter patches the query string in place (replace, so selecting
// rows doesn't fill the history), keeping every other param.
export function useParamSetter() {
  const [params, setParams] = useSearchParams();
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };
  return [params, set] as const;
}

// ListItem is a selectable row of a master list: accent left border when
// it's the one the right pane shows.
export function ListItem({
  selected,
  onClick,
  children,
  sx,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  sx?: Sx;
}) {
  const { tokens } = useProto();
  return (
    <ButtonBase
      onClick={onClick}
      sx={merge(
        {
          width: "100%",
          display: "block",
          textAlign: "left",
          py: 1,
          pr: 1.5,
          pl: "9px",
          borderBottom: `1px solid ${tokens.border}`,
          borderLeft: `3px solid ${selected ? tokens.accent : "transparent"}`,
          bgcolor: selected ? tokens.sunken : "transparent",
          "&:hover": { bgcolor: tokens.sunken },
        },
        sx
      )}
    >
      {children}
    </ButtonBase>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  mono = false,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  mono?: boolean;
}) {
  const { tokens } = useProto();
  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={value}
      onChange={(_, v) => v !== null && onChange(v as T)}
      sx={{
        "& .MuiToggleButton-root": {
          py: 0.25,
          px: 1.25,
          fontSize: 12,
          fontFamily: mono ? monoFont : undefined,
          textTransform: "none",
          borderColor: tokens.border,
          color: tokens.textMuted,
        },
        "& .Mui-selected": {
          color: `${tokens.text} !important`,
          bgcolor: `${tokens.sunken} !important`,
          fontWeight: 600,
        },
      }}
    >
      {options.map((o) => (
        <ToggleButton key={String(o.value)} value={o.value}>
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

// Figures is a bordered strip of label-over-value cells.
export function Figures({ items }: { items: { label: string; value: ReactNode }[] }) {
  const { tokens } = useProto();
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
        border: `1px solid ${tokens.border}`,
        borderRadius: "6px",
        "& > div + div": { borderLeft: `1px solid ${tokens.border}` },
      }}
    >
      {items.map((f) => (
        <Box key={f.label} sx={{ px: 1.5, py: 1.25, minWidth: 0 }}>
          <Box sx={{ fontSize: 12, color: tokens.textMuted }}>{f.label}</Box>
          <Box
            sx={{
              fontFamily: monoFont,
              fontSize: 15,
              fontWeight: 500,
              mt: 0.25,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {f.value}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export function Section({
  title,
  aside,
  children,
  sx,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  sx?: Sx;
}) {
  const { tokens } = useProto();
  return (
    <Box component="section" sx={sx}>
      <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, mb: 0.75 }}>
        <Label>{title}</Label>
        {aside && <Box sx={{ fontSize: 12, color: tokens.textMuted }}>{aside}</Box>}
      </Box>
      {children}
    </Box>
  );
}

// "2026-12-09 11:37:03" in local time.
export function absTime(ts: string | number): string {
  const d = typeof ts === "number" ? new Date(ts * 1000) : new Date(ts);
  return isNaN(d.getTime()) ? String(ts) : d.toLocaleString("sv-SE");
}

// PROTOTYPE (#29), throwaway: variant C ("Flow"), small pieces its screens share.
import { ReactNode } from "react";
import Box from "@mui/material/Box";
import { SxProps, Theme } from "@mui/material/styles";
import { monoFont, useConfirm, useProto, useStubAction } from "../../shared";

// The one column every screen lives in.
export const COLUMN = 1100;

export function Column({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return (
    <Box
      sx={[
        { maxWidth: COLUMN, mx: "auto", px: 3, pt: 3, pb: 14 },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}

// A quiet section label: small caps-ish muted text with a hairline after it.
export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1.25, mt: 4 }}>
      <Box
        sx={{
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          color: "text.secondary",
          whiteSpace: "nowrap",
        }}
      >
        {children}
      </Box>
      <Box sx={{ flex: 1, height: "1px", bgcolor: "divider" }} />
      {right}
    </Box>
  );
}

export function fmtNum(n: number): string {
  return n.toLocaleString("en-US");
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function fmtPct(num: number, den: number): string {
  if (den === 0) return "0%";
  const p = (num / den) * 100;
  return `${p < 10 ? p.toFixed(1) : p.toFixed(0)}%`;
}

// An absolute timestamp, short: "Dec 9, 08:37:03".
export function fmtTime(ts: string): string {
  const d = new Date(ts);
  if (!ts || isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function hasTime(ts: string | undefined): ts is string {
  return !!ts && ts !== "0001-01-01T00:00:00Z" && !isNaN(Date.parse(ts));
}

// A small pill: neutral, bordered.
export function Pill({
  children,
  sx,
}: {
  children: ReactNode;
  sx?: SxProps<Theme>;
}) {
  return (
    <Box
      component="span"
      sx={[
        {
          display: "inline-flex",
          alignItems: "center",
          gap: 0.5,
          height: 20,
          px: 0.875,
          borderRadius: "4px",
          border: 1,
          borderColor: "divider",
          color: "text.secondary",
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: "0.03em",
          textTransform: "uppercase",
          whiteSpace: "nowrap",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}

// A mono code block for payloads, results and errors.
export function CodeBlock({
  children,
  maxHeight = 360,
  tone,
}: {
  children: ReactNode;
  maxHeight?: number;
  tone?: { bg: string; border: string; fg: string };
}) {
  const { tokens } = useProto();
  return (
    <Box
      component="pre"
      sx={{
        m: 0,
        p: 1.75,
        fontFamily: monoFont,
        fontSize: 12,
        lineHeight: 1.65,
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
        overflow: "auto",
        maxHeight,
        borderRadius: "6px",
        border: 1,
        borderColor: tone ? tone.border : "divider",
        bgcolor: tone ? tone.bg : tokens.sunken,
        color: tone ? tone.fg : "text.primary",
      }}
    >
      {children}
    </Box>
  );
}

// A destructive stub: asks first (the variant's ConfirmDialog), then says
// what it would have done.
export function useDestructive() {
  const confirm = useConfirm();
  const stub = useStubAction();
  return (label: string, title: string, body: ReactNode, confirmLabel = "Delete") =>
    async () => {
      if (await confirm({ title, body, confirmLabel, destructive: true })) stub(label)();
    };
}

// A page's title and its one-line summary, the way every Flow page opens.
export function PageTitle({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <Box sx={{ mb: 1 }}>
      <Box component="h1" sx={{ m: 0, fontSize: 20, fontWeight: 600, letterSpacing: "-0.01em" }}>
        {title}
      </Box>
      {children && (
        <Box sx={{ mt: 0.5, fontSize: 14, color: "text.secondary", lineHeight: 1.6 }}>{children}</Box>
      )}
    </Box>
  );
}

// A number inside running text.
export function Num({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <Box component="span" sx={{ fontFamily: monoFont, fontWeight: 600, color: color ?? "text.primary" }}>
      {children}
    </Box>
  );
}

export const Dot = () => (
  <Box component="span" sx={{ color: "text.disabled", px: 1 }}>
    ·
  </Box>
);

// A small segmented control (time ranges, settings choices).
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  mono = true,
}: {
  options: { value: T; label: ReactNode }[];
  value: T | undefined;
  onChange: (v: T) => void;
  mono?: boolean;
}) {
  const { tokens } = useProto();
  return (
    <Box
      role="radiogroup"
      sx={{
        display: "inline-flex",
        border: 1,
        borderColor: "divider",
        borderRadius: "5px",
        overflow: "hidden",
        bgcolor: "background.paper",
      }}
    >
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <Box
            key={String(o.value)}
            component="button"
            role="radio"
            aria-checked={sel}
            onClick={() => onChange(o.value)}
            sx={{
              border: 0,
              px: 1.25,
              height: 26,
              fontFamily: mono ? monoFont : "inherit",
              fontSize: mono ? 11.5 : 12.5,
              cursor: "pointer",
              bgcolor: sel ? tokens.sunken : "transparent",
              color: sel ? "text.primary" : "text.secondary",
              fontWeight: sel ? 600 : 400,
              boxShadow: sel ? `inset 0 -2px 0 ${tokens.accent}` : "none",
              "& + &": { borderLeft: 1, borderColor: "divider" },
              "&:hover": { color: "text.primary" },
            }}
          >
            {o.label}
          </Box>
        );
      })}
    </Box>
  );
}

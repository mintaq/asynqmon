/// <reference types="vite/client" />
// PROTOTYPE (#29), throwaway: the floating bar that flips between variants
// (←/→ keys too) and between light and dark. Styled on its own, outside any
// theme, so it never reads as part of the design being judged. Dev only.
import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { VariantKey, variantKeys } from "./shared";
import { variantNames } from "./variants";

// Hidden in production builds, so a stray merge can never ship it.
export const prototypeEnabled = import.meta.env.DEV;

export function currentVariant(params: URLSearchParams): VariantKey {
  const v = params.get("variant");
  return (variantKeys as readonly string[]).includes(v ?? "")
    ? (v as VariantKey)
    : "0";
}

export function currentMode(params: URLSearchParams): "light" | "dark" {
  return params.get("mode") === "dark" ? "dark" : "light";
}

export default function PrototypeSwitcher() {
  const [params, setParams] = useSearchParams();
  const variant = currentVariant(params);
  const mode = currentMode(params);

  const go = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) next.set(k, v);
    setParams(next, { replace: true });
  };
  const step = (delta: number) => {
    const i = variantKeys.indexOf(variant);
    const n = variantKeys.length;
    go({ variant: variantKeys[(i + delta + n) % n], mode });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.isContentEditable)
      )
        return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const btn: React.CSSProperties = {
    all: "unset",
    cursor: "pointer",
    padding: "4px 10px",
    borderRadius: 999,
    color: "#fde047",
    fontWeight: 700,
  };
  return (
    <div
      style={{
        position: "fixed",
        left: "50%",
        bottom: 16,
        transform: "translateX(-50%)",
        zIndex: 99999,
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: 4,
        borderRadius: 999,
        background: "#000",
        color: "#fff",
        font: "600 12px/1.2 ui-monospace, Menlo, monospace",
        boxShadow: "0 0 0 2px #fde047, 0 8px 24px rgba(0,0,0,.4)",
        userSelect: "none",
      }}
    >
      <button style={btn} onClick={() => step(-1)} aria-label="Previous variant">
        ←
      </button>
      <span style={{ minWidth: 220, textAlign: "center" }}>
        PROTOTYPE · {variant} ({variantNames[variant]})
      </span>
      <button style={btn} onClick={() => step(1)} aria-label="Next variant">
        →
      </button>
      <button
        style={{ ...btn, color: "#fff", border: "1px solid #555" }}
        onClick={() => go({ mode: mode === "light" ? "dark" : "light", variant })}
        title={variant === "0" ? "The current UI follows Settings" : undefined}
      >
        {mode === "light" ? "☀ light" : "☾ dark"}
      </button>
    </div>
  );
}

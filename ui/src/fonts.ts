// Self-hosted Inter Variable (text) and JetBrains Mono Variable (IDs, queue
// names, payloads, numbers), bundled with the UI: no request leaves the origin.
//
// The @font-face rules are injected from JS rather than imported from
// @fontsource's CSS, which would also ship the subsets this UI never renders
// (Cyrillic, Greek). Font files imported here resolve relative to the JS
// bundle (see vite.config.mts), so they load under any root path.
//
// One variable woff2 file per family and subset covers every weight. Other
// scripts fall back to the next fonts in the stack (tokens.typography).
import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
import interLatinExt from "@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2";
import interVietnamese from "@fontsource-variable/inter/files/inter-vietnamese-wght-normal.woff2";
import monoLatin from "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2";
import monoLatinExt from "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-ext-wght-normal.woff2";
import monoVietnamese from "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-vietnamese-wght-normal.woff2";

// unicode-range values copied from @fontsource-variable's CSS (the same for
// both families), from the narrowest range to the broadest, in its order.
const ranges = {
  vietnamese:
    "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB",
  latinExt:
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  latin:
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
};

interface Family {
  name: string;
  weights: string; // the wght axis range
  files: Record<keyof typeof ranges, string>;
}

const families: Family[] = [
  {
    name: "Inter Variable",
    weights: "100 900",
    files: {
      vietnamese: interVietnamese,
      latinExt: interLatinExt,
      latin: interLatin,
    },
  },
  {
    name: "JetBrains Mono Variable",
    weights: "100 800",
    files: {
      vietnamese: monoVietnamese,
      latinExt: monoLatinExt,
      latin: monoLatin,
    },
  },
];

const fontFaces = families.flatMap(({ name, weights, files }) =>
  (Object.keys(ranges) as (keyof typeof ranges)[]).map(
    (subset) => `@font-face {
  font-family: "${name}";
  font-style: normal;
  font-display: swap;
  font-weight: ${weights};
  src: url(${files[subset]}) format("woff2-variations");
  unicode-range: ${ranges[subset]};
}`
  )
);

const style = document.createElement("style");
style.setAttribute("data-fonts", "inter jetbrains-mono");
style.textContent = fontFaces.join("\n");
document.head.appendChild(style);

export {};

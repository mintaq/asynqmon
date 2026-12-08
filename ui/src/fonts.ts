// Self-hosted Roboto, bundled with the UI instead of loaded from Google Fonts.
//
// The @font-face rules are injected from JS rather than imported as CSS:
// webpack would write the font URLs into a separate CSS file with the
// "/[[.RootPath]]/" placeholder baked in, and the server does not template
// CSS. Font files imported here resolve against the runtime public path set
// in ./publicPath instead.
//
// Only the subsets this UI realistically renders are shipped. Other scripts
// fall back to the next fonts in MUI's stack (Helvetica, Arial).
import "./publicPath";
import latin300 from "@fontsource/roboto/files/roboto-latin-300-normal.woff2";
import latin400 from "@fontsource/roboto/files/roboto-latin-400-normal.woff2";
import latin500 from "@fontsource/roboto/files/roboto-latin-500-normal.woff2";
import latin700 from "@fontsource/roboto/files/roboto-latin-700-normal.woff2";
import latinExt300 from "@fontsource/roboto/files/roboto-latin-ext-300-normal.woff2";
import latinExt400 from "@fontsource/roboto/files/roboto-latin-ext-400-normal.woff2";
import latinExt500 from "@fontsource/roboto/files/roboto-latin-ext-500-normal.woff2";
import latinExt700 from "@fontsource/roboto/files/roboto-latin-ext-700-normal.woff2";
import vietnamese300 from "@fontsource/roboto/files/roboto-vietnamese-300-normal.woff2";
import vietnamese400 from "@fontsource/roboto/files/roboto-vietnamese-400-normal.woff2";
import vietnamese500 from "@fontsource/roboto/files/roboto-vietnamese-500-normal.woff2";
import vietnamese700 from "@fontsource/roboto/files/roboto-vietnamese-700-normal.woff2";

interface Subset {
  // unicode-range values copied from @fontsource/roboto's CSS.
  unicodeRange: string;
  files: Record<number, string>; // font-weight -> URL
}

// Listed from the narrowest to the broadest range, in the same order as
// @fontsource/roboto's CSS.
const subsets: Subset[] = [
  {
    unicodeRange:
      "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB",
    files: {
      300: vietnamese300,
      400: vietnamese400,
      500: vietnamese500,
      700: vietnamese700,
    },
  },
  {
    unicodeRange:
      "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
    files: {
      300: latinExt300,
      400: latinExt400,
      500: latinExt500,
      700: latinExt700,
    },
  },
  {
    unicodeRange:
      "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
    files: {
      300: latin300,
      400: latin400,
      500: latin500,
      700: latin700,
    },
  },
];

const fontFaces = subsets.flatMap(({ unicodeRange, files }) =>
  Object.entries(files).map(
    ([weight, url]) => `@font-face {
  font-family: "Roboto";
  font-style: normal;
  font-display: swap;
  font-weight: ${weight};
  src: url(${url}) format("woff2");
  unicode-range: ${unicodeRange};
}`
  )
);

const style = document.createElement("style");
style.setAttribute("data-fonts", "roboto");
style.textContent = fontFaces.join("\n");
document.head.appendChild(style);

export {};

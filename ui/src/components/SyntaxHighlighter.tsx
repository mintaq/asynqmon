import { CSSProperties, useMemo } from "react";
import { Theme, useTheme } from "@mui/material/styles";
import { Light as ReactSyntaxHighlighter } from "react-syntax-highlighter";
import json from "react-syntax-highlighter/dist/esm/languages/hljs/json";

interface Props {
  // "json" is highlighted; any other language is shown as plain text.
  language: string;
  children: string;
  customStyle?: CSSProperties;
  // Wrap long lines instead of scrolling sideways.
  wrapLongLines?: boolean;
}

ReactSyntaxHighlighter.registerLanguage("json", json);

// The highlight.js style, from the theme's tokens: mono text on the sunken
// background, keys in the text colour, strings and numbers in two state hues
// (their chip text colour, which reads at AA on the sunken background in
// both modes).
function codeStyle(theme: Theme): Record<string, CSSProperties> {
  const { palette, typography } = theme;
  return {
    hljs: {
      display: "block",
      overflowX: "auto",
      padding: "0.5em",
      color: palette.text.primary,
      background: palette.background.sunken,
      fontFamily: typography.mono.fontFamily,
      fontSize: typography.mono.fontSize,
      lineHeight: 1.6,
    },
    "hljs-attr": { color: palette.text.primary },
    "hljs-string": { color: palette.taskStates.completed.fg },
    "hljs-number": { color: palette.taskStates.active.fg },
    "hljs-literal": { color: palette.taskStates.active.fg },
  };
}

// Theme aware syntax-highlighter component.
export default function SyntaxHighlighter(props: Props) {
  const theme = useTheme();
  const style = useMemo(() => codeStyle(theme), [theme]);
  return (
    <ReactSyntaxHighlighter
      language={props.language}
      style={style}
      customStyle={props.customStyle}
      wrapLongLines={props.wrapLongLines}
    >
      {props.children}
    </ReactSyntaxHighlighter>
  );
}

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
// background, in neutral colours only (task-state hues are for state data):
// keys in the text colour, strings in the link colour (accentText), numbers,
// true, false and null in textMuted.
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
    "hljs-string": { color: palette.primary.main },
    "hljs-number": { color: palette.text.secondary },
    "hljs-literal": { color: palette.text.secondary },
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

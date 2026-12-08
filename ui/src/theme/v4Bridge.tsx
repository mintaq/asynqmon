// Bridge that lets MUI v4 (@material-ui/*) run inside the new MUI's tree.
// Delete this file, and its one use in App.tsx, when MUI v4 is removed (#17).
import React from "react";
import {
  createGenerateClassName,
  createTheme,
  StylesProvider,
  Theme,
  ThemeOptions,
  ThemeProvider,
} from "@material-ui/core/styles";
import { ThemeMode, tokens } from "./tokens";

// The same tokens as the new theme (./index.ts), in v4's option shape.
export function v4ThemeOptions(mode: ThemeMode): ThemeOptions {
  const { palette } = tokens;
  return {
    palette: {
      type: mode,
      primary: { main: palette.primary },
      secondary: { main: palette.secondary },
      error: palette.error,
      warning: palette.warning,
      info: palette.info,
      success: palette.success,
      grey: palette.grey,
      background: palette.modes[mode].background,
      text: palette.modes[mode].text,
    },
    typography: tokens.typography,
    spacing: tokens.spacing,
    shape: tokens.shape,
    breakpoints: { values: tokens.breakpoints },
  };
}

export function createV4Theme(mode: ThemeMode): Theme {
  return createTheme(v4ThemeOptions(mode));
}

// Both MUI versions put global class names such as "MuiButton-root" and
// "MuiPaper-root" on their elements, and v4's JSS emits CSS rules for them, so
// v4's styles would also hit new MUI components. The seed prefixes v4's class
// names ("v4-MuiButton-root"). State classes such as "Mui-selected" keep their
// name but v4 only styles them together with its own prefixed class.
const generateClassName = createGenerateClassName({ seed: "v4" });

interface Props {
  mode: ThemeMode;
  children: React.ReactNode;
}

export function V4Bridge({ mode, children }: Props) {
  const theme = React.useMemo(() => createV4Theme(mode), [mode]);
  return (
    <StylesProvider generateClassName={generateClassName}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </StylesProvider>
  );
}

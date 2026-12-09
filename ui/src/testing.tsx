// Test helpers shared by the *.test.tsx files. Imported by tests only, so
// nothing here is bundled.
import { ReactElement } from "react";
import { render } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter } from "react-router";
import { createAppTheme } from "./theme";
import { ThemeMode } from "./theme/tokens";

// renderWithTheme renders ui inside the app's theme (light unless asked)
// and a router, for components that use either.
export function renderWithTheme(
  ui: ReactElement,
  { mode = "light" }: { mode?: ThemeMode } = {}
) {
  return render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <MemoryRouter>{ui}</MemoryRouter>
    </ThemeProvider>
  );
}

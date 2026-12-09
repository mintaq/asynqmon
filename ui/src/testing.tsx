// Test helpers shared by the *.test.tsx files. Imported by tests only, so
// nothing here is bundled.
import { ReactElement, ReactNode } from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter } from "react-router";
import { NotificationsProvider } from "./notifications";
import { SettingsProvider } from "./settings";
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

interface ViewOptions {
  // The query client; a fresh one with retries off by default. Pass the
  // app's shared queryClient (cleared in beforeEach) when the code under
  // test calls invalidateQueue, which works on it.
  client?: QueryClient;
  url?: string; // the router's starting URL
  notifications?: boolean; // add NotificationsProvider, to see snackbars
}

// renderView renders a screen with the providers the app gives it: a query
// client, SettingsProvider (reading localStorage), the light theme, the
// snackbar if asked (inside the theme, as in App.tsx) and a router at url.
export function renderView(
  ui: ReactNode,
  {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    url = "/",
    notifications = false,
  }: ViewOptions = {}
) {
  const routed = <MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>;
  const result = render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <ThemeProvider theme={createAppTheme("light")}>
          {notifications ? (
            <NotificationsProvider>{routed}</NotificationsProvider>
          ) : (
            routed
          )}
        </ThemeProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
  return { ...result, client };
}

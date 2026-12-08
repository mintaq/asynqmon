import "./fonts";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import store from "./store";
import { queryClient } from "./queryClient";
import parseFlagsUnderWindow from "./parseFlags";
import { canonicalizeRootURL } from "./paths";
import { SettingsProvider } from "./settings";

parseFlagsUnderWindow();
canonicalizeRootURL(window.ROOT_PATH);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <SettingsProvider>
          <App />
        </SettingsProvider>
      </Provider>
    </QueryClientProvider>
  </StrictMode>
);

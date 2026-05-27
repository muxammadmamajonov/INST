import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./index.css";
import { initTelegram, isTelegram, requestBrowserFullscreen } from "./lib/telegram";

initTelegram();

// PC / mobile-web (non-Telegram): trigger browser fullscreen on the first
// user gesture. Browsers refuse programmatic fullscreen without a gesture,
// so we attach a one-shot pointerdown listener instead of calling on load.
if (!isTelegram() && !window.matchMedia("(display-mode: fullscreen)").matches) {
  const once = () => { void requestBrowserFullscreen(); };
  window.addEventListener("pointerdown", once, { once: true });
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

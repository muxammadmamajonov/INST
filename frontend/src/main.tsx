import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './i18n';
import './styles/globals.css';

// Canonical-domain redirect: the Cloudflare Pages preview host (*.pages.dev)
// forwards visitors to the real domain, preserving the path.
if (typeof window !== 'undefined' && window.location.hostname.endsWith('.pages.dev')) {
  window.location.replace(`https://muddato.uz${window.location.pathname}${window.location.search}${window.location.hash}`);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // No automatic retries — every failure should surface to the user once,
      // not cascade through 2-3 attempts that each fire the interceptor.
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      staleTime: 60_000,
    },
    mutations: { retry: false },
  },
});

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('#root not found');

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

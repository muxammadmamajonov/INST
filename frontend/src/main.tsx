import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { queryClient } from './lib/queryClient';
import { initSentry } from './lib/sentry';
import './i18n';
import './styles/globals.css';

initSentry(); // (#159) DSN-gated; inert without VITE_SENTRY_DSN

// Canonical-domain redirect: the Cloudflare Pages preview host (*.pages.dev)
// forwards visitors to the real domain, preserving the path.
if (typeof window !== 'undefined' && window.location.hostname.endsWith('.pages.dev')) {
  window.location.replace(`https://muddato.uz${window.location.pathname}${window.location.search}${window.location.hash}`);
}

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('#root not found');

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);

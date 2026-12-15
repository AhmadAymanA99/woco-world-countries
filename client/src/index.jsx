import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from './i18n/config';
import './index.css';
import App from './App';
import { reloadOnceForNewVersion } from './utils/lazyWithReload';
import { urlLanguage, pathFor, preferredLanguage } from './utils/langPath';

// Vite fires this when a page's code or CSS from an older deploy can't be preloaded:
// reload once to get the current version instead of failing.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForNewVersion()) event.preventDefault();
});

// Someone who chose Arabic (or whose browser is in Arabic, on a first visit) and opens an
// English address is moved to the Arabic one. An /ar address is always shown in Arabic.
const { pathname, search, hash } = window.location;
const pageLanguage = urlLanguage(pathname);
if (pageLanguage === 'en' && preferredLanguage() === 'ar') {
  window.location.replace(pathFor('ar', pathname) + search + hash);
}

// Set initial lang attribute
document.documentElement.setAttribute('lang', i18n.language === 'ar' ? 'ar' : 'en');
document.documentElement.setAttribute('dir', i18n.language === 'ar' ? 'rtl' : 'ltr');
i18n.on('languageChanged', (lng) => {
  document.documentElement.setAttribute('lang', lng === 'ar' ? 'ar' : 'en');
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Don't retry client errors (401/403/404...); retry network and 5xx errors twice.
      retry: (failureCount, error) => {
        const status = error?.response?.status;
        if (status && status < 500) return false;
        return failureCount < 2;
      },
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10000),
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      staleTime: 60 * 1000,
      gcTime: 5 * 60 * 1000,
    },
  },
});

// Server responses are localized, so mark everything stale and refetch when the language changes.
i18n.on('languageChanged', () => {
  queryClient.invalidateQueries();
});

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Under /ar, every link in the app stays in the Arabic version. */}
      <BrowserRouter basename={pageLanguage === 'ar' ? '/ar' : undefined}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
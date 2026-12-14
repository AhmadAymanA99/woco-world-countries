import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from './i18n/config';
import './index.css';
import App from './App';

// Set initial lang attribute
document.documentElement.setAttribute('lang', i18n.language === 'ar' ? 'ar' : 'en');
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
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
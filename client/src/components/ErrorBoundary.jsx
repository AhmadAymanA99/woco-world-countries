import React from 'react';
import { RotateCw } from 'lucide-react';
import i18n from '../i18n/config';
import { isChunkLoadError, reloadOnceForNewVersion } from '../utils/lazyWithReload';

/** Shows a recoverable message instead of a blank page when a page crashes while rendering. */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info?.componentStack);
    if (isChunkLoadError(error)) reloadOnceForNewVersion();
  }

  render() {
    if (!this.state.error) return this.props.children;
    const t = i18n.t.bind(i18n);
    return (
      <div className="mx-auto max-w-md py-24 text-center" role="alert">
        <h1 className="text-3xl text-gray-900 dark:text-white">{t('errors.pageCrashTitle')}</h1>
        <p className="mt-3 text-gray-600 dark:text-gray-400">{t('errors.pageCrashDesc')}</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary mt-8">
          <RotateCw className="h-4 w-4" />
          {t('errors.reload')}
        </button>
      </div>
    );
  }
}

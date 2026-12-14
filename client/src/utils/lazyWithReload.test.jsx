import React, { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import lazyWithReload, { isChunkLoadError } from './lazyWithReload';
import ErrorBoundary from '../components/ErrorBoundary';

describe('lazyWithReload', () => {
  let reload;
  beforeEach(() => {
    sessionStorage.clear();
    reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('recognises chunk load errors', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/Community-abc.js'))).toBe(true);
    expect(isChunkLoadError(new Error('x is undefined'))).toBe(false);
  });

  it('reloads once when a page file from an old deploy is missing', async () => {
    const Page = lazyWithReload(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));
    render(<Suspense fallback={<p>loading</p>}><Page /></Suspense>);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.getByText('loading')).toBeInTheDocument();
  });

  it('shows the error screen instead of a blank page if reloading did not help', async () => {
    sessionStorage.setItem('woco-chunk-reload', '1'); // already reloaded once
    const Page = lazyWithReload(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));
    render(<ErrorBoundary><Suspense fallback={null}><Page /></Suspense></ErrorBoundary>);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });
});

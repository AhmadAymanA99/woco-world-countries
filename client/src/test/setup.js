import '@testing-library/jest-dom/vitest';

// Browser shims for jsdom tests (this file also runs for the Node-environment API tests).
if (typeof window !== 'undefined') {
  // jsdom lacks matchMedia (used by ThemeContext).
  window.matchMedia ??= (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  });
  window.scrollTo = () => {};
}

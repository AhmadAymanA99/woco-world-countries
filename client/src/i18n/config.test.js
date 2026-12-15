import i18n, { loadLanguage } from './config';

// English ships in the main bundle; Arabic is a separate file loaded on demand.
describe('i18n languages', () => {
  it('has English ready without loading anything', () => {
    expect(i18n.hasResourceBundle('en', 'translation')).toBe(true);
    expect(i18n.getFixedT('en')('nav.home')).toBe('Home');
  });

  it('loads Arabic on demand, once', async () => {
    expect(i18n.hasResourceBundle('ar', 'translation')).toBe(false);
    await loadLanguage('ar');
    expect(i18n.getFixedT('ar')('nav.home')).toBe('الرئيسية');
    const bundle = i18n.getResourceBundle('ar', 'translation');
    await loadLanguage('ar');
    expect(i18n.getResourceBundle('ar', 'translation')).toBe(bundle);
  });

  it('treats English and unknown languages as already loaded', async () => {
    await expect(loadLanguage('en')).resolves.toBeUndefined();
    await expect(loadLanguage('fr')).resolves.toBeUndefined();
  });
});

// Real start-up on an Arabic address: i18next starts before the Arabic file is loaded.
describe('starting on an /ar address', () => {
  it('ends up right-to-left once Arabic is loaded', async () => {
    vi.resetModules();
    window.history.pushState({}, '', '/ar/countries/peru');
    try {
      const { default: fresh, loadLanguage: load } = await import('./config');
      expect(fresh.language).toBe('ar');
      await load('ar');
      expect(fresh.t('nav.home')).toBe('الرئيسية');
      expect(fresh.dir()).toBe('rtl');
      expect(fresh.resolvedLanguage).toBe('ar');
    } finally {
      window.history.pushState({}, '', '/');
    }
  });
});

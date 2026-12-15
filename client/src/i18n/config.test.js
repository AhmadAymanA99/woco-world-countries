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

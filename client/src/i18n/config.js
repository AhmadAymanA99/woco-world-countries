import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enTranslation from '../locales/en/translation.json';
import { urlLanguage } from '../utils/langPath';

// The address decides the language: /ar/… is Arabic, everything else English (see utils/langPath.js).
// A page load only ever shows one language (switching language loads the other address),
// so English, the default, is in the main bundle and Arabic is a separate file fetched only
// on Arabic pages. index.jsx waits for loadLanguage() before the first render.
i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: enTranslation },
    },
    lng: typeof window === 'undefined' ? 'en' : urlLanguage(window.location.pathname),
    fallbackLng: 'en',
    useSuspense: false,
    interpolation: {
      escapeValue: false,
    },
  });

const loaders = {
  ar: () => import('../locales/ar/translation.json'),
};

/** Makes sure a language's messages are loaded (English always is). */
export async function loadLanguage(lang) {
  if (!loaders[lang] || i18n.hasResourceBundle(lang, 'translation')) return;
  const { default: messages } = await loaders[lang]();
  i18n.addResourceBundle(lang, 'translation', messages);
  // i18next started before these messages existed, so it settled on English as the
  // resolved language, and i18n.dir() (the page's text direction) said 'ltr'. Resolve again.
  if (i18n.language === lang) await i18n.changeLanguage(lang);
}

export default i18n;

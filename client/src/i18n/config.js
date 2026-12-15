import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enTranslation from '../locales/en/translation.json';
import arTranslation from '../locales/ar/translation.json';
import { urlLanguage } from '../utils/langPath';

// The address decides the language: /ar/… is Arabic, everything else English (see utils/langPath.js).
i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: enTranslation },
      ar: { translation: arTranslation },
    },
    lng: typeof window === 'undefined' ? 'en' : urlLanguage(window.location.pathname),
    fallbackLng: 'en',
    useSuspense: false,
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;

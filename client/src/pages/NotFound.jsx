import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Compass } from 'lucide-react';
import { SEO } from '../components/SEO';

/** Any address the app doesn't know. The server answers these with a 404 status too. */
const NotFound = () => {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <SEO title={t('notFound.title')} description={t('notFound.description')} />
      <Compass className="mx-auto mb-5 h-14 w-14 text-primary-500" aria-hidden="true" />
      <p className="eyebrow mb-2">404</p>
      <h1 className="text-4xl text-gray-900 dark:text-white">{t('notFound.title')}</h1>
      <p className="mt-3 text-lg text-gray-600 dark:text-gray-400">{t('notFound.description')}</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link to="/countries" className="btn-primary">{t('notFound.explore')}</Link>
        <Link to="/" className="btn-outline">{t('nav.home')}</Link>
      </div>
    </div>
  );
};

export default NotFound;

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Trophy, Users } from 'lucide-react';
import { socialAPI } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { SEO } from '../components/SEO';
import UserListItem from '../components/UserListItem';
import ErrorDisplay from '../components/ErrorDisplay';
import Skeleton from '../components/Skeleton';

const BOARDS = {
  countries: { label: 'community.mostCountries', value: (u) => u.visitedCount, unit: 'community.countriesCount' },
  continents: { label: 'community.mostContinents', value: (u) => u.continentCount, unit: 'community.continentsCount' },
};

const RowsSkeleton = () => (
  <div className="space-y-4 py-3">
    {[0, 1, 2, 3, 4].map((i) => (
      <div key={i} className="flex items-center gap-3">
        <Skeleton variant="avatar" className="h-8! w-8!" />
        <Skeleton className="w-1/2" />
      </div>
    ))}
  </div>
);

const Leaderboard = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [board, setBoard] = useState('countries');
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['leaderboard', board],
    queryFn: () => socialAPI.getLeaderboard(board, 20),
  });
  const rows = data?.data || [];
  const config = BOARDS[board];

  return (
    <section className="card lg:col-span-2" aria-labelledby="leaderboard-title">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h2 id="leaderboard-title" className="text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <Trophy className="h-5 w-5 text-amber-500" />
          {t('community.leaderboard')}
        </h2>
        <div role="tablist" className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-700 p-1">
          {Object.entries(BOARDS).map(([key, b]) => (
            <button
              key={key}
              role="tab"
              type="button"
              aria-selected={board === key}
              onClick={() => setBoard(key)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                board === key
                  ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
              }`}
            >
              {t(b.label)}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <RowsSkeleton />
      ) : isError ? (
        <ErrorDisplay onRetry={refetch} />
      ) : rows.length === 0 ? (
        <p className="py-10 text-center text-gray-500 dark:text-gray-400">{t('community.empty')}</p>
      ) : (
        <ol className="divide-y divide-gray-200 dark:divide-gray-700">
          {rows.map((row, i) => {
            const isMe = user && String(row._id) === String(user._id || user.id);
            return (
              <UserListItem key={row._id} user={row} rank={i + 1}>
                <span className="font-semibold text-gray-900 dark:text-gray-100 tabular-nums">
                  {t(config.unit, { count: config.value(row) })}
                </span>
                {isMe && (
                  <span className="ms-2 rounded-full bg-primary-100 dark:bg-primary-900/40 px-2 py-0.5 text-xs text-primary-700 dark:text-primary-300">
                    {t('community.you')}
                  </span>
                )}
              </UserListItem>
            );
          })}
        </ol>
      )}
    </section>
  );
};

const Suggestions = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['recommendations', 'users'],
    queryFn: () => socialAPI.getRecommendations('users'),
    enabled: !!user,
  });
  const people = data?.data || [];

  return (
    <section className="card" aria-labelledby="suggestions-title">
      <h2 id="suggestions-title" className="text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2 mb-2">
        <Users className="h-5 w-5 text-primary-600 dark:text-primary-400" />
        {t('community.peopleYouMayKnow')}
      </h2>
      {!user ? (
        <div className="py-6 text-center">
          <p className="text-gray-600 dark:text-gray-400">{t('community.loginToSee')}</p>
          <Link to="/login" className="btn-primary inline-block mt-4">{t('nav.login')}</Link>
        </div>
      ) : isLoading ? (
        <RowsSkeleton />
      ) : isError ? (
        <ErrorDisplay onRetry={refetch} />
      ) : people.length === 0 ? (
        <p className="py-6 text-center text-gray-500 dark:text-gray-400">{t('community.peopleEmpty')}</p>
      ) : (
        <ul className="divide-y divide-gray-200 dark:divide-gray-700">
          {people.map((p) => (
            <UserListItem key={p._id} user={p}>
              {p.commonCountries != null
                ? t('community.inCommon', { count: p.commonCountries })
                : t('community.countriesCount', { count: p.visitedCount ?? p.totalVisited ?? 0 })}
            </UserListItem>
          ))}
        </ul>
      )}
    </section>
  );
};

const Community = () => {
  const { t } = useTranslation();
  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <SEO title={`${t('community.title')} | WoCo`} description={t('community.description')} url="/community" />
      <header className="pt-4">
        <h1 className="mb-3 text-4xl text-gray-900 sm:text-5xl dark:text-white">{t('community.title')}</h1>
        <p className="max-w-2xl text-lg text-gray-600 dark:text-gray-400">{t('community.description')}</p>
      </header>
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <Leaderboard />
        <Suggestions />
      </div>
    </div>
  );
};

export default Community;

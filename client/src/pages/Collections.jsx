import React, { useState } from 'react';
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, X, Globe, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { collectionsAPI } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { SEO } from '../components/SEO';
import CollectionForm from '../components/CollectionForm';
import ErrorDisplay from '../components/ErrorDisplay';
import { SkeletonCard } from '../components/Skeleton';

const PAGE_SIZE = 12;

const CollectionCard = ({ collection, showOwner }) => {
  const { t } = useTranslation();
  const countries = collection.countries || [];
  return (
    <Link
      to={`/collections/${collection._id}`}
      className="card hover:shadow-lg dark:hover:shadow-gray-900/50 transition-all group flex flex-col"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
          {collection.name}
        </h3>
        {collection.visibility !== 'public' && (
          <Lock className="h-4 w-4 text-gray-400 shrink-0 mt-1.5" aria-label={t('collections.private')} />
        )}
      </div>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
        {t(`collections.${collection.category || 'custom'}`)} · {t('collections.countriesCount', { count: countries.length })}
        {showOwner && collection.user && (
          <> · {t('collections.by', { name: `${collection.user.firstName} ${collection.user.lastName}` })}</>
        )}
      </p>
      {collection.description && (
        <p className="text-gray-600 dark:text-gray-400 text-sm line-clamp-2 mt-3">{collection.description}</p>
      )}
      {countries.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-4">
          {countries.slice(0, 8).map((country) => (
            <img
              key={country._id}
              src={country.flag}
              alt={country.name}
              title={country.name}
              loading="lazy"
              className="w-8 h-6 object-cover rounded-xs border"
            />
          ))}
          {countries.length > 8 && (
            <span className="text-xs text-gray-500 dark:text-gray-400 self-center">
              {t('collections.moreCountries', { count: countries.length - 8 })}
            </span>
          )}
        </div>
      )}
    </Link>
  );
};

const Grid = ({ children }) => <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">{children}</div>;

const LoadingGrid = () => (
  <Grid>
    {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
  </Grid>
);

const Empty = ({ children }) => (
  <div className="text-center py-12">
    <Globe className="h-12 w-12 mx-auto text-gray-400 dark:text-gray-500 mb-4" />
    {children}
  </div>
);

const ExploreTab = () => {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['collections', 'public'],
    queryFn: ({ pageParam }) => collectionsAPI.getAll({ page: pageParam, limit: PAGE_SIZE }).then((r) => r.data),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });

  if (isLoading) return <LoadingGrid />;
  if (isError) return <ErrorDisplay onRetry={refetch} />;
  const collections = data.pages.flatMap((p) => p.collections);
  if (!collections.length) {
    return <Empty><p className="text-gray-600 dark:text-gray-400">{t('collections.noPublic')}</p></Empty>;
  }
  return (
    <div className="space-y-6">
      <Grid>
        {collections.map((c) => <CollectionCard key={c._id} collection={c} showOwner />)}
      </Grid>
      {hasNextPage && (
        <div className="text-center">
          <button type="button" onClick={() => fetchNextPage()} disabled={isFetchingNextPage} className="btn-outline">
            {t('collections.loadMore')}
          </button>
        </div>
      )}
    </div>
  );
};

const MineTab = () => {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['collections', 'mine'],
    queryFn: () => collectionsAPI.getMyCollections().then((r) => r.data),
  });
  if (isLoading) return <LoadingGrid />;
  if (isError) return <ErrorDisplay onRetry={refetch} />;
  if (!data.length) {
    return <Empty><p className="text-gray-600 dark:text-gray-400">{t('collections.noCollections')}</p></Empty>;
  }
  return (
    <Grid>
      {data.map((c) => <CollectionCard key={c._id} collection={c} />)}
    </Grid>
  );
};

const Collections = () => {
  const { user } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState(user ? 'mine' : 'explore');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const createMutation = useMutation({
    mutationFn: (data) => collectionsAPI.create(data),
    onSuccess: ({ data }) => {
      toast.success(t('collections.created'));
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      navigate(`/collections/${data._id}`);
    },
    onError: () => toast.error(t('collections.error')),
  });

  const activeTab = user ? tab : 'explore';

  return (
    <div className="space-y-6">
      <SEO title={t('seo.collectionsTitle')} description={t('collections.description')} url="/collections" />
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div>
          <h1 className="mb-3 text-4xl text-gray-900 sm:text-5xl dark:text-white">{t('collections.title')}</h1>
          <p className="max-w-2xl text-lg text-gray-600 dark:text-gray-400">{t('collections.description')}</p>
        </div>
        {user ? (
          <button type="button" onClick={() => setShowCreateForm(true)} className="btn-primary flex items-center gap-2">
            <Plus className="h-4 w-4" />
            <span>{t('collections.createCollection')}</span>
          </button>
        ) : (
          <Link to="/login" className="btn-outline">{t('collections.loginToCreate')}</Link>
        )}
      </div>

      {showCreateForm && (
        <div className="card">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold">{t('collections.createCollection')}</h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              aria-label={t('common.close')}
              className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400"
            >
              <X className="h-6 w-6" />
            </button>
          </div>
          <CollectionForm
            onSubmit={(data) => createMutation.mutate(data)}
            onCancel={() => setShowCreateForm(false)}
            submitLabel={t('collections.create')}
            isSubmitting={createMutation.isPending}
          />
        </div>
      )}

      {user && (
        <div role="tablist" className="flex gap-1 border-b border-gray-200 dark:border-gray-700">
          {[
            ['mine', t('collections.mine')],
            ['explore', t('collections.explore')],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 -mb-px border-b-2 font-medium transition-colors ${
                activeTab === key
                  ? 'border-primary-600 text-primary-700 dark:border-primary-400 dark:text-primary-300'
                  : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {activeTab === 'mine' ? <MineTab /> : <ExploreTab />}
    </div>
  );
};

export default Collections;

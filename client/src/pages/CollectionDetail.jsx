import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { ArrowLeft, Lock, Pencil, Trash2, X, Search, Plus, Check, FolderX } from 'lucide-react';
import { collectionsAPI, countriesAPI } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import useDebouncedValue from '../utils/useDebouncedValue';
import { SEO } from '../components/SEO';
import CollectionForm from '../components/CollectionForm';
import UserAvatar from '../components/UserAvatar';
import ErrorDisplay from '../components/ErrorDisplay';
import Skeleton from '../components/Skeleton';
import { countryPath } from '../utils/countryPath';

/** Search box that adds countries to the collection. */
const AddCountries = ({ collectionId, existingIds }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [term, setTerm] = useState('');
  const query = useDebouncedValue(term.trim(), 250);

  const { data: results = [], isFetching } = useQuery({
    queryKey: ['countries-search', query],
    queryFn: () => countriesAPI.search(query, 8).then((r) => r.data.countries),
    enabled: query.length > 0,
  });

  const add = useMutation({
    mutationFn: (country) => collectionsAPI.addCountry(collectionId, country._id),
    onSuccess: (_res, country) => {
      toast.success(t('collections.added', { name: country.name }));
      queryClient.invalidateQueries({ queryKey: ['collection', collectionId] });
      queryClient.invalidateQueries({ queryKey: ['collections'] });
    },
    onError: () => toast.error(t('collections.error')),
  });

  return (
    <section className="card" aria-labelledby="add-countries-title">
      <h2 id="add-countries-title" className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">
        {t('collections.addCountries')}
      </h2>
      <div className="relative">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder={t('collections.searchCountries')}
          aria-label={t('collections.searchCountries')}
          className="input-field ps-9"
        />
      </div>
      {query && (
        <ul className="mt-3 divide-y divide-gray-200 dark:divide-gray-700" aria-busy={isFetching}>
          {results.map((country) => {
            const already = existingIds.has(String(country._id));
            return (
              <li key={country._id} className="flex items-center gap-3 py-2">
                <img src={country.flag} alt="" className="h-5 w-8 rounded-xs object-cover border shrink-0" />
                <span className="flex-1 text-gray-900 dark:text-gray-100">{country.name}</span>
                {already ? (
                  <span className="flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400">
                    <Check className="h-4 w-4" />
                    {t('collections.inCollection')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => add.mutate(country)}
                    disabled={add.isPending}
                    className="btn-outline py-1! px-3! text-sm flex items-center gap-1"
                  >
                    <Plus className="h-4 w-4" />
                    {t('collections.addCountry')}
                  </button>
                )}
              </li>
            );
          })}
          {!isFetching && results.length === 0 && (
            <li className="py-3 text-sm text-gray-500 dark:text-gray-400">{t('common.noResults')}</li>
          )}
        </ul>
      )}
    </section>
  );
};

const CollectionDetail = () => {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);

  const { data: collection, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['collection', id],
    queryFn: () => collectionsAPI.getById(id).then((r) => r.data),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['collection', id] });
    queryClient.invalidateQueries({ queryKey: ['collections'] });
  };

  const update = useMutation({
    mutationFn: (data) => collectionsAPI.update(id, data),
    onSuccess: () => {
      toast.success(t('collections.updated'));
      setEditing(false);
      invalidate();
    },
    onError: () => toast.error(t('collections.error')),
  });

  const remove = useMutation({
    mutationFn: () => collectionsAPI.delete(id),
    onSuccess: () => {
      toast.success(t('collections.deleted'));
      queryClient.removeQueries({ queryKey: ['collection', id] });
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      navigate('/collections');
    },
    onError: () => toast.error(t('collections.error')),
  });

  const removeCountry = useMutation({
    mutationFn: (country) => collectionsAPI.removeCountry(id, country._id),
    onSuccess: (_res, country) => {
      toast.success(t('collections.removed', { name: country.name }));
      invalidate();
    },
    onError: () => toast.error(t('collections.error')),
  });

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <Skeleton variant="title" />
        <Skeleton variant="subtitle" />
        <Skeleton variant="card" />
      </div>
    );
  }

  if (error?.response?.status === 404 || error?.response?.status === 400) {
    return (
      <div className="max-w-md mx-auto text-center py-16">
        <FolderX className="h-12 w-12 mx-auto text-gray-400 mb-4" />
        <h1 className="text-3xl text-gray-900 dark:text-white">{t('collections.notFound')}</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-2">{t('collections.notFoundDesc')}</p>
        <Link to="/collections" className="btn-primary inline-block mt-6">{t('collections.back')}</Link>
      </div>
    );
  }
  if (isError) return <ErrorDisplay onRetry={refetch} />;

  const owner = collection.user;
  const isOwner = Boolean(user && owner && String(owner._id) === String(user._id || user.id));
  const countries = collection.countries || [];
  const existingIds = new Set(countries.map((c) => String(c._id)));

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <SEO
        title={`${collection.name} | ${t('collections.title')}`}
        description={collection.description || t('collections.countriesCount', { count: countries.length })}
        url={`/collections/${collection._id}`}
      />

      <Link to="/collections" className="inline-flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
        <span>{t('collections.back')}</span>
      </Link>

      <section className="card">
        {editing ? (
          <CollectionForm
            initial={collection}
            onSubmit={(data) => update.mutate(data)}
            onCancel={() => setEditing(false)}
            submitLabel={t('collections.saveChanges')}
            isSubmitting={update.isPending}
          />
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-3xl text-gray-900 sm:text-4xl dark:text-white flex items-center gap-2">
                {collection.name}
                {collection.visibility !== 'public' && (
                  <Lock className="h-5 w-5 text-gray-400" aria-label={t('collections.private')} />
                )}
              </h1>
              <p className="text-gray-500 dark:text-gray-400 mt-1">
                {t(`collections.${collection.category || 'custom'}`)} · {t('collections.countriesCount', { count: countries.length })}
              </p>
              {collection.description && (
                <p className="text-gray-700 dark:text-gray-300 mt-3 whitespace-pre-line">{collection.description}</p>
              )}
              {owner && (
                <Link to={`/u/${owner.username}`} className="inline-flex items-center gap-2 mt-4 text-sm text-gray-600 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400">
                  <UserAvatar user={owner} size="sm" />
                  <span>{t('collections.by', { name: `${owner.firstName} ${owner.lastName}` })}</span>
                </Link>
              )}
            </div>
            {isOwner && (
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(true)} className="btn-outline flex items-center gap-2">
                  <Pencil className="h-4 w-4" />
                  <span>{t('collections.edit')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.confirm(t('collections.deleteConfirm')) && remove.mutate()}
                  disabled={remove.isPending}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{t('collections.delete')}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {isOwner && <AddCountries collectionId={collection._id} existingIds={existingIds} />}

      {countries.length === 0 ? (
        <p className="text-center py-12 text-gray-500 dark:text-gray-400">{t('collections.empty')}</p>
      ) : (
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {countries.map((country) => (
            <li key={country._id} className="card p-4! flex items-center gap-3">
              <Link to={countryPath(country)} className="flex items-center gap-3 flex-1 min-w-0 group">
                <img src={country.flag} alt="" loading="lazy" className="h-8 w-12 rounded-xs object-cover border shrink-0" />
                <div className="min-w-0">
                  <p className="font-medium text-gray-900 dark:text-gray-100 truncate group-hover:text-primary-600 dark:group-hover:text-primary-400">
                    {country.name}
                  </p>
                  <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
                    {[country.capital, country.continent].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </Link>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => removeCountry.mutate(country)}
                  disabled={removeCountry.isPending}
                  aria-label={t('collections.removeFrom', { country: country.name, collection: collection.name })}
                  className="p-1.5 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default CollectionDetail;

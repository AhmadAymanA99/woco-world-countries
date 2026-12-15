import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  Search, Plus, Pencil, Trash2, X, Star, MapPin, Map, Image as ImageIcon, Upload, Link2, ExternalLink, Landmark,
} from 'lucide-react';
import { attractionsAPI, countriesAPI } from '../utils/api';
import useDebouncedValue from '../utils/useDebouncedValue';
import resizeImage from '../utils/resizeImage';
import Skeleton from '../components/Skeleton';
import ErrorDisplay from '../components/ErrorDisplay';
import { SEO } from '../components/SEO';
import { countryPath } from '../utils/countryPath';

const labelClass = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';
const iconButton = 'rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200';
const dangerIconButton = 'rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30';

const apiMessage = (error, fallback) =>
  error?.response?.data?.message || error?.response?.data?.errors?.[0]?.msg || fallback;

const toForm = (a = {}) => ({
  name: a.name || '',
  category: a.category || '',
  rating: a.rating ? String(a.rating) : '',
  location: a.location || '',
  description: a.description || '',
  latitude: a.coordinates?.latitude ?? '',
  longitude: a.coordinates?.longitude ?? '',
  openingHours: a.openingHours || '',
  admissionFee: a.admissionFee || '',
  website: a.website || '',
});

/** Picks the country whose attractions are edited. */
const CountryPicker = ({ onPick }) => {
  const { t } = useTranslation();
  const [term, setTerm] = useState('');
  const query = useDebouncedValue(term.trim(), 250);
  const { data: results = [], isFetching } = useQuery({
    queryKey: ['countries-search', query],
    queryFn: () => countriesAPI.search(query, 8).then((r) => r.data.countries),
    enabled: query.length > 0,
  });

  return (
    <div>
      <div className="relative">
        <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder={t('admin.searchCountry')}
          aria-label={t('admin.searchCountry')}
          className="input-field ps-9"
        />
      </div>
      {query && (
        <ul className="card mt-2 divide-y divide-gray-200 p-2! dark:divide-gray-800" aria-busy={isFetching}>
          {results.map((country) => (
            <li key={country._id}>
              <button
                type="button"
                onClick={() => {
                  onPick(country);
                  setTerm('');
                }}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-start hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <img src={country.flag} alt="" className="h-5 w-8 shrink-0 rounded-xs object-cover ring-1 ring-gray-900/10" />
                <span className="flex-1 text-gray-900 dark:text-gray-100">{country.name}</span>
              </button>
            </li>
          ))}
          {!isFetching && results.length === 0 && (
            <li className="px-2 py-3 text-sm text-gray-500 dark:text-gray-400">{t('common.noResults')}</li>
          )}
        </ul>
      )}
    </div>
  );
};

/** Create/edit form for an attraction's details. Empty fields are cleared on save. */
const AttractionForm = ({ initial, categories, onSubmit, onCancel, isSubmitting, submitLabel }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => toForm(initial));
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const id = (field) => `attraction-${initial?._id || 'new'}-${field}`;
  const halfCoords = (form.latitude === '') !== (form.longitude === '');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!halfCoords) onSubmit({ ...form, name: form.name.trim() });
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <div>
          <label htmlFor={id('name')} className={labelClass}>{t('admin.name')} *</label>
          <input id={id('name')} required maxLength={200} value={form.name} onChange={set('name')} className="input-field" />
        </div>
        <div>
          <label htmlFor={id('category')} className={labelClass}>{t('admin.category')}</label>
          <select id={id('category')} value={form.category} onChange={set('category')} className="input-field">
            <option value="">—</option>
            {categories.map((c) => <option key={c} value={c}>{t(`admin.categories.${c}`)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={id('rating')} className={labelClass}>{t('admin.rating')}</label>
          <select id={id('rating')} value={form.rating} onChange={set('rating')} className="input-field">
            <option value="">—</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor={id('description')} className={labelClass}>{t('admin.description')}</label>
        <textarea id={id('description')} rows={3} maxLength={5000} value={form.description} onChange={set('description')} className="input-field" />
      </div>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <div>
          <label htmlFor={id('location')} className={labelClass}>{t('admin.location')}</label>
          <input id={id('location')} maxLength={300} value={form.location} onChange={set('location')} placeholder={t('admin.locationPlaceholder')} className="input-field" />
        </div>
        <div>
          <label htmlFor={id('latitude')} className={labelClass}>{t('admin.latitude')}</label>
          <input id={id('latitude')} type="number" step="any" min={-90} max={90} value={form.latitude} onChange={set('latitude')} className="input-field" aria-invalid={halfCoords} />
        </div>
        <div>
          <label htmlFor={id('longitude')} className={labelClass}>{t('admin.longitude')}</label>
          <input id={id('longitude')} type="number" step="any" min={-180} max={180} value={form.longitude} onChange={set('longitude')} className="input-field" aria-invalid={halfCoords} />
        </div>
      </div>
      {halfCoords ? (
        <p className="text-sm text-red-600 dark:text-red-400">{t('admin.coordinatesPair')}</p>
      ) : (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t('admin.coordinatesHelp')}</p>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor={id('openingHours')} className={labelClass}>{t('admin.openingHours')}</label>
          <input id={id('openingHours')} maxLength={300} value={form.openingHours} onChange={set('openingHours')} className="input-field" />
        </div>
        <div>
          <label htmlFor={id('admissionFee')} className={labelClass}>{t('admin.admissionFee')}</label>
          <input id={id('admissionFee')} maxLength={300} value={form.admissionFee} onChange={set('admissionFee')} className="input-field" />
        </div>
        <div>
          <label htmlFor={id('website')} className={labelClass}>{t('admin.website')}</label>
          <input id={id('website')} type="url" placeholder="https://" value={form.website} onChange={set('website')} className="input-field" />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn-secondary">{t('common.cancel')}</button>
        <button type="submit" className="btn-primary" disabled={isSubmitting || halfCoords}>{submitLabel}</button>
      </div>
    </form>
  );
};

/** An attraction's pictures: remove them, upload new ones, or add one by its address. */
const ImageManager = ({ attraction, uploadsEnabled, onAdd, onRemove, isBusy }) => {
  const { t } = useTranslation();
  const [link, setLink] = useState('');
  const [caption, setCaption] = useState('');
  const images = attraction.images || [];
  const full = images.length >= 20;

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onAdd(await resizeImage(file), caption.trim()).then(() => setCaption(''), () => {});
  };

  return (
    <div className="mt-4 space-y-4 border-t border-gray-200 pt-4 dark:border-gray-800">
      {images.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((image, i) => (
            <li key={image._id} className="group relative">
              <img src={image.url} alt={image.caption || attraction.name} loading="lazy" className="aspect-[3/2] w-full rounded-lg object-cover ring-1 ring-gray-900/10 dark:ring-white/10" />
              {i === 0 && <span className="chip absolute start-2 top-2 py-0.5!">{t('admin.cover')}</span>}
              <button
                type="button"
                onClick={() => window.confirm(t('admin.removeImageConfirm')) && onRemove(image)}
                disabled={isBusy}
                aria-label={t('admin.removeImage', { n: i + 1 })}
                className="absolute end-2 top-2 rounded-full bg-white/90 p-1.5 text-gray-700 shadow-sm hover:text-red-600 dark:bg-gray-900/90 dark:text-gray-200"
              >
                <X className="h-4 w-4" />
              </button>
              {image.caption && <p className="mt-1 truncate text-xs text-gray-500 dark:text-gray-400">{image.caption}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t('admin.noImages')}</p>
      )}

      {full ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t('admin.imagesFull')}</p>
      ) : (
        <div className="space-y-3">
          <div>
            <label htmlFor={`caption-${attraction._id}`} className={labelClass}>{t('admin.caption')}</label>
            <input id={`caption-${attraction._id}`} maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} className="input-field" />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            {uploadsEnabled && (
              <label className={`btn-outline cursor-pointer ${isBusy ? 'pointer-events-none opacity-60' : ''}`}>
                <Upload className="h-4 w-4" />
                <span>{isBusy ? t('admin.uploading') : t('admin.uploadImage')}</span>
                <input type="file" accept="image/*" onChange={upload} disabled={isBusy} className="sr-only" />
              </label>
            )}
            <form
              className="flex flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                onAdd(link.trim(), caption.trim()).then(() => {
                  setLink('');
                  setCaption('');
                }, () => {});
              }}
            >
              <input
                type="url"
                required
                pattern="https://.*"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder={t('admin.imageLinkPlaceholder')}
                aria-label={t('admin.imageLink')}
                className="input-field min-w-0 flex-1"
              />
              <button type="submit" className="btn-secondary shrink-0" disabled={isBusy}>
                <Link2 className="h-4 w-4" />
                <span>{t('admin.addLink')}</span>
              </button>
            </form>
          </div>
          {!uploadsEnabled && <p className="text-sm text-gray-500 dark:text-gray-400">{t('admin.uploadsOff')}</p>}
        </div>
      )}
    </div>
  );
};

const AttractionCard = ({ attraction, categories, uploadsEnabled, actions }) => {
  const { t } = useTranslation();
  const [mode, setMode] = useState(null); // null | 'edit' | 'images'
  const cover = attraction.images?.[0]?.url || attraction.imageUrl;

  return (
    <li className="card p-4! sm:p-5!">
      {mode === 'edit' ? (
        <AttractionForm
          initial={attraction}
          categories={categories}
          submitLabel={t('common.save')}
          isSubmitting={actions.isSaving}
          onCancel={() => setMode(null)}
          onSubmit={(data) => actions.update(attraction, data).then(() => setMode(null), () => {})}
        />
      ) : (
        <>
          <div className="flex items-start gap-4">
            <div className="flag-frame hidden w-28 shrink-0 sm:block">
              {cover ? (
                <img src={cover} alt="" loading="lazy" className="aspect-[3/2] w-full object-cover" />
              ) : (
                <div className="flex aspect-[3/2] items-center justify-center text-gray-400"><ImageIcon className="h-6 w-6" /></div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-lg font-semibold text-gray-900 rtl:font-arabic dark:text-white">{attraction.name}</h3>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {attraction.category && <span className="chip">{t(`admin.categories.${attraction.category}`)}</span>}
                {attraction.rating && (
                  <span className="chip"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />{attraction.rating}/5</span>
                )}
                {attraction.location && <span className="chip"><MapPin className="h-3 w-3" />{attraction.location}</span>}
                {attraction.coordinates?.latitude != null && <span className="chip"><Map className="h-3 w-3" />{t('admin.onMap')}</span>}
              </div>
              {attraction.description && (
                <p className="mt-2 line-clamp-2 text-sm text-gray-600 dark:text-gray-400">{attraction.description}</p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={() => setMode('edit')} aria-label={t('admin.editNamed', { name: attraction.name })} className={iconButton}>
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => window.confirm(t('admin.deleteConfirm', { name: attraction.name })) && actions.remove(attraction)}
                aria-label={t('admin.deleteNamed', { name: attraction.name })}
                className={dangerIconButton}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMode(mode === 'images' ? null : 'images')}
            aria-expanded={mode === 'images'}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400"
          >
            <ImageIcon className="h-4 w-4" />
            {t('admin.images', { count: attraction.images?.length || 0 })}
          </button>
          {mode === 'images' && (
            <ImageManager
              attraction={attraction}
              uploadsEnabled={uploadsEnabled}
              isBusy={actions.isImageBusy}
              onAdd={(image, caption) => actions.addImage(attraction, image, caption)}
              onRemove={(image) => actions.removeImage(attraction, image)}
            />
          )}
        </>
      )}
    </li>
  );
};

/** The attractions of one country, with every editing tool. */
const CountryAttractions = ({ countryId }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const key = ['admin-attractions', countryId];

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: key,
    queryFn: () => attractionsAPI.getForAdmin(countryId).then((r) => r.data),
  });

  /** Apply a change to the cached list, and make country pages reload their attractions. */
  const change = (fn) => {
    queryClient.setQueryData(key, (old) => old && { ...old, attractions: fn(old.attractions) });
    queryClient.invalidateQueries({ queryKey: ['country'] });
  };
  const replace = (attraction) => change((list) => list.map((a) => (a._id === attraction._id ? attraction : a)));
  const onError = (fallback) => (err) => toast.error(apiMessage(err, t(fallback)));

  const add = useMutation({
    mutationFn: (form) => attractionsAPI.add(countryId, form).then((r) => r.data.attraction),
    onSuccess: (attraction) => {
      change((list) => [...list, attraction]);
      setAdding(false);
      toast.success(t('admin.added', { name: attraction.name }));
    },
    onError: onError('admin.error'),
  });
  const update = useMutation({
    mutationFn: ({ attraction, form }) => attractionsAPI.update(countryId, attraction._id, form).then((r) => r.data.attraction),
    onSuccess: (attraction) => {
      replace(attraction);
      toast.success(t('admin.saved'));
    },
    onError: onError('admin.error'),
  });
  const remove = useMutation({
    mutationFn: (attraction) => attractionsAPI.delete(countryId, attraction._id),
    onSuccess: (_res, attraction) => {
      change((list) => list.filter((a) => a._id !== attraction._id));
      toast.success(t('admin.deleted', { name: attraction.name }));
    },
    onError: onError('admin.error'),
  });
  const addImage = useMutation({
    mutationFn: ({ attraction, image, caption }) =>
      attractionsAPI.addImage(countryId, attraction._id, image, caption).then((r) => r.data.attraction),
    onSuccess: (attraction) => {
      replace(attraction);
      toast.success(t('admin.imageAdded'));
    },
    onError: onError('admin.imageError'),
  });
  const removeImage = useMutation({
    mutationFn: ({ attraction, image }) => attractionsAPI.removeImage(countryId, attraction._id, image._id).then((r) => r.data.attraction),
    onSuccess: (attraction) => {
      replace(attraction);
      toast.success(t('admin.imageRemoved'));
    },
    onError: onError('admin.error'),
  });

  if (isLoading) return <Skeleton variant="card" />;
  if ([400, 404].includes(error?.response?.status)) {
    return <p className="py-8 text-center text-gray-600 dark:text-gray-400">{t('admin.countryNotFound')}</p>;
  }
  if (isError) return <ErrorDisplay onRetry={refetch} />;

  const { country, attractions, categories, uploadsEnabled } = data;
  const actions = {
    update: (attraction, form) => update.mutateAsync({ attraction, form }),
    remove: (attraction) => remove.mutate(attraction),
    addImage: (attraction, image, caption) => addImage.mutateAsync({ attraction, image, caption }),
    removeImage: (attraction, image) => removeImage.mutate({ attraction, image }),
    isSaving: update.isPending,
    isImageBusy: addImage.isPending || removeImage.isPending,
  };

  return (
    <section className="space-y-4" aria-labelledby="admin-country-title">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flag-frame w-16 shrink-0">
            <img src={country.flag} alt="" className="aspect-[3/2] w-full object-cover" />
          </div>
          <div>
            <h2 id="admin-country-title" className="text-3xl text-gray-900 dark:text-white">{country.name}</h2>
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-gray-500 dark:text-gray-400">
              <span>{t('admin.attractionsCount', { count: attractions.length })}</span>
              <Link to={countryPath(country)} className="inline-flex items-center gap-1 text-primary-600 hover:underline dark:text-primary-400">
                {t('admin.viewCountry')}
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </p>
          </div>
        </div>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>{t('admin.add')}</span>
          </button>
        )}
      </div>

      {adding && (
        <div className="card">
          <h3 className="mb-4 text-xl text-gray-900 dark:text-white">{t('admin.newAttraction')}</h3>
          <AttractionForm
            categories={categories}
            submitLabel={t('admin.add')}
            isSubmitting={add.isPending}
            onCancel={() => setAdding(false)}
            onSubmit={(form) => add.mutate(form)}
          />
        </div>
      )}

      {attractions.length === 0 && !adding ? (
        <p className="card py-10! text-center text-gray-600 dark:text-gray-400">{t('admin.none')}</p>
      ) : (
        <ul className="space-y-3">
          {attractions.map((attraction) => (
            <AttractionCard
              key={attraction._id}
              attraction={attraction}
              categories={categories}
              uploadsEnabled={uploadsEnabled}
              actions={actions}
            />
          ))}
        </ul>
      )}
    </section>
  );
};

const AdminAttractions = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const countryId = params.get('country');

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <SEO title={`${t('admin.title')} | WoCo`} description={t('admin.subtitle')} url="/admin/attractions" />
      <div>
        <p className="eyebrow mb-2 flex items-center gap-2"><Landmark className="h-3.5 w-3.5" />{t('admin.eyebrow')}</p>
        <h1 className="mb-3 text-4xl text-gray-900 sm:text-5xl dark:text-white">{t('admin.title')}</h1>
        <p className="max-w-2xl text-lg text-gray-600 dark:text-gray-400">{t('admin.subtitle')}</p>
      </div>

      <CountryPicker onPick={(country) => setParams({ country: country._id })} />

      {countryId ? (
        <CountryAttractions key={countryId} countryId={countryId} />
      ) : (
        <p className="py-8 text-center text-gray-500 dark:text-gray-400">{t('admin.pickCountry')}</p>
      )}
    </div>
  );
};

export default AdminAttractions;

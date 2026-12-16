import React, { Suspense, lazy, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Calendar, Clock, MapPin, Pencil, Trash2, X, Search, Plus, Check, Wallet, Route, MapPinOff, Globe,
} from 'lucide-react';
import { tripsAPI, countriesAPI } from '../utils/api';
import useDebouncedValue from '../utils/useDebouncedValue';
import { SEO } from '../components/SEO';
import TripForm, { toDateInput } from '../components/TripForm';
import ErrorDisplay from '../components/ErrorDisplay';
import Skeleton from '../components/Skeleton';
import { countryPath } from '../utils/countryPath';
import { formatMoney } from '../utils/format';
import { STATUS_DOT, sortStops, tripDays, tripTiming, tripDateRange as dateRange } from '../utils/trip';

// The globe (and d3-geo) loads only for trips that have countries.
const TripGlobe = lazy(() => import('../components/TripGlobe'));

const BUDGET_CATEGORIES = ['flights', 'accommodation', 'food', 'transport', 'activities', 'shopping', 'insurance', 'other'];
const CURRENCIES = ['USD', 'EUR', 'GBP', 'EGP', 'SAR', 'AED', 'QAR', 'KWD', 'JOD', 'MAD', 'TRY', 'JPY', 'CNY', 'INR', 'CAD', 'AUD', 'CHF'];

const labelClass = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

/** One country on the itinerary, with inline editing of its dates and notes. */
const Stop = ({ trip, stop, index, onSave, onRemove, isSaving }) => {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const { country } = stop;
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const datesInvalid = form.startDate && form.endDate && form.endDate < form.startDate;

  const startEditing = () => {
    setForm({ startDate: toDateInput(stop.startDate), endDate: toDateInput(stop.endDate), notes: stop.notes || '' });
    setEditing(true);
  };

  return (
    <li className="relative ps-12">
      <span
        aria-hidden="true"
        className="absolute start-0 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white font-display text-sm font-semibold text-primary-700 ring-1 ring-gray-200 rtl:font-arabic dark:bg-gray-900 dark:text-primary-300 dark:ring-gray-700"
      >
        {index + 1}
      </span>
      <div className="card p-4! sm:p-5!">
        <div className="flex items-start gap-4">
          {/* The same link as the name beside it, so screen readers and the Tab key skip it. */}
          <Link to={countryPath(country)} tabIndex={-1} aria-hidden="true" className="flag-frame w-14 shrink-0 sm:w-16">
            <img src={country.flag} alt="" loading="lazy" className="aspect-[3/2] w-full object-cover" />
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              to={countryPath(country)}
              className="font-display text-lg font-semibold text-gray-900 hover:text-primary-600 rtl:font-arabic dark:text-white dark:hover:text-primary-400"
            >
              {country.name}
            </Link>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400">
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {stop.startDate || stop.endDate ? dateRange(stop.startDate, stop.endDate) : t('trips.datesNotSet')}
            </p>
          </div>
          {!editing && (
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                onClick={startEditing}
                aria-label={t('trips.editStop', { name: country.name })}
                className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onRemove(stop)}
                aria-label={t('trips.removeStop', { name: country.name })}
                className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {editing ? (
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (datesInvalid) return;
              onSave(stop, { ...form, notes: form.notes.trim() }).then(() => setEditing(false), () => {});
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`stop-start-${stop._id}`} className={labelClass}>{t('trips.startDate')}</label>
                <input
                  id={`stop-start-${stop._id}`}
                  type="date"
                  value={form.startDate}
                  min={toDateInput(trip.startDate)}
                  max={toDateInput(trip.endDate)}
                  onChange={set('startDate')}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor={`stop-end-${stop._id}`} className={labelClass}>{t('trips.endDate')}</label>
                <input
                  id={`stop-end-${stop._id}`}
                  type="date"
                  value={form.endDate}
                  min={form.startDate || toDateInput(trip.startDate)}
                  max={toDateInput(trip.endDate)}
                  onChange={set('endDate')}
                  className="input-field"
                  aria-invalid={Boolean(datesInvalid)}
                />
              </div>
            </div>
            {datesInvalid && <p className="text-sm text-red-600 dark:text-red-400">{t('trips.datesInvalid')}</p>}
            <div>
              <label htmlFor={`stop-notes-${stop._id}`} className={labelClass}>{t('trips.stopNotes')}</label>
              <textarea
                id={`stop-notes-${stop._id}`}
                rows={3}
                maxLength={2000}
                value={form.notes}
                onChange={set('notes')}
                placeholder={t('trips.stopNotesPlaceholder')}
                className="input-field"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(false)} className="btn-secondary">{t('common.cancel')}</button>
              <button type="submit" className="btn-primary" disabled={isSaving || datesInvalid}>{t('common.save')}</button>
            </div>
          </form>
        ) : (
          stop.notes && <p className="mt-3 whitespace-pre-line text-gray-700 dark:text-gray-300">{stop.notes}</p>
        )}
      </div>
    </li>
  );
};

/** Search box that adds countries to the trip. */
const AddCountries = ({ existingIds, onAdd, isAdding }) => {
  const { t } = useTranslation();
  const [term, setTerm] = useState('');
  const query = useDebouncedValue(term.trim(), 250);

  const { data: results = [], isFetching } = useQuery({
    queryKey: ['countries-search', query],
    queryFn: () => countriesAPI.search(query, 6).then((r) => r.data.countries),
    enabled: query.length > 0,
  });

  return (
    <div className="ps-12">
      <div className="relative">
        <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder={t('trips.searchCountries')}
          aria-label={t('trips.searchCountries')}
          className="input-field ps-9"
        />
      </div>
      {query && (
        <ul className="card mt-2 divide-y divide-gray-200 p-2! dark:divide-gray-800" aria-busy={isFetching}>
          {results.map((country) => {
            const already = existingIds.has(String(country._id));
            return (
              <li key={country._id} className="flex items-center gap-3 px-2 py-2">
                <img src={country.flag} alt="" className="h-5 w-8 shrink-0 rounded-xs border object-cover" />
                <span className="flex-1 text-gray-900 dark:text-gray-100">{country.name}</span>
                {already ? (
                  <span className="flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400">
                    <Check className="h-4 w-4" />
                    {t('trips.inTrip')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAdd(country).then(() => setTerm(''), () => {})}
                    disabled={isAdding}
                    className="btn-outline flex items-center gap-1 px-3! py-1! text-sm"
                  >
                    <Plus className="h-4 w-4" />
                    {t('trips.add')}
                  </button>
                )}
              </li>
            );
          })}
          {!isFetching && results.length === 0 && (
            <li className="px-2 py-3 text-sm text-gray-500 dark:text-gray-400">{t('common.noResults')}</li>
          )}
        </ul>
      )}
    </div>
  );
};

const budgetForm = (budget = {}) => ({
  total: budget.total ?? '',
  currency: budget.currency || 'USD',
  breakdown: (budget.breakdown || []).map((b) => ({ category: b.category || 'other', amount: b.amount ?? '' })),
});

/** Total budget, split by category, with what is left. */
const BudgetPanel = ({ budget, onSave, isSaving }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(null); // null while not editing
  const currency = budget?.currency || 'USD';
  const lines = budget?.breakdown || [];
  const total = budget?.total;
  const planned = lines.reduce((sum, b) => sum + (b.amount || 0), 0);
  const hasBudget = total != null || lines.length > 0;
  const money = (n) => formatMoney(n, currency);

  const setLine = (i, field) => (e) =>
    setForm((f) => ({ ...f, breakdown: f.breakdown.map((b, j) => (j === i ? { ...b, [field]: e.target.value } : b)) }));

  const save = (e) => {
    e.preventDefault();
    onSave({
      total: form.total === '' ? null : Number(form.total),
      currency: form.currency,
      breakdown: form.breakdown.filter((b) => b.amount !== '').map((b) => ({ category: b.category, amount: Number(b.amount) })),
    }).then(() => setForm(null), () => {});
  };

  const currencies = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];

  return (
    <section className="card" aria-labelledby="trip-budget-title">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 id="trip-budget-title" className="flex items-center gap-2.5 text-2xl text-gray-900 dark:text-white">
          <Wallet className="h-5 w-5 text-primary-600 dark:text-primary-400" aria-hidden="true" />
          {t('trips.budget')}
        </h2>
        {!form && hasBudget && (
          <button type="button" onClick={() => setForm(budgetForm(budget))} className="btn-outline px-3! py-1.5! text-sm">
            <Pencil className="h-3.5 w-3.5" />
            <span>{t('common.edit')}</span>
          </button>
        )}
      </div>

      {form ? (
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <div>
              <label htmlFor="budget-total" className={labelClass}>{t('trips.budgetTotal')}</label>
              <input
                id="budget-total"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={form.total}
                onChange={(e) => setForm((f) => ({ ...f, total: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="budget-currency" className={labelClass}>{t('trips.currency')}</label>
              <select
                id="budget-currency"
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
                className="input-field"
              >
                {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className={labelClass}>{t('trips.breakdown')}</legend>
            {form.breakdown.map((line, i) => (
              <div key={i} className="flex gap-2">
                <select
                  value={line.category}
                  onChange={setLine(i, 'category')}
                  aria-label={t('trips.category')}
                  className="input-field min-w-0 flex-1"
                >
                  {BUDGET_CATEGORIES.map((c) => <option key={c} value={c}>{t(`trips.category.${c}`)}</option>)}
                </select>
                <input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={line.amount}
                  onChange={setLine(i, 'amount')}
                  aria-label={t('trips.amount')}
                  className="input-field w-24 shrink-0 px-3!"
                />
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, breakdown: f.breakdown.filter((_, j) => j !== i) }))}
                  aria-label={t('trips.removeLine')}
                  className="shrink-0 rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            {form.breakdown.length < 30 && (
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, breakdown: [...f.breakdown, { category: 'other', amount: '' }] }))}
                className="flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400"
              >
                <Plus className="h-4 w-4" />
                {t('trips.addLine')}
              </button>
            )}
          </fieldset>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setForm(null)} className="btn-secondary">{t('common.cancel')}</button>
            <button type="submit" className="btn-primary" disabled={isSaving}>{t('common.save')}</button>
          </div>
        </form>
      ) : !hasBudget ? (
        <div className="py-4 text-center">
          <p className="text-gray-600 dark:text-gray-400">{t('trips.budgetEmpty')}</p>
          <button type="button" onClick={() => setForm(budgetForm({ breakdown: [{ category: 'flights' }, { category: 'accommodation' }] }))} className="btn-primary mt-4">
            <Plus className="h-4 w-4" />
            <span>{t('trips.setBudget')}</span>
          </button>
        </div>
      ) : (
        <div>
          <p className="font-display text-4xl font-semibold tabular-nums text-gray-900 rtl:font-arabic dark:text-white">
            {total != null ? money(total) : money(planned)}
          </p>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {total != null ? t('trips.plannedOf', { planned: money(planned), total: money(total) }) : t('trips.noTotal')}
          </p>

          {total > 0 && (
            <>
              <div
                className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={planned}
                aria-label={t('trips.planned')}
              >
                <div
                  className={`h-full rounded-full ${planned > total ? 'bg-red-500' : 'bg-primary-500'}`}
                  style={{ width: `${Math.min(100, (planned / total) * 100)}%` }}
                />
              </div>
              <p className={`mt-2 text-sm font-medium ${planned > total ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-gray-300'}`}>
                {planned > total
                  ? t('trips.overBudget', { amount: money(planned - total) })
                  : t('trips.remaining', { amount: money(total - planned) })}
              </p>
            </>
          )}

          {lines.length > 0 && (
            <ul className="mt-5 divide-y divide-gray-200 border-t border-gray-200 dark:divide-gray-800 dark:border-gray-800">
              {lines.map((line) => (
                <li key={line._id || line.category} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="text-gray-700 dark:text-gray-300">
                    {BUDGET_CATEGORIES.includes(line.category) ? t(`trips.category.${line.category}`) : line.category}
                  </span>
                  <span className="font-medium tabular-nums text-gray-900 dark:text-gray-100">{money(line.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};

const TripDetail = () => {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);

  const { data: trip, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['trip', id],
    queryFn: () => tripsAPI.getById(id).then((r) => r.data),
  });

  /** Every write returns the whole trip: put it straight into the cache. */
  const saved = (data) => {
    queryClient.setQueryData(['trip', id], data);
    queryClient.invalidateQueries({ queryKey: ['trips'] });
  };
  const onError = () => toast.error(t('trips.error'));

  const update = useMutation({
    mutationFn: (data) => tripsAPI.update(id, data).then((r) => r.data),
    onSuccess: saved,
    onError,
  });

  const remove = useMutation({
    mutationFn: () => tripsAPI.delete(id),
    onSuccess: () => {
      toast.success(t('trips.deleted'));
      queryClient.removeQueries({ queryKey: ['trip', id] });
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      navigate('/trips');
    },
    onError: () => toast.error(t('trips.deleteError')),
  });

  const addCountry = useMutation({
    mutationFn: (country) => tripsAPI.addCountry(id, { countryId: country._id }).then((r) => r.data),
    onSuccess: (data, country) => {
      saved(data);
      toast.success(t('trips.countryAdded', { name: country.name }));
    },
    onError,
  });

  const updateStop = useMutation({
    mutationFn: ({ stop, data }) => tripsAPI.updateCountry(id, stop._id, data).then((r) => r.data),
    onSuccess: (data) => {
      saved(data);
      toast.success(t('trips.stopUpdated'));
    },
    onError,
  });

  const removeStop = useMutation({
    mutationFn: (stop) => tripsAPI.removeCountry(id, stop._id).then((r) => r.data),
    onSuccess: (data, stop) => {
      saved(data);
      toast.success(t('trips.countryRemoved', { name: stop.country.name }));
    },
    onError,
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Skeleton variant="title" />
        <Skeleton variant="subtitle" />
        <Skeleton variant="card" />
      </div>
    );
  }

  if (error?.response?.status === 404 || error?.response?.status === 400) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <MapPinOff className="mx-auto mb-4 h-12 w-12 text-gray-400" />
        <h1 className="text-3xl text-gray-900 dark:text-white">{t('trips.notFoundTitle')}</h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">{t('trips.notFoundDesc')}</p>
        <Link to="/trips" className="btn-primary mt-6 inline-flex">{t('trips.back')}</Link>
      </div>
    );
  }
  if (isError) return <ErrorDisplay onRetry={refetch} />;

  const stops = sortStops(trip.countries || []);
  const existingIds = new Set(stops.map((s) => String(s.country._id)));
  const cover = stops[0]?.country.flag;
  const days = tripDays(trip);
  const budget = trip.budget || {};

  const facts = [
    { label: t('trips.fact.duration'), value: t('trips.days', { count: days }) },
    { label: t('trips.fact.countries'), value: String(stops.length) },
    {
      label: t('trips.fact.budget'),
      value: budget.total != null ? formatMoney(budget.total, budget.currency) : '—',
    },
    trip.status !== 'cancelled' && { label: t('trips.fact.when'), value: tripTiming(trip, t) },
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <SEO title={`${trip.title} | ${t('trips.title')}`} description={trip.description || t('trips.description')} url={`/trips/${trip._id}`} />

      {/* Hero */}
      <section className="relative isolate overflow-hidden rounded-3xl border border-gray-200/80 bg-white dark:border-gray-800 dark:bg-gray-900">
        {cover && (
          <>
            <img src={cover} alt="" aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full scale-125 object-cover opacity-25 blur-3xl saturate-150 dark:opacity-20" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-b from-white/40 via-white/70 to-white dark:from-gray-900/30 dark:via-gray-900/70 dark:to-gray-900" />
          </>
        )}

        <div className="px-6 pb-8 pt-6 sm:px-10 sm:pb-10">
          <Link to="/trips" className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-sm font-medium text-gray-700 backdrop-blur-sm transition-colors hover:text-gray-900 dark:bg-gray-950/50 dark:text-gray-300 dark:hover:text-white">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            <span>{t('trips.back')}</span>
          </Link>

          {editing ? (
            <div className="mt-6 max-w-3xl">
              <TripForm
                initial={trip}
                showStatus
                submitLabel={t('trips.saveChanges')}
                isSubmitting={update.isPending}
                onCancel={() => setEditing(false)}
                onSubmit={(data) =>
                  update.mutate(data, {
                    onSuccess: () => {
                      toast.success(t('trips.updated'));
                      setEditing(false);
                    },
                  })
                }
              />
            </div>
          ) : (
            <div className="mt-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <p className="eyebrow mb-2 flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${STATUS_DOT[trip.status] || STATUS_DOT.planned}`} aria-hidden="true" />
                  {t(`trips.status.${trip.status}`)}
                </p>
                <h1 className="break-words text-4xl leading-tight text-gray-900 sm:text-5xl dark:text-white">{trip.title}</h1>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="chip"><Calendar className="h-3.5 w-3.5" />{dateRange(trip.startDate, trip.endDate)}</span>
                  <span className="chip"><Clock className="h-3.5 w-3.5" />{t('trips.days', { count: days })}</span>
                  {stops.length > 0 && (
                    <span className="chip"><MapPin className="h-3.5 w-3.5" />{t('trips.countriesCount', { count: stops.length })}</span>
                  )}
                </div>
                {trip.description && (
                  <p className="mt-5 max-w-2xl whitespace-pre-line text-lg text-gray-700 dark:text-gray-300">{trip.description}</p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button type="button" onClick={() => setEditing(true)} className="btn-outline">
                  <Pencil className="h-4 w-4" />
                  <span>{t('trips.edit')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.confirm(t('trips.deleteConfirm')) && remove.mutate()}
                  disabled={remove.isPending}
                  className="btn-danger"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{t('common.delete')}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <dl className="grid grid-cols-2 border-t border-gray-200/80 bg-white/60 backdrop-blur-sm sm:grid-cols-4 dark:border-gray-800 dark:bg-gray-950/30">
          {facts.map(({ label, value }, i) => (
            <div key={label} className={`px-6 py-5 sm:px-10 ${i > 0 ? 'sm:border-s border-gray-200/80 dark:border-gray-800' : ''} ${i % 2 === 1 ? 'border-s sm:border-s' : ''} ${i >= 2 ? 'border-t sm:border-t-0' : ''}`}>
              <dt className="text-xs font-medium uppercase tracking-wider text-gray-500 rtl:tracking-normal dark:text-gray-400">{label}</dt>
              <dd className="mt-1 font-display text-xl font-semibold tabular-nums text-gray-900 rtl:font-arabic sm:text-2xl dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Itinerary */}
        <section className="lg:col-span-2" aria-labelledby="trip-itinerary-title">
          <h2 id="trip-itinerary-title" className="mb-5 flex items-center gap-2.5 text-2xl text-gray-900 dark:text-white">
            <Route className="h-5 w-5 text-primary-600 dark:text-primary-400" aria-hidden="true" />
            {t('trips.itinerary')}
          </h2>

          <div className="relative space-y-4">
            {/* The line joining the numbered stops */}
            <span aria-hidden="true" className="absolute bottom-6 start-4 top-4 w-px bg-gray-200 dark:bg-gray-800" />
            {stops.length > 0 ? (
              <ol className="space-y-4">
                {stops.map((stop, i) => (
                  <Stop
                    key={stop._id}
                    trip={trip}
                    stop={stop}
                    index={i}
                    isSaving={updateStop.isPending}
                    onSave={(s, data) => updateStop.mutateAsync({ stop: s, data })}
                    onRemove={(s) => removeStop.mutate(s)}
                  />
                ))}
              </ol>
            ) : (
              <p className="relative ps-12 text-gray-600 dark:text-gray-400">{t('trips.itineraryEmpty')}</p>
            )}
            <AddCountries
              existingIds={existingIds}
              isAdding={addCountry.isPending}
              onAdd={(country) => addCountry.mutateAsync(country)}
            />
          </div>
        </section>

        <div className="space-y-8">
          {stops.length > 0 && (
            <section className="card" aria-labelledby="trip-globe-title">
              <h2 id="trip-globe-title" className="mb-4 flex items-center gap-2.5 text-2xl text-gray-900 dark:text-white">
                <Globe className="h-5 w-5 text-primary-600 dark:text-primary-400" aria-hidden="true" />
                {t('tripGlobe.title')}
              </h2>
              <Suspense fallback={<div className="mx-auto aspect-square w-full max-w-72" />}>
                <TripGlobe stops={stops} />
              </Suspense>
            </section>
          )}
          <BudgetPanel
            budget={trip.budget}
            isSaving={update.isPending}
            onSave={(data) => update.mutateAsync({ budget: data }).then(() => toast.success(t('trips.budgetSaved')))}
          />
        </div>
      </div>
    </div>
  );
};

export default TripDetail;

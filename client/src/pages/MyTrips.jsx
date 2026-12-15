import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { tripsAPI } from '../utils/api';
import { Plus, Calendar, Clock, X, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Skeleton from '../components/Skeleton';
import TripForm from '../components/TripForm';
import LoadMore from '../components/LoadMore';
import { usePagedList } from '../hooks/usePagedList';
import { STATUS_DOT, sortStops, tripDays, tripDateRange } from '../utils/trip';

const MyTrips = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showCreateForm, setShowCreateForm] = useState(false);

  const list = usePagedList({ queryKey: ['trips'], fetchPage: tripsAPI.getAll, itemsKey: 'trips', pageSize: 12 });
  const { items: trips, isLoading } = list;

  const createMutation = useMutation({
    mutationFn: (data) => tripsAPI.create(data).then((r) => r.data),
    onSuccess: (trip) => {
      toast.success(t('trips.created'));
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      navigate(`/trips/${trip._id}`); // straight on to adding countries and a budget
    },
    onError: () => toast.error(t('trips.createError')),
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mb-3 text-4xl text-gray-900 sm:text-5xl dark:text-white">{t('trips.title')}</h1>
          <p className="max-w-2xl text-lg text-gray-600 dark:text-gray-400">{t('trips.description')}</p>
        </div>
        {!showCreateForm && (
          <button onClick={() => setShowCreateForm(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>{t('trips.newTrip')}</span>
          </button>
        )}
      </div>

      {showCreateForm && (
        <div className="card">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-2xl text-gray-900 dark:text-white">{t('trips.createNew')}</h2>
            <button
              onClick={() => setShowCreateForm(false)}
              aria-label={t('common.close')}
              className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-400"
            >
              <X className="h-6 w-6" />
            </button>
          </div>
          <TripForm
            submitLabel={t('trips.createTrip')}
            isSubmitting={createMutation.isPending}
            onCancel={() => setShowCreateForm(false)}
            onSubmit={(data) => createMutation.mutate(data)}
          />
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton variant="card" />
          <Skeleton variant="card" />
        </div>
      ) : trips.length === 0 ? (
        !showCreateForm && (
          <div className="py-12 text-center">
            <Calendar className="mx-auto mb-4 h-12 w-12 text-gray-400 dark:text-gray-500" />
            <h3 className="mb-2 text-lg font-semibold text-gray-900 dark:text-gray-100">{t('trips.noTrips')}</h3>
            <p className="mb-6 text-gray-600 dark:text-gray-400">{t('trips.noTripsDesc')}</p>
          </div>
        )
      ) : (
        <div>
          <ul className="grid gap-6 md:grid-cols-2">
            {trips.map((trip) => (
              <li key={trip._id}>
                <Link to={`/trips/${trip._id}`} className="card card-hover group flex h-full flex-col">
                  <p className="eyebrow mb-2 flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${STATUS_DOT[trip.status] || STATUS_DOT.planned}`} aria-hidden="true" />
                    {t(`trips.status.${trip.status}`)}
                  </p>
                  <h2 className="break-words text-2xl text-gray-900 group-hover:text-primary-700 dark:text-white dark:group-hover:text-primary-300">
                    {trip.title}
                  </h2>
                  {trip.description && (
                    <p className="mt-2 line-clamp-2 text-gray-600 dark:text-gray-400">{trip.description}</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="chip"><Calendar className="h-3.5 w-3.5" />{tripDateRange(trip.startDate, trip.endDate)}</span>
                    <span className="chip"><Clock className="h-3.5 w-3.5" />{t('trips.days', { count: tripDays(trip) })}</span>
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-3 pt-5">
                    {trip.countries?.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {sortStops(trip.countries).slice(0, 8).map((stop) => (
                          <img
                            key={stop._id}
                            src={stop.country.flag}
                            alt={stop.country.name}
                            title={stop.country.name}
                            loading="lazy"
                            className="h-5 w-7 rounded-xs object-cover ring-1 ring-gray-900/10 dark:ring-white/10"
                          />
                        ))}
                        {trip.countries.length > 8 && (
                          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">+{trip.countries.length - 8}</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-sm text-gray-500 dark:text-gray-400">{t('trips.countriesCount', { count: 0 })}</span>
                    )}
                    <span className="flex items-center gap-1 text-sm font-semibold text-primary-600 dark:text-primary-400">
                      {t('trips.view')}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <LoadMore list={list} />
        </div>
      )}
    </div>
  );
};

export default MyTrips;

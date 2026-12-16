import React, { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { usersAPI } from '../../utils/api';

const splitList = (value) => value.split(',').map(s => s.trim()).filter(Boolean);

// "Mark as visited" form for one country.
const AddVisitModal = ({ countryId, onClose }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const id = useId();
  const [form, setForm] = useState({
    visitDate: '',
    duration: '',
    notes: '',
    rating: 5,
    cities: '',
    activities: ''
  });
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const addVisit = useMutation({
    mutationFn: (data) => usersAPI.addVisitedCountry(data),
    onSuccess: () => {
      toast.success(t('countryDetail.addedToVisited'));
      onClose();
      queryClient.invalidateQueries({ queryKey: ['visited-countries'] });
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    },
    onError: () => toast.error(t('countryDetail.visitedAddError')),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    addVisit.mutate({
      countryId,
      ...form,
      cities: splitList(form.cities),
      activities: splitList(form.activities),
    });
  };

  const labelClass = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 !mt-0">
      <div role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md">
        <div className="flex justify-between items-center mb-4">
          <h2 id={`${id}-title`} className="text-xl font-bold text-gray-900 dark:text-gray-100">{t('countryDetail.addVisit')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-400"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor={`${id}-visitDate`} className={labelClass}>{t('countryDetail.visitDate')}</label>
            <input id={`${id}-visitDate`} type="date" required value={form.visitDate} onChange={set('visitDate')} className="input-field" />
          </div>

          <div>
            <label htmlFor={`${id}-duration`} className={labelClass}>{t('countryDetail.duration')}</label>
            <input id={`${id}-duration`} type="number" value={form.duration} onChange={set('duration')} className="input-field" />
          </div>

          <div>
            <label htmlFor={`${id}-rating`} className={labelClass}>{t('countryDetail.rating')}</label>
            <select
              id={`${id}-rating`}
              value={form.rating}
              onChange={(e) => setForm({ ...form, rating: parseInt(e.target.value) })}
              className="input-field"
            >
              {[1, 2, 3, 4, 5].map(n => (
                <option key={n} value={n}>{t('countryDetail.starRating', { count: n })}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${id}-cities`} className={labelClass}>{t('countryDetail.citiesVisited')}</label>
            <input
              id={`${id}-cities`}
              type="text"
              value={form.cities}
              onChange={set('cities')}
              className="input-field"
              placeholder={t('countryDetail.citiesPlaceholder')}
            />
          </div>

          <div>
            <label htmlFor={`${id}-activities`} className={labelClass}>{t('countryDetail.activities')}</label>
            <input
              id={`${id}-activities`}
              type="text"
              value={form.activities}
              onChange={set('activities')}
              className="input-field"
              placeholder={t('countryDetail.activitiesPlaceholder')}
            />
          </div>

          <div>
            <label htmlFor={`${id}-notes`} className={labelClass}>{t('countryDetail.notes')}</label>
            <textarea
              id={`${id}-notes`}
              value={form.notes}
              onChange={set('notes')}
              className="input-field"
              rows={3}
              placeholder={t('countryDetail.notesPlaceholder')}
            />
          </div>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="btn-secondary">
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={addVisit.isPending} className="btn-primary">
              {addVisit.isPending ? t('countryDetail.adding') : t('countryDetail.addVisit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddVisitModal;

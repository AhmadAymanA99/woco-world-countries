import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

export const TRIP_STATUSES = ['planned', 'in-progress', 'completed', 'cancelled'];

/** "2026-05-01T00:00:00.000Z" -> "2026-05-01", the value a date input expects. */
export const toDateInput = (date) => (date ? String(date).slice(0, 10) : '');

const EMPTY = { title: '', description: '', startDate: '', endDate: '', status: 'planned' };

const fromTrip = (trip) =>
  trip
    ? {
        title: trip.title || '',
        description: trip.description || '',
        startDate: toDateInput(trip.startDate),
        endDate: toDateInput(trip.endDate),
        status: trip.status || 'planned',
      }
    : EMPTY;

const labelClass = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

/** Create/edit form for a trip's details (not its countries or budget). */
const TripForm = ({ initial, onSubmit, onCancel, submitLabel, isSubmitting, showStatus = false }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => fromTrip(initial));
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const datesInvalid = form.startDate && form.endDate && form.endDate < form.startDate;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (datesInvalid) return;
        const data = { ...form, title: form.title.trim(), description: form.description.trim() };
        if (!showStatus) delete data.status;
        onSubmit(data);
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor="trip-title" className={labelClass}>{t('trips.titleRequired')}</label>
        <input
          id="trip-title"
          type="text"
          required
          maxLength={200}
          value={form.title}
          onChange={set('title')}
          className="input-field"
          placeholder={t('trips.titlePlaceholder')}
        />
      </div>
      <div>
        <label htmlFor="trip-description" className={labelClass}>{t('trips.descriptionLabel')}</label>
        <textarea
          id="trip-description"
          maxLength={5000}
          value={form.description}
          onChange={set('description')}
          className="input-field"
          rows={3}
          placeholder={t('trips.descriptionPlaceholder')}
        />
      </div>
      <div className={`grid gap-4 ${showStatus ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        <div>
          <label htmlFor="trip-start" className={labelClass}>{t('trips.startDate')} *</label>
          <input id="trip-start" type="date" required value={form.startDate} onChange={set('startDate')} className="input-field" />
        </div>
        <div>
          <label htmlFor="trip-end" className={labelClass}>{t('trips.endDate')} *</label>
          <input
            id="trip-end"
            type="date"
            required
            min={form.startDate || undefined}
            value={form.endDate}
            onChange={set('endDate')}
            className="input-field"
            aria-invalid={Boolean(datesInvalid)}
            aria-describedby={datesInvalid ? 'trip-dates-error' : undefined}
          />
        </div>
        {showStatus && (
          <div>
            <label htmlFor="trip-status" className={labelClass}>{t('trips.statusLabel')}</label>
            <select id="trip-status" value={form.status} onChange={set('status')} className="input-field">
              {TRIP_STATUSES.map((s) => (
                <option key={s} value={s}>{t(`trips.status.${s}`)}</option>
              ))}
            </select>
          </div>
        )}
      </div>
      {datesInvalid && (
        <p id="trip-dates-error" className="text-sm text-red-600 dark:text-red-400">{t('trips.datesInvalid')}</p>
      )}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="btn-secondary">{t('common.cancel')}</button>
        <button type="submit" className="btn-primary" disabled={isSubmitting || datesInvalid}>{submitLabel}</button>
      </div>
    </form>
  );
};

export default TripForm;

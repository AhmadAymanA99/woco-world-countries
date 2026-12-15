import { formatDate } from './format';

const DAY = 86_400_000;

/** Status colour for the small dot beside a trip's status. */
export const STATUS_DOT = {
  planned: 'bg-primary-500',
  'in-progress': 'bg-amber-500',
  completed: 'bg-emerald-500',
  cancelled: 'bg-gray-400',
};

/** Trip dates are stored as UTC midnight: show them in UTC so they never shift a day. */
export const showTripDate = (date, options) => formatDate(date, { timeZone: 'UTC', ...options });

/** Length of a trip in days, counting both the first and the last day. */
export const tripDays = (trip) => Math.round((Date.parse(trip.endDate) - Date.parse(trip.startDate)) / DAY) + 1;

/** "In 12 days", "Day 3 of 10" or "Finished", relative to the local calendar day. */
export const tripTiming = (trip, t, now = new Date()) => {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const start = Date.parse(trip.startDate);
  const end = Date.parse(trip.endDate);
  if (today < start) return t('trips.startsIn', { count: Math.round((start - today) / DAY) });
  if (today <= end) return t('trips.dayOf', { day: Math.round((today - start) / DAY) + 1, total: tripDays(trip) });
  return t('trips.finished');
};

/** "1 May 2026 – 20 May 2026", or one date when only one is set. */
export const tripDateRange = (start, end) => {
  if (start && end) return `${showTripDate(start)} – ${showTripDate(end)}`;
  return showTripDate(start || end);
};

/** Dated stops first, in date order; undated ones keep the order they were added in. */
export const sortStops = (stops) =>
  stops
    .map((stop, i) => ({ stop, i }))
    .sort((a, b) => {
      const da = a.stop.startDate ? Date.parse(a.stop.startDate) : Infinity;
      const db = b.stop.startDate ? Date.parse(b.stop.startDate) : Infinity;
      return da - db || a.i - b.i;
    })
    .map(({ stop }) => stop);

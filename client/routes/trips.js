const express = require('express');
const mongoose = require('mongoose');
const { body, validationResult } = require('express-validator');
const Trip = require('../models/Trip');
const Country = require('../models/Country');
const auth = require('../middleware/auth');
const { pick, pageParams, pageInfo } = require('../utils/helpers');
const { localizeCountry } = require('../utils/localizeCountry');

const router = express.Router();

const STATUSES = ['planned', 'in-progress', 'completed', 'cancelled'];
const VISIBILITIES = ['public', 'private', 'friends'];
const COUNTRY_FIELDS = 'name code flag continent capital';

/** A trip as JSON, with each country localized and given its URL slug. */
function tripJSON(trip, lang) {
  const data = trip.toObject();
  data.countries = (data.countries || [])
    .filter((stop) => stop.country) // a country that no longer exists
    .map((stop) => ({ ...stop, country: localizeCountry(stop.country, lang) }));
  return data;
}

/** The signed-in user's trip, or null. Malformed IDs count as not found. */
function findOwnTrip(req) {
  if (!mongoose.isValidObjectId(req.params.id)) return null;
  return Trip.findOne({ _id: req.params.id, user: req.user._id });
}

const send = async (req, res, trip, status = 200) => {
  await trip.populate('countries.country', COUNTRY_FIELDS);
  res.status(status).json(tripJSON(trip, req.language));
};

const fail = (res) => (errors) => res.status(400).json({ errors });

/** Only the fields a user may set on their trip. */
function cleanTripInput(input) {
  const data = pick(input, ['title', 'description', 'startDate', 'endDate', 'status', 'visibility']);
  if (input.budget && typeof input.budget === 'object') {
    data.budget = pick(input.budget, ['total', 'currency', 'breakdown']);
    if (Array.isArray(data.budget.breakdown)) {
      data.budget.breakdown = data.budget.breakdown.map((b) => pick(b, ['category', 'amount', 'notes']));
    }
  }
  if (Array.isArray(input.countries)) {
    data.countries = input.countries.map((c) => pick(c, ['country', 'startDate', 'endDate', 'notes', 'budget', 'currency']));
  }
  return data;
}

const tripValidators = (optional = false) => {
  const v = (field) => (optional ? body(field).optional() : body(field));
  return [
    v('title').isString().trim().isLength({ min: 1, max: 200 }),
    v('startDate').isISO8601(),
    v('endDate').isISO8601(),
    body('description').optional().isString().isLength({ max: 5000 }),
    body('status').optional().isIn(STATUSES),
    body('visibility').optional().isIn(VISIBILITIES),
    body('countries').optional().isArray({ max: 50 }),
    body('countries.*.country').optional().isMongoId(),
    body('budget.total').optional({ values: 'null' }).isFloat({ min: 0, max: 1e9 }),
    body('budget.currency').optional().isString().isLength({ min: 3, max: 3 }),
    body('budget.breakdown').optional().isArray({ max: 30 }),
    body('budget.breakdown.*.category').optional().isString().isLength({ max: 50 }),
    body('budget.breakdown.*.amount').optional().isFloat({ min: 0, max: 1e9 }),
    body('budget.breakdown.*.notes').optional().isString().isLength({ max: 500 }),
    body('endDate').optional().custom((end, { req }) => {
      if (req.body.startDate && new Date(end) < new Date(req.body.startDate)) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),
  ];
};

// Get user's trips
router.get('/', auth, async (req, res) => {
  try {
    const paging = pageParams(req.query, { def: 12 });
    const query = { user: req.user._id };
    if (req.query.status) query.status = String(req.query.status);

    const [trips, total] = await Promise.all([
      Trip.find(query)
        .populate('countries.country', COUNTRY_FIELDS)
        .sort({ startDate: -1, _id: -1 })
        .skip(paging.skip)
        .limit(paging.limit),
      Trip.countDocuments(query),
    ]);

    res.json({ trips: trips.map((trip) => tripJSON(trip, req.language)), ...pageInfo(total, paging) });
  } catch (error) {
    console.error('Get trips error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

// Get single trip
router.get('/:id', auth, async (req, res) => {
  try {
    const trip = await findOwnTrip(req);
    if (!trip) {
      return res.status(404).json({ message: req.t('trips.notFound') });
    }

    await send(req, res, trip);
  } catch (error) {
    console.error('Get trip error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

// Create trip
router.post('/', auth, tripValidators(), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const trip = new Trip({
      status: 'planned',
      visibility: 'private',
      ...cleanTripInput(req.body),
      user: req.user._id
    });

    await trip.save();
    await send(req, res, trip, 201);
  } catch (error) {
    console.error('Create trip error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

// Update trip
router.put('/:id', auth, tripValidators(true), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const trip = await findOwnTrip(req);
    if (!trip) {
      return res.status(404).json({ message: req.t('trips.notFound') });
    }

    Object.assign(trip, cleanTripInput(req.body));
    // Checked here too, because an edit may change only one of the two dates.
    if (trip.endDate < trip.startDate) {
      return fail(res)([{ path: 'endDate', msg: 'End date must be after start date' }]);
    }
    await trip.save();
    await send(req, res, trip);
  } catch (error) {
    console.error('Update trip error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

// Delete trip
router.delete('/:id', auth, async (req, res) => {
  try {
    const trip = await findOwnTrip(req);
    if (!trip) {
      return res.status(404).json({ message: req.t('trips.notFound') });
    }

    await trip.deleteOne();
    res.json({ message: req.t('trips.deleted') });
  } catch (error) {
    console.error('Delete trip error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

const stopValidators = [
  body('startDate').optional({ values: 'falsy' }).isISO8601(),
  body('endDate').optional({ values: 'falsy' }).isISO8601(),
  body('notes').optional().isString().isLength({ max: 2000 }),
  body('budget').optional({ values: 'null' }).isFloat({ min: 0, max: 1e9 }),
];

/** The fields of a stop that a user may set; an empty date or budget clears it. */
function cleanStopInput(input) {
  const data = pick(input, ['startDate', 'endDate', 'notes', 'budget']);
  for (const key of ['startDate', 'endDate', 'budget']) {
    if (data[key] === '' || data[key] === null) data[key] = undefined;
  }
  return data;
}

const badStopDates = (stop) => stop.startDate && stop.endDate && new Date(stop.endDate) < new Date(stop.startDate);

// Add country to trip
router.post('/:id/countries', auth, [body('countryId').isMongoId(), ...stopValidators], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return fail(res)(errors.array());

    const trip = await findOwnTrip(req);
    if (!trip) {
      return res.status(404).json({ message: req.t('trips.notFound') });
    }

    const country = await Country.findById(req.body.countryId);
    if (!country) {
      return res.status(404).json({ message: req.t('trips.countryNotFound') });
    }
    if (trip.countries.some((stop) => String(stop.country) === String(country._id))) {
      return res.status(409).json({ message: req.t('trips.countryAlreadyAdded') });
    }
    if (trip.countries.length >= 50) {
      return fail(res)([{ path: 'countries', msg: 'A trip can have at most 50 countries' }]);
    }

    const stop = cleanStopInput(req.body);
    if (badStopDates(stop)) return fail(res)([{ path: 'endDate', msg: 'End date must be after start date' }]);
    trip.countries.push({ country: country._id, ...stop });

    await trip.save();
    await send(req, res, trip);
  } catch (error) {
    console.error('Add country to trip error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

// Update a country stop: its dates, notes and budget
router.put('/:id/countries/:stopId', auth, stopValidators, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return fail(res)(errors.array());

    const trip = await findOwnTrip(req);
    const stop = trip && mongoose.isValidObjectId(req.params.stopId) && trip.countries.id(req.params.stopId);
    if (!stop) {
      return res.status(404).json({ message: req.t('trips.notFound') });
    }

    stop.set(cleanStopInput(req.body));
    if (badStopDates(stop)) return fail(res)([{ path: 'endDate', msg: 'End date must be after start date' }]);

    await trip.save();
    await send(req, res, trip);
  } catch (error) {
    console.error('Update trip country error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

// Remove a country stop from a trip
router.delete('/:id/countries/:stopId', auth, async (req, res) => {
  try {
    const trip = await findOwnTrip(req);
    const stop = trip && mongoose.isValidObjectId(req.params.stopId) && trip.countries.id(req.params.stopId);
    if (!stop) {
      return res.status(404).json({ message: req.t('trips.notFound') });
    }

    stop.deleteOne();
    await trip.save();
    await send(req, res, trip);
  } catch (error) {
    console.error('Remove trip country error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

module.exports = router;

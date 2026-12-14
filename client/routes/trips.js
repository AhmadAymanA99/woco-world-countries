const express = require('express');
const { body, validationResult } = require('express-validator');
const Trip = require('../models/Trip');
const Country = require('../models/Country');
const auth = require('../middleware/auth');
const { pick } = require('../utils/helpers');

const router = express.Router();

const STATUSES = ['planned', 'in-progress', 'completed', 'cancelled'];
const VISIBILITIES = ['public', 'private', 'friends'];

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
    body('budget.total').optional().isFloat({ min: 0 }),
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
    const { status } = req.query;
    let query = { user: req.user._id };
    if (status) query.status = status;

    const trips = await Trip.find(query)
      .populate('countries.country', 'name code flag')
      .sort({ startDate: -1 });

    res.json(trips);
  } catch (error) {
    console.error('Get trips error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

// Get single trip
router.get('/:id', auth, async (req, res) => {
  try {
    const trip = await Trip.findOne({ 
      _id: req.params.id,
      user: req.user._id 
    }).populate('countries.country', 'name code flag continent capital');

    if (!trip) {
      return res.status(404).json({ message: req.t('trips.notFound') });
    }

    res.json(trip);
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
    await trip.populate('countries.country', 'name code flag');

    res.status(201).json(trip);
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

    const trip = await Trip.findOne({ 
      _id: req.params.id,
      user: req.user._id 
    });

    if (!trip) {
      return res.status(404).json({ message: req.t('trips.notFound') });
    }

    Object.assign(trip, cleanTripInput(req.body));
    await trip.save();
    await trip.populate('countries.country', 'name code flag');

    res.json(trip);
  } catch (error) {
    console.error('Update trip error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

// Delete trip
router.delete('/:id', auth, async (req, res) => {
  try {
    const trip = await Trip.findOne({ 
      _id: req.params.id,
      user: req.user._id 
    });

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

// Add country to trip
router.post('/:id/countries', auth, [
  body('countryId').isMongoId(),
  body('startDate').optional().isISO8601(),
  body('endDate').optional().isISO8601(),
  body('notes').optional().isString().isLength({ max: 2000 }),
  body('budget').optional().isFloat({ min: 0 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const trip = await Trip.findOne({ 
      _id: req.params.id,
      user: req.user._id 
    });

    if (!trip) {
      return res.status(404).json({ message: req.t('trips.notFound') });
    }

    const country = await Country.findById(req.body.countryId);
    if (!country) {
      return res.status(404).json({ message: req.t('trips.countryNotFound') });
    }

    trip.countries.push({
      country: req.body.countryId,
      startDate: req.body.startDate,
      endDate: req.body.endDate,
      notes: req.body.notes,
      budget: req.body.budget,
      currency: req.body.currency || 'USD'
    });

    await trip.save();
    await trip.populate('countries.country', 'name code flag');

    res.json(trip);
  } catch (error) {
    console.error('Add country to trip error:', error);
    res.status(500).json({ message: req.t('trips.serverError') });
  }
});

module.exports = router;


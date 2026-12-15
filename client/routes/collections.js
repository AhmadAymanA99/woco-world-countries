const express = require('express');
const { body, validationResult } = require('express-validator');
const Collection = require('../models/Collection');
const Country = require('../models/Country');
const auth = require('../middleware/auth');
const { localizeCountry } = require('../utils/localizeCountry');
const { pick, pageParams, pageInfo } = require('../utils/helpers');

const CATEGORIES = ['custom', 'islands', 'landlocked', 'coastal', 'mountains', 'deserts', 'cities', 'heritage', 'adventure', 'other'];
const EDITABLE_FIELDS = ['name', 'description', 'countries', 'category', 'visibility', 'coverImage'];

const collectionValidators = (optional = false) => [
  (optional ? body('name').optional() : body('name')).isString().trim().isLength({ min: 1, max: 100 }),
  body('description').optional().isString().isLength({ max: 500 }),
  body('category').optional().isIn(CATEGORIES),
  body('visibility').optional().isIn(['public', 'private', 'friends']),
  body('countries').optional().isArray({ max: 300 }),
  body('countries.*').optional().isMongoId()
];

const MAX_COUNTRIES = 300;

/** Allowed fields with duplicate country ids removed. */
const cleanCollectionInput = (body) => {
  const data = pick(body, EDITABLE_FIELDS);
  if (Array.isArray(data.countries)) data.countries = [...new Set(data.countries.map(String))];
  return data;
};

const localizeCollection = (collection, lang) => {
  const obj = collection.toObject ? collection.toObject() : collection;
  if (Array.isArray(obj.countries)) obj.countries = obj.countries.map((c) => (c ? localizeCountry(c, lang) : c));
  return obj;
};

const router = express.Router();

// Get public collections
router.get('/', async (req, res) => {
  try {
    const paging = pageParams(req.query);
    const { category, user } = req.query;

    const query = { visibility: 'public' };
    if (category) query.category = String(category);
    if (user) query.user = String(user);

    const [collections, total] = await Promise.all([
      Collection.find(query)
        .populate('user', 'username firstName lastName avatar')
        .populate('countries', 'name code flag')
        .sort({ createdAt: -1, _id: -1 })
        .skip(paging.skip)
        .limit(paging.limit)
        .lean(),
      Collection.countDocuments(query)
    ]);

    res.json({ collections: collections.map((c) => localizeCollection(c, req.language)), ...pageInfo(total, paging) });
  } catch (error) {
    console.error('Get collections error:', error);
    res.status(500).json({ message: req.t('collections.serverError') });
  }
});

// Get user's collections, a page at a time
router.get('/my-collections', auth, async (req, res) => {
  try {
    const paging = pageParams(req.query);
    const query = { user: req.user._id };
    const [collections, total] = await Promise.all([
      Collection.find(query)
        .populate('countries', 'name code flag')
        .sort({ createdAt: -1, _id: -1 })
        .skip(paging.skip)
        .limit(paging.limit)
        .lean(),
      Collection.countDocuments(query)
    ]);

    res.json({ collections: collections.map((c) => localizeCollection(c, req.language)), ...pageInfo(total, paging) });
  } catch (error) {
    console.error('Get my collections error:', error);
    res.status(500).json({ message: req.t('collections.serverError') });
  }
});

// All of the user's collections in brief (name and country ids), for the
// "add to collection" menu, which needs every one to show what a country is in.
router.get('/my-collections/summary', auth, async (req, res) => {
  try {
    const collections = await Collection.find({ user: req.user._id })
      .select('name countries')
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    res.json(collections);
  } catch (error) {
    console.error('Get my collections error:', error);
    res.status(500).json({ message: req.t('collections.serverError') });
  }
});

// Get single collection
router.get('/:id', auth.optional, async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id)
      .populate('user', 'username firstName lastName avatar bio')
      .populate('countries', 'name code flag continent capital')
      .lean();

    const isOwner = collection && req.user && String(collection.user?._id) === String(req.user._id);
    if (!collection || (collection.visibility !== 'public' && !isOwner)) {
      return res.status(404).json({ message: req.t('collections.notFound') });
    }

    res.json(localizeCollection(collection, req.language));
  } catch (error) {
    console.error('Get collection error:', error);
    res.status(500).json({ message: req.t('collections.serverError') });
  }
});

// Create collection
router.post('/', auth, collectionValidators(), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const collection = new Collection({
      category: 'custom',
      visibility: 'public',
      ...cleanCollectionInput(req.body),
      user: req.user._id
    });

    await collection.save();
    await collection.populate('countries', 'name code flag');

    res.status(201).json(collection);
  } catch (error) {
    console.error('Create collection error:', error);
    res.status(500).json({ message: req.t('collections.serverError') });
  }
});

// Update collection
router.put('/:id', auth, collectionValidators(true), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const collection = await Collection.findById(req.params.id);
    if (!collection) {
      return res.status(404).json({ message: req.t('collections.notFound') });
    }

    if (collection.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: req.t('collections.notAuthorized') });
    }

    Object.assign(collection, cleanCollectionInput(req.body));
    await collection.save();
    await collection.populate('countries', 'name code flag');

    res.json(collection);
  } catch (error) {
    console.error('Update collection error:', error);
    res.status(500).json({ message: req.t('collections.serverError') });
  }
});

// Delete collection
router.delete('/:id', auth, async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id);
    if (!collection) {
      return res.status(404).json({ message: req.t('collections.notFound') });
    }

    if (collection.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: req.t('collections.notAuthorized') });
    }

    await collection.deleteOne();
    res.json({ message: req.t('collections.deleted') });
  } catch (error) {
    console.error('Delete collection error:', error);
    res.status(500).json({ message: req.t('collections.serverError') });
  }
});

// Add country to collection
router.post('/:id/countries/:countryId', auth, async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id);
    if (!collection) {
      return res.status(404).json({ message: req.t('collections.notFound') });
    }

    if (collection.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: req.t('collections.notAuthorized') });
    }

    const country = await Country.findById(req.params.countryId);
    if (!country) {
      return res.status(404).json({ message: req.t('collections.countryNotFound') });
    }

    const alreadyIn = collection.countries.some((id) => String(id) === req.params.countryId);
    if (!alreadyIn && collection.countries.length >= MAX_COUNTRIES) {
      return res.status(400).json({ message: req.t('collections.serverError') });
    }
    if (!alreadyIn) {
      collection.countries.push(req.params.countryId);
      await collection.save();
    }

    await collection.populate('countries', 'name code flag');
    res.json(collection);
  } catch (error) {
    console.error('Add country to collection error:', error);
    res.status(500).json({ message: req.t('collections.serverError') });
  }
});

// Remove country from collection
router.delete('/:id/countries/:countryId', auth, async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id);
    if (!collection) {
      return res.status(404).json({ message: req.t('collections.notFound') });
    }

    if (collection.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: req.t('collections.notAuthorized') });
    }

    collection.countries = collection.countries.filter(
      id => id.toString() !== req.params.countryId
    );
    await collection.save();

    await collection.populate('countries', 'name code flag');
    res.json(collection);
  } catch (error) {
    console.error('Remove country from collection error:', error);
    res.status(500).json({ message: req.t('collections.serverError') });
  }
});

module.exports = router;


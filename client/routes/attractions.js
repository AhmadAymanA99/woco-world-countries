const express = require('express');
const mongoose = require('mongoose');
const { body, validationResult } = require('express-validator');
const Country = require('../models/Country');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');
const { localizeCountry } = require('../utils/localizeCountry');
const { slugify } = require('../utils/slug');
const { pick, uploadImage, isCloudinaryConfigured } = require('../utils/helpers');

const router = express.Router();

const TEXT_FIELDS = ['name', 'description', 'location', 'category', 'openingHours', 'admissionFee', 'website'];
const CATEGORIES = ['historical', 'natural', 'cultural', 'religious', 'adventure', 'beach', 'mountain', 'city', 'other'];
const MAX_IMAGES = 20;

const blank = (v) => v === null || v === undefined || v === '';

const attractionValidators = (optional = false) => [
  (optional ? body('name').optional() : body('name')).isString().trim().isLength({ min: 1, max: 200 }),
  body('description').optional().isString().isLength({ max: 5000 }),
  body('location').optional().isString().isLength({ max: 300 }),
  body('openingHours').optional().isString().isLength({ max: 300 }),
  body('admissionFee').optional().isString().isLength({ max: 300 }),
  body('latitude').optional({ values: 'falsy' }).isFloat({ min: -90, max: 90 }),
  body('longitude').optional({ values: 'falsy' }).isFloat({ min: -180, max: 180 }),
  body('category').optional({ values: 'falsy' }).isIn(CATEGORIES),
  body('rating').optional({ values: 'falsy' }).isInt({ min: 1, max: 5 }),
  body('website').optional({ values: 'falsy' }).isURL({ protocols: ['http', 'https'], require_protocol: true }),
  body().custom((b) => {
    // Coordinates come as a pair: both set, or both cleared.
    if (blank(b.latitude) !== blank(b.longitude)) throw new Error('Latitude and longitude go together');
    return true;
  }),
];

const invalid = (req, res) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ errors: errors.array() });
  return true;
};

/**
 * Apply the fields present in `input` to an attraction. An empty value clears an optional field,
 * and the coordinates are set or cleared as a pair.
 */
function applyFields(attraction, input) {
  for (const [key, value] of Object.entries(pick(input, [...TEXT_FIELDS, 'rating']))) {
    const v = typeof value === 'string' ? value.trim() : value;
    attraction[key] = blank(v) && key !== 'name' ? undefined : key === 'rating' ? Number(v) : v;
  }
  if ('latitude' in input || 'longitude' in input) {
    attraction.coordinates = blank(input.latitude)
      ? undefined
      : { latitude: Number(input.latitude), longitude: Number(input.longitude) };
  }
}

/** Loads the country and, when the route names one, the attraction. Sends the 404 itself. */
async function load(req, res) {
  const { countryId, attractionId } = req.params;
  const country = mongoose.isValidObjectId(countryId) ? await Country.findById(countryId) : null;
  if (!country) {
    res.status(404).json({ message: req.t('attractions.countryNotFound') });
    return {};
  }
  if (attractionId === undefined) return { country };
  const attraction = mongoose.isValidObjectId(attractionId) ? country.touristAttractions.id(attractionId) : null;
  if (!attraction) {
    res.status(404).json({ message: req.t('attractions.notFound') });
    return {};
  }
  return { country, attraction };
}

// Get attractions for a country
router.get('/country/:countryId', async (req, res) => {
  const { country } = await load(req, res);
  if (!country) return;
  const localized = localizeCountry(country, req.language);
  res.json({ country: localized.name, code: localized.code, attractions: localized.touristAttractions || [] });
});

// Admin: a country's attractions as stored (untranslated), plus what the editor needs to know
router.get('/admin/country/:countryId', auth, auth.admin, async (req, res) => {
  const { country } = await load(req, res);
  if (!country) return;
  res.json({
    country: { _id: country._id, name: country.name, code: country.code, flag: country.flag, slug: slugify(country.name) },
    attractions: country.touristAttractions,
    categories: CATEGORIES,
    uploadsEnabled: isCloudinaryConfigured(),
  });
});

// Add an attraction
router.post('/country/:countryId', auth, auth.admin, attractionValidators(), async (req, res) => {
  if (invalid(req, res)) return;
  const { country } = await load(req, res);
  if (!country) return;

  country.touristAttractions.push({ name: req.body.name.trim(), images: [] });
  const attraction = country.touristAttractions[country.touristAttractions.length - 1];
  applyFields(attraction, req.body);
  await country.save();

  res.status(201).json({ message: req.t('attractions.added'), attraction });
});

// Update an attraction
router.put('/country/:countryId/attractions/:attractionId', auth, auth.admin, attractionValidators(true), async (req, res) => {
  if (invalid(req, res)) return;
  const { country, attraction } = await load(req, res);
  if (!attraction) return;

  applyFields(attraction, req.body);
  await country.save();
  res.json({ message: req.t('attractions.updated'), attraction });
});

// Delete an attraction
router.delete('/country/:countryId/attractions/:attractionId', auth, auth.admin, async (req, res) => {
  const { country, attraction } = await load(req, res);
  if (!attraction) return;

  attraction.deleteOne();
  await country.save();
  res.json({ message: req.t('attractions.deleted') });
});

// Add an image: an uploaded file (stored on Cloudinary) or the https address of an image
router.post(
  '/country/:countryId/attractions/:attractionId/images',
  auth,
  auth.admin,
  upload.single('image'),
  body('url').optional().isURL({ protocols: ['https'], require_protocol: true }),
  body('caption').optional().isString().isLength({ max: 300 }),
  async (req, res) => {
    if (invalid(req, res)) return;
    if (!req.file && !req.body.url) return res.status(400).json({ message: req.t('attractions.noImage') });
    if (req.file && !isCloudinaryConfigured()) {
      return res.status(503).json({ message: req.t('server.uploadsUnavailable') });
    }

    const { country, attraction } = await load(req, res);
    if (!attraction) return;
    if (attraction.images.length >= MAX_IMAGES) {
      return res.status(400).json({ message: req.t('attractions.tooManyImages', { max: MAX_IMAGES }) });
    }

    let url = req.body.url;
    if (req.file) {
      try {
        url = (await uploadImage(req.file.buffer, `woco/attractions/${country._id}/${attraction._id}`)).secure_url;
      } catch (error) {
        console.error('Cloudinary upload error:', error);
        return res.status(502).json({ message: req.t('attractions.imageUploadFailed') });
      }
    }

    attraction.images.push({ url, caption: String(req.body.caption || '').trim() });
    if (!attraction.imageUrl) attraction.imageUrl = url;
    await country.save();

    res.status(201).json({ message: req.t('attractions.imageAdded'), attraction });
  }
);

// Remove an image (the file stays on Cloudinary)
router.delete('/country/:countryId/attractions/:attractionId/images/:imageId', auth, auth.admin, async (req, res) => {
  const { country, attraction } = await load(req, res);
  if (!attraction) return;
  const image = mongoose.isValidObjectId(req.params.imageId) && attraction.images.id(req.params.imageId);
  if (!image) return res.status(404).json({ message: req.t('attractions.imageNotFound') });

  const { url } = image;
  image.deleteOne();
  // The older single-image field follows the gallery, so the removed picture doesn't linger.
  if (attraction.imageUrl === url) attraction.imageUrl = attraction.images[0]?.url;
  await country.save();
  res.json({ message: req.t('attractions.imageRemoved'), attraction });
});

module.exports = router;

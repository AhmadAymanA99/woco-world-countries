const express = require('express');
const { body, validationResult } = require('express-validator');
const Country = require('../models/Country');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');
const { localizeCountry } = require('../utils/localizeCountry');
const { pick, uploadImage, isCloudinaryConfigured } = require('../utils/helpers');

const router = express.Router();

const ATTRACTION_FIELDS = ['name', 'description', 'location', 'category', 'rating', 'openingHours', 'admissionFee', 'website'];
const CATEGORIES = ['historical', 'natural', 'cultural', 'religious', 'adventure', 'beach', 'mountain', 'city', 'other'];

const attractionValidators = (optional = false) => [
  (optional ? body('name').optional() : body('name')).isString().trim().isLength({ min: 1, max: 200 }),
  body('description').optional().isString().isLength({ max: 5000 }),
  body('location').optional().isString().isLength({ max: 300 }),
  body('latitude').optional().isFloat({ min: -90, max: 90 }),
  body('longitude').optional().isFloat({ min: -180, max: 180 }),
  body('category').optional().isIn(CATEGORIES),
  body('rating').optional().isInt({ min: 1, max: 5 }),
  body('website').optional({ values: 'falsy' }).isURL({ protocols: ['http', 'https'] })
];

// Get attractions for a country
router.get('/country/:countryId', async (req, res) => {
  try {
    const country = await Country.findById(req.params.countryId)
      .select('touristAttractions name code');
    
    if (!country) {
      return res.status(404).json({ message: req.t('attractions.countryNotFound') });
    }
    
    // Localize the country data
    const localizedCountry = localizeCountry(country, req.language);
    
    res.json({
      country: localizedCountry.name,
      code: localizedCountry.code,
      attractions: localizedCountry.touristAttractions || []
    });
  } catch (error) {
    console.error('Get attractions error:', error);
    res.status(500).json({ message: req.t('attractions.serverError') });
  }
});

// Add attraction to country
router.post('/country/:countryId', auth, auth.admin, attractionValidators(), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const country = await Country.findById(req.params.countryId);
    if (!country) {
      return res.status(404).json({ message: req.t('attractions.countryNotFound') });
    }

    const { latitude, longitude } = req.body;
    const attraction = { ...pick(req.body, ATTRACTION_FIELDS), images: [] };

    if (latitude != null && longitude != null) {
      attraction.coordinates = { latitude, longitude };
    }

    country.touristAttractions.push(attraction);
    await country.save();

    res.status(201).json({
      message: req.t('attractions.added'),
      attraction: country.touristAttractions[country.touristAttractions.length - 1]
    });
  } catch (error) {
    console.error('Add attraction error:', error);
    res.status(500).json({ message: req.t('attractions.serverError') });
  }
});

// Update attraction
router.put('/country/:countryId/attraction/:attractionIndex', auth, auth.admin, attractionValidators(true), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const country = await Country.findById(req.params.countryId);
    if (!country) {
      return res.status(404).json({ message: req.t('attractions.countryNotFound') });
    }

    const attractionIndex = parseInt(req.params.attractionIndex);
    if (!(attractionIndex >= 0 && attractionIndex < country.touristAttractions.length)) {
      return res.status(404).json({ message: req.t('attractions.notFound') });
    }

    const update = pick(req.body, ATTRACTION_FIELDS);
    if (req.body.latitude != null && req.body.longitude != null) {
      update.coordinates = { latitude: req.body.latitude, longitude: req.body.longitude };
    }
    Object.assign(country.touristAttractions[attractionIndex], update);
    await country.save();

    res.json({
      message: req.t('attractions.updated'),
      attraction: country.touristAttractions[attractionIndex]
    });
  } catch (error) {
    console.error('Update attraction error:', error);
    res.status(500).json({ message: req.t('attractions.serverError') });
  }
});

// Delete attraction
router.delete('/country/:countryId/attraction/:attractionIndex', auth, auth.admin, async (req, res) => {
  try {
    const country = await Country.findById(req.params.countryId);
    if (!country) {
      return res.status(404).json({ message: req.t('attractions.countryNotFound') });
    }

    const attractionIndex = parseInt(req.params.attractionIndex);
    if (!(attractionIndex >= 0 && attractionIndex < country.touristAttractions.length)) {
      return res.status(404).json({ message: req.t('attractions.notFound') });
    }

    country.touristAttractions.splice(attractionIndex, 1);
    await country.save();

    res.json({ message: req.t('attractions.deleted') });
  } catch (error) {
    console.error('Delete attraction error:', error);
    res.status(500).json({ message: req.t('attractions.serverError') });
  }
});

// Add image to attraction (admin only)
router.post('/country/:countryId/attraction/:attractionIndex/image', auth, auth.admin, upload.single('image'), async (req, res) => {
  if (!isCloudinaryConfigured()) {
    return res.status(503).json({ message: req.t('server.uploadsUnavailable') });
  }
  if (!req.file) {
    return res.status(400).json({ message: req.t('attractions.noImage') });
  }

  const country = await Country.findById(req.params.countryId);
  if (!country) {
    return res.status(404).json({ message: req.t('attractions.countryNotFound') });
  }

  const attractionIndex = parseInt(req.params.attractionIndex, 10);
  const attraction = country.touristAttractions[attractionIndex];
  if (!attraction) {
    return res.status(404).json({ message: req.t('attractions.notFound') });
  }

  let result;
  try {
    result = await uploadImage(req.file.buffer, `woco/attractions/${country._id}/${attractionIndex}`);
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    return res.status(502).json({ message: req.t('attractions.imageUploadFailed') });
  }

  const caption = String(req.body.caption || '').slice(0, 300);
  attraction.images.push({ url: result.secure_url, caption });
  if (!attraction.imageUrl) attraction.imageUrl = result.secure_url;
  await country.save();

  res.status(201).json({
    message: req.t('attractions.imageAdded'),
    image: { url: result.secure_url, caption }
  });
});

module.exports = router;


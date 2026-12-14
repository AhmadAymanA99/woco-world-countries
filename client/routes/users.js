const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Country = require('../models/Country');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');
const { localizeCountry } = require('../utils/localizeCountry');
const { pick, uploadImage, isCloudinaryConfigured } = require('../utils/helpers');

const router = express.Router();

const VISIT_FIELDS = ['visitDate', 'duration', 'notes', 'rating', 'cities', 'activities'];

/** Visited countries of a user as plain objects with localized country data. */
async function loadVisited(userId, lang) {
  const user = await User.findById(userId)
    .populate('visitedCountries.country', 'name code flag continent capital')
    .select('visitedCountries')
    .lean();
  return (user?.visitedCountries || []).map((visit) => ({
    ...visit,
    country: visit.country ? localizeCountry(visit.country, lang) : visit.country
  }));
}

// Get user's visited countries
router.get('/visited-countries', auth, async (req, res) => {
  try {
    res.json(await loadVisited(req.user._id, req.language));
  } catch (error) {
    console.error('Get visited countries error:', error);
    res.status(500).json({ message: req.t('users.serverError') });
  }
});

// Add country to visited list
router.post('/visited-countries', auth, [
  body('countryId').isMongoId().withMessage((value, { req }) => req.t('validation.countryIdRequired')),
  body('visitDate').isISO8601().withMessage((value, { req }) => req.t('validation.visitDateRequired')),
  body('duration').optional().custom((value) => {
    if (value === '' || value === null || value === undefined) return true;
    return !isNaN(value) && isFinite(value);
  }).withMessage((value, { req }) => req.t('validation.durationMustBeNumber')),
  body('rating').optional().isInt({ min: 1, max: 5 }).withMessage((value, { req }) => req.t('validation.ratingBetween1And5')),
  body('notes').optional().isString(),
  body('cities').optional().isArray(),
  body('activities').optional().isArray()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { countryId, visitDate, duration, notes, rating, cities, activities } = req.body;

    // Verify country exists
    const country = await Country.findById(countryId);
    if (!country) {
      return res.status(404).json({ message: req.t('users.countryNotFound') });
    }

    // Add to visited countries
    const user = await User.findById(req.user._id);
    await user.addVisitedCountry(countryId, pick({ visitDate, duration, notes, rating, cities, activities }, VISIT_FIELDS));

    res.status(201).json({
      message: req.t('users.visitedAdded'),
      visitedCountries: await loadVisited(req.user._id, req.language)
    });
  } catch (error) {
    console.error('Add visited country error:', error);
    res.status(500).json({ message: req.t('users.serverError') });
  }
});

// Update visited country
router.put('/visited-countries/:countryId', auth, [
  body('visitDate').optional().isISO8601().withMessage((value, { req }) => req.t('validation.visitDateRequired')),
  body('duration').optional().custom((value) => {
    if (value === '' || value === null || value === undefined) return true;
    return !isNaN(value) && isFinite(value);
  }).withMessage((value, { req }) => req.t('validation.durationMustBeNumber')),
  body('rating').optional().isInt({ min: 1, max: 5 }).withMessage((value, { req }) => req.t('validation.ratingBetween1And5')),
  body('notes').optional().isString(),
  body('cities').optional().isArray(),
  body('activities').optional().isArray()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { countryId } = req.params;
    const updateData = pick(req.body, VISIT_FIELDS);

    const user = await User.findById(req.user._id);
    const visitIndex = user.visitedCountries.findIndex(
      visit => visit.country.toString() === countryId
    );

    if (visitIndex === -1) {
      return res.status(404).json({ message: req.t('users.visitNotFound') });
    }

    // Update the visit record
    Object.assign(user.visitedCountries[visitIndex], updateData);
    await user.save();

    res.json({
      message: req.t('users.visitUpdated'),
      visitedCountries: await loadVisited(req.user._id, req.language)
    });
  } catch (error) {
    console.error('Update visited country error:', error);
    res.status(500).json({ message: req.t('users.serverError') });
  }
});

// Remove country from visited list
router.delete('/visited-countries/:countryId', auth, async (req, res) => {
  try {
    const { countryId } = req.params;

    const user = await User.findById(req.user._id);
    user.visitedCountries = user.visitedCountries.filter(
      visit => visit.country.toString() !== countryId
    );
    await user.save();

    res.json({ message: req.t('users.visitedRemoved') });
  } catch (error) {
    console.error('Remove visited country error:', error);
    res.status(500).json({ message: req.t('users.serverError') });
  }
});

// Upload photo for visited country
router.post('/visited-countries/:countryId/photos', auth, upload.single('photo'), async (req, res) => {
  const { countryId } = req.params;

  if (!isCloudinaryConfigured()) {
    return res.status(503).json({ message: req.t('server.uploadsUnavailable') });
  }
  if (!req.file) {
    return res.status(400).json({ message: req.t('users.noPhoto') });
  }

  const user = await User.findById(req.user._id);
  const visit = user.visitedCountries.find((v) => v.country.toString() === countryId);
  if (!visit) {
    return res.status(404).json({ message: req.t('users.visitNotFound') });
  }
  if (visit.photos.length >= 10) {
    return res.status(400).json({ message: req.t('users.maxPhotos') });
  }

  let result;
  try {
    result = await uploadImage(req.file.buffer, `woco/users/${user._id}/photos`);
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    return res.status(502).json({ message: req.t('users.photoUploadFailed') });
  }

  const photo = { url: result.secure_url, caption: String(req.body.caption || '').slice(0, 300), uploadDate: new Date() };
  visit.photos.push(photo);
  await user.save();

  res.status(201).json({
    message: req.t('users.photoUploaded'),
    photo,
    visitedCountries: await loadVisited(req.user._id, req.language)
  });
});

// Delete photo from visited country
router.delete('/visited-countries/:countryId/photos/:photoIndex', auth, async (req, res) => {
  try {
    const { countryId, photoIndex } = req.params;
    const photoIdx = parseInt(photoIndex);

    if (isNaN(photoIdx) || photoIdx < 0) {
      return res.status(400).json({ message: req.t('users.invalidPhotoIndex') });
    }

    const user = await User.findById(req.user._id);
    const visit = user.visitedCountries.find(
      visit => visit.country.toString() === countryId
    );

    if (!visit) {
      return res.status(404).json({ message: req.t('users.visitNotFound') });
    }

    if (photoIdx >= visit.photos.length) {
      return res.status(404).json({ message: req.t('users.photoNotFound') });
    }

    // Remove photo from array
    visit.photos.splice(photoIdx, 1);
    await user.save();

    res.json({ message: req.t('users.photoDeleted') });
  } catch (error) {
    console.error('Delete photo error:', error);
    res.status(500).json({ message: req.t('users.serverError') });
  }
});

// Get user's wishlist
router.get('/wishlist', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('wishlist', 'name code flag continent capital')
      .select('wishlist')
      .lean();

    res.json((user?.wishlist || []).filter(Boolean).map((country) => localizeCountry(country, req.language)));
  } catch (error) {
    console.error('Get wishlist error:', error);
    res.status(500).json({ message: req.t('users.serverError') });
  }
});

// Add country to wishlist
router.post('/wishlist/:countryId', auth, async (req, res) => {
  try {
    const { countryId } = req.params;

    // Verify country exists
    const country = await Country.findById(countryId);
    if (!country) {
      return res.status(404).json({ message: req.t('users.countryNotFound') });
    }

    const user = await User.findById(req.user._id);
    
    // Check if already in wishlist
    if (user.wishlist.some((id) => String(id) === countryId)) {
      return res.status(400).json({ message: req.t('users.wishlistExists') });
    }

    user.wishlist.push(countryId);
    await user.save();

    const updatedUser = await User.findById(req.user._id)
      .populate('wishlist', 'name code flag continent capital')
      .select('wishlist');

    res.status(201).json({
      message: req.t('users.wishlistAdded'),
      wishlist: updatedUser.wishlist
    });
  } catch (error) {
    console.error('Add to wishlist error:', error);
    res.status(500).json({ message: req.t('users.serverError') });
  }
});

// Remove country from wishlist
router.delete('/wishlist/:countryId', auth, async (req, res) => {
  try {
    const { countryId } = req.params;

    const user = await User.findById(req.user._id);
    user.wishlist = user.wishlist.filter(
      id => id.toString() !== countryId
    );
    await user.save();

    res.json({ message: req.t('users.wishlistRemoved') });
  } catch (error) {
    console.error('Remove from wishlist error:', error);
    res.status(500).json({ message: req.t('users.serverError') });
  }
});

module.exports = router;

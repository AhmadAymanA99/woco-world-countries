const express = require('express');
const bcrypt = require('bcryptjs');
const { body } = require('express-validator');
const { rejectInvalid, say } = require('../middleware/validate');
const User = require('../models/User');
const Trip = require('../models/Trip');
const Collection = require('../models/Collection');
const Story = require('../models/Story');
const Follow = require('../models/Follow');
const auth = require('../middleware/auth');
const { pick } = require('../utils/helpers');
const { startSession, refreshSession, endSession, endAllSessions, clearCookies } = require('../utils/session');

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

// Public shape of the logged-in user returned by register/login.
const publicUser = (user) => ({
  id: user._id,
  _id: user._id,
  username: user.username,
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  avatar: user.avatar,
  role: user.role,
  createdAt: user.createdAt
});

const router = express.Router();

// Register
router.post('/register', [
  body('username').isLength({ min: 3 }).withMessage(say('validation.usernameMinLength')),
  body('email').isEmail().withMessage(say('validation.validEmail')),
  body('password').isLength({ min: 6 }).withMessage(say('validation.passwordMinLength')),
  body('firstName').notEmpty().withMessage(say('validation.firstNameRequired')),
  body('lastName').notEmpty().withMessage(say('validation.lastNameRequired'))
], rejectInvalid, async (req, res) => {
  const { username, password, firstName, lastName } = req.body;
  const email = normalizeEmail(req.body.email);

  // Check if user already exists
  const existingUser = await User.findOne({
    $or: [{ email }, { username }]
  });

  if (existingUser) {
    return res.status(400).json({ 
      message: req.t('auth.emailOrUsernameExists') 
    });
  }

  // Hash password
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  // Create user
  const user = new User({
    username,
    email,
    password: hashedPassword,
    firstName,
    lastName
  });

  await user.save();
  await startSession(req, res, user);

  res.status(201).json({
    message: req.t('auth.registerSuccess'),
    user: publicUser(user)
  });
});

// Login
router.post('/login', [
  body('email').isEmail().withMessage(say('validation.validEmail')),
  body('password').notEmpty().withMessage(say('validation.passwordRequired'))
], rejectInvalid, async (req, res) => {
  const { password } = req.body;

  const user = await User.findOne({ email: normalizeEmail(req.body.email) });
  if (!user || user.isActive === false) {
    return res.status(400).json({ message: req.t('auth.invalidCredentials') });
  }

  // Check password
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    return res.status(400).json({ message: req.t('auth.invalidCredentials') });
  }

  // Update last login
  user.lastLogin = new Date();
  await user.save();
  await startSession(req, res, user);

  res.json({
    message: req.t('auth.loginSuccess'),
    user: publicUser(user)
  });
});

// Swap the refresh cookie for a new access cookie (and a new refresh cookie).
router.post('/refresh', async (req, res) => {
  const userId = await refreshSession(req, res);
  const user = userId && await User.findById(userId).select('isActive');
  if (!user || user.isActive === false) {
    if (userId) await endSession(req, res);
    return res.status(401).json({ message: req.t('auth.sessionExpired') });
  }
  res.json({ ok: true });
});

// Sign out this device.
router.post('/logout', async (req, res) => {
  await endSession(req, res);
  res.json({ message: req.t('auth.loggedOut') });
});

// Get current user
router.get('/me', auth, async (req, res) => {
  const user = await User.findById(req.user._id)
    .select('-password')
    .populate('visitedCountries.country', 'name code flag continent')
    .populate('wishlist', 'name code flag continent');

  res.json(user);
});

// Update profile
router.put('/profile', auth, [
  body('firstName').optional().notEmpty().withMessage(say('validation.firstNameNotEmpty')),
  body('lastName').optional().notEmpty().withMessage(say('validation.lastNameNotEmpty')),
  body('username').optional().isLength({ min: 3, max: 30 }).withMessage(say('validation.usernameMinLength')),
  body('bio').optional().isString().isLength({ max: 500 }),
  body('location').optional().isString().isLength({ max: 100 }),
  body('website').optional({ values: 'falsy' }).isURL({ protocols: ['http', 'https'] }),
  body('avatar').optional({ values: 'falsy' }).isURL({ protocols: ['https'] }),
  body('profileVisibility').optional().isIn(['public', 'private', 'friends'])
], rejectInvalid, async (req, res) => {
  const { username } = req.body;
  const updateData = pick(req.body, ['firstName', 'lastName', 'bio', 'location', 'website', 'avatar', 'profileVisibility']);
  if (req.body.preferences) {
    updateData.preferences = pick(req.body.preferences, ['interests', 'travelStyle', 'accommodation']);
  }
  if (req.body.socialLinks) {
    updateData.socialLinks = pick(req.body.socialLinks, ['instagram', 'twitter', 'facebook']);
  }
  if (username) {
    // Check if username is already taken
    const existingUser = await User.findOne({ 
      username, 
      _id: { $ne: req.user._id } 
    });
    if (existingUser) {
      return res.status(400).json({ message: req.t('auth.usernameTaken') });
    }
    updateData.username = username;
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    updateData,
    { returnDocument: 'after', runValidators: true }
  ).select('-password');

  res.json({
    message: req.t('auth.profileUpdated'),
    user
  });
});

// Delete account
router.delete('/account', auth, async (req, res) => {
  const userId = req.user._id;

  // Delete all trips belonging to the user
  await Trip.deleteMany({ user: userId });

  // Delete all collections belonging to the user
  await Collection.deleteMany({ user: userId });

  // Remove user from likes and comments in other stories
  await Story.updateMany(
    {},
    {
      $pull: {
        likes: { user: userId },
        comments: { user: userId }
      }
    }
  );

  // Delete all stories authored by the user
  await Story.deleteMany({ author: userId });

  // Remove user from likes and followers in collections (belonging to others)
  await Collection.updateMany(
    { user: { $ne: userId } },
    {
      $pull: {
        likes: { user: userId },
        followers: userId
      }
    }
  );

  // Delete all follow relationships where user is follower or following
  await Follow.deleteMany({
    $or: [
      { follower: userId },
      { following: userId }
    ]
  });

  // Finally, delete the user and sign out every device
  await User.findByIdAndDelete(userId);
  await endAllSessions(userId);
  clearCookies(req, res);

  res.json({
    message: req.t('auth.accountDeleted')
  });
});

module.exports = router;

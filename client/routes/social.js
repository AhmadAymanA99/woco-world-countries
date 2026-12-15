const express = require('express');
const User = require('../models/User');
const Follow = require('../models/Follow');
const Story = require('../models/Story');
const Collection = require('../models/Collection');
const auth = require('../middleware/auth');
const mongoose = require('mongoose');
const Country = require('../models/Country');
const { localizeCountry } = require('../utils/localizeCountry');
const { intParam, pageParams, pageInfo } = require('../utils/helpers');

const router = express.Router();

// Only public, active users appear in leaderboards and recommendations.
const LISTED_USERS = { profileVisibility: 'public', isActive: { $ne: false } };

/** Whether `viewer` (may be undefined) may see `user`'s profile details. */
async function canViewProfile(user, viewer) {
  if (!user) return false;
  if (viewer && String(viewer._id) === String(user._id)) return true;
  if (user.profileVisibility === 'public' || !user.profileVisibility) return true;
  if (user.profileVisibility === 'friends' && viewer) {
    return Boolean(await Follow.exists({ follower: viewer._id, following: user._id }));
  }
  return false;
}

async function guardProfile(req, res, userId) {
  if (!mongoose.isValidObjectId(userId)) {
    res.status(400).json({ message: req.t('validation.invalidId') });
    return false;
  }
  const user = await User.findById(userId).select('profileVisibility').lean();
  if (!user) {
    res.status(404).json({ message: req.t('social.userNotFound') });
    return false;
  }
  if (!(await canViewProfile(user, req.user))) {
    res.status(403).json({ message: req.t('social.profilePrivate') });
    return false;
  }
  return true;
}

// Get public profile
router.get('/profile/:username', auth.optional, async (req, res) => {
  try {
    const user = await User.findOne({ username: String(req.params.username), isActive: { $ne: false } })
      .select('username firstName lastName avatar bio location website socialLinks profileVisibility createdAt')
      .lean();

    if (!user) {
      return res.status(404).json({ message: req.t('social.userNotFound') });
    }

    const isSelf = Boolean(req.user && String(req.user._id) === String(user._id));
    const isFollowing = Boolean(
      req.user && !isSelf && (await Follow.exists({ follower: req.user._id, following: user._id }))
    );

    if (!(await canViewProfile(user, req.user))) {
      // Enough to render a "this profile is private" card and a follow button.
      return res.status(403).json({
        message: req.t('social.profilePrivate'),
        profile: {
          _id: user._id,
          username: user.username,
          firstName: user.firstName,
          lastName: user.lastName,
          avatar: user.avatar,
          profileVisibility: user.profileVisibility,
          isFollowing
        }
      });
    }

    const [travel, storiesCount, collectionsCount, followersCount, followingCount] = await Promise.all([
      User.findById(user._id)
        .select('visitedCountries.country visitedCountries.visitDate wishlist')
        .populate('visitedCountries.country', 'name code flag continent')
        .lean(),
      Story.countDocuments({ author: user._id, visibility: 'public', isPublished: true }),
      Collection.countDocuments({ user: user._id, visibility: 'public' }),
      Follow.countDocuments({ following: user._id }),
      Follow.countDocuments({ follower: user._id })
    ]);

    const visitedCountries = (travel?.visitedCountries || [])
      .filter((v) => v.country)
      .sort((a, b) => new Date(b.visitDate) - new Date(a.visitDate))
      .map((v) => ({ visitDate: v.visitDate, country: localizeCountry(v.country, req.language) }));

    res.json({
      ...user,
      isSelf,
      isFollowing,
      visitedCountries,
      stats: {
        visitedCountries: visitedCountries.length,
        continents: new Set(visitedCountries.map((v) => v.country.continent)).size,
        wishlist: travel?.wishlist?.length || 0,
        stories: storiesCount,
        collections: collectionsCount,
        followers: followersCount,
        following: followingCount
      }
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ message: req.t('social.serverError') });
  }
});

// Follow user
router.post('/follow/:userId', auth, async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.userId);
    if (!targetUser) {
      return res.status(404).json({ message: req.t('social.userNotFound') });
    }

    if (req.params.userId === req.user._id.toString()) {
      return res.status(400).json({ message: req.t('social.cannotFollowSelf') });
    }

    const existingFollow = await Follow.findOne({
      follower: req.user._id,
      following: req.params.userId
    });

    if (existingFollow) {
      await existingFollow.deleteOne();
      return res.json({ following: false });
    }

    const follow = new Follow({
      follower: req.user._id,
      following: req.params.userId
    });

    await follow.save();
    res.json({ following: true });
  } catch (error) {
    console.error('Follow user error:', error);
    res.status(500).json({ message: req.t('social.serverError') });
  }
});

// Check if following
router.get('/follow/:userId', auth, async (req, res) => {
  try {
    const follow = await Follow.findOne({
      follower: req.user._id,
      following: req.params.userId
    });

    res.json({ following: !!follow });
  } catch (error) {
    console.error('Check follow error:', error);
    res.status(500).json({ message: req.t('social.serverError') });
  }
});

// Get followers
router.get('/followers/:userId', auth.optional, async (req, res) => {
  try {
    if (!(await guardProfile(req, res, req.params.userId))) return;
    const paging = pageParams(req.query, { def: 30, max: 100 });
    const query = { following: req.params.userId };
    const [followers, total] = await Promise.all([
      Follow.find(query)
        .populate('follower', 'username firstName lastName avatar')
        .sort({ createdAt: -1, _id: -1 })
        .skip(paging.skip)
        .limit(paging.limit),
      Follow.countDocuments(query),
    ]);

    res.json({ users: followers.map((f) => f.follower).filter(Boolean), ...pageInfo(total, paging) });
  } catch (error) {
    console.error('Get followers error:', error);
    res.status(500).json({ message: req.t('social.serverError') });
  }
});

// Get following
router.get('/following/:userId', auth.optional, async (req, res) => {
  try {
    if (!(await guardProfile(req, res, req.params.userId))) return;
    const paging = pageParams(req.query, { def: 30, max: 100 });
    const query = { follower: req.params.userId };
    const [following, total] = await Promise.all([
      Follow.find(query)
        .populate('following', 'username firstName lastName avatar')
        .sort({ createdAt: -1, _id: -1 })
        .skip(paging.skip)
        .limit(paging.limit),
      Follow.countDocuments(query),
    ]);

    res.json({ users: following.map((f) => f.following).filter(Boolean), ...pageInfo(total, paging) });
  } catch (error) {
    console.error('Get following error:', error);
    res.status(500).json({ message: req.t('social.serverError') });
  }
});

// Leaderboard - Most countries visited
router.get('/leaderboard/countries', async (req, res) => {
  try {
    const limit = intParam(req.query.limit, { def: 10, max: 50 });
    
    const users = await User.aggregate([
      { $match: LISTED_USERS },
      {
        $project: {
          username: 1,
          firstName: 1,
          lastName: 1,
          avatar: 1,
          visitedCount: { $size: { $ifNull: ['$visitedCountries', []] } }
        }
      },
      { $match: { visitedCount: { $gt: 0 } } },
      { $sort: { visitedCount: -1 } },
      { $limit: limit }
    ]);

    res.json(users);
  } catch (error) {
    console.error('Leaderboard error:', error);
    res.status(500).json({ message: req.t('social.serverError') });
  }
});

// Leaderboard - Most continents visited
router.get('/leaderboard/continents', async (req, res) => {
  try {
    const limit = intParam(req.query.limit, { def: 10, max: 50 });
    
    const users = await User.aggregate([
      { $match: LISTED_USERS },
      {
        $unwind: { path: '$visitedCountries', preserveNullAndEmptyArrays: true }
      },
      {
        $lookup: {
          from: 'countries',
          localField: 'visitedCountries.country',
          foreignField: '_id',
          as: 'countryData'
        }
      },
      {
        $unwind: { path: '$countryData', preserveNullAndEmptyArrays: true }
      },
      {
        $group: {
          _id: '$_id',
          username: { $first: '$username' },
          firstName: { $first: '$firstName' },
          lastName: { $first: '$lastName' },
          avatar: { $first: '$avatar' },
          continents: { $addToSet: '$countryData.continent' }
        }
      },
      {
        $project: {
          username: 1,
          firstName: 1,
          lastName: 1,
          avatar: 1,
          continentCount: { $size: { $filter: { input: '$continents', as: 'c', cond: { $ne: ['$$c', null] } } } }
        }
      },
      { $match: { continentCount: { $gt: 0 } } },
      { $sort: { continentCount: -1 } },
      { $limit: limit }
    ]);

    res.json(users);
  } catch (error) {
    console.error('Continents leaderboard error:', error);
    res.status(500).json({ message: req.t('social.serverError') });
  }
});

// Get recommendations - Users who visited similar countries
router.get('/recommendations/users', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const visitedIds = user.visitedCountries.map(v => v.country);

    if (visitedIds.length === 0) {
      // If user hasn't visited any countries, recommend popular travelers
      const popular = await User.aggregate([
        {
          $project: {
            username: 1,
            firstName: 1,
            lastName: 1,
            avatar: 1,
            visitedCount: { $size: { $ifNull: ['$visitedCountries', []] } }
          }
        },
        { $match: { visitedCount: { $gt: 0 }, _id: { $ne: req.user._id }, ...LISTED_USERS } },
        { $sort: { visitedCount: -1 } },
        { $limit: 5 }
      ]);
      return res.json(popular);
    }

    // Find users who visited similar countries
    const similarUsers = await User.aggregate([
      {
        $match: {
          ...LISTED_USERS,
          _id: { $ne: req.user._id },
          'visitedCountries.country': { $in: visitedIds }
        }
      },
      {
        $project: {
          username: 1,
          firstName: 1,
          lastName: 1,
          avatar: 1,
          commonCountries: {
            $size: {
              $filter: {
                input: '$visitedCountries',
                as: 'visit',
                cond: { $in: ['$$visit.country', visitedIds] }
              }
            }
          },
          totalVisited: { $size: { $ifNull: ['$visitedCountries', []] } }
        }
      },
      { $sort: { commonCountries: -1, totalVisited: -1 } },
      { $limit: 10 }
    ]);

    res.json(similarUsers);
  } catch (error) {
    console.error('Get recommendations error:', error);
    res.status(500).json({ message: req.t('social.serverError') });
  }
});

// Get country recommendations based on visited countries
router.get('/recommendations/countries', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('visitedCountries.country', 'continent');
    
    const visits = user.visitedCountries.filter(v => v.country);
    const visitedCountries = visits.map(v => v.country._id);
    const visitedContinents = [...new Set(visits.map(v => v.country.continent))];

    // Countries on continents the user already likes; for new users, the most populous countries.
    const filter = { _id: { $nin: visitedCountries } };
    if (visitedContinents.length) filter.continent = { $in: visitedContinents };
    const recommendations = await Country.find(filter)
      .select('name code flag continent capital population.total')
      .limit(10)
      .sort({ 'population.total': -1 });

    // Localize country data
    const localizedRecommendations = recommendations.map(country => {
      return localizeCountry(country.toObject ? country.toObject() : country, req.language);
    });

    res.json(localizedRecommendations);
  } catch (error) {
    console.error('Get country recommendations error:', error);
    res.status(500).json({ message: req.t('social.serverError') });
  }
});

module.exports = router;


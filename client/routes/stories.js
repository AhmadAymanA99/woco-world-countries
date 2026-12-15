const express = require('express');
const { body, validationResult } = require('express-validator');
const Story = require('../models/Story');
const Country = require('../models/Country');
const auth = require('../middleware/auth');
const { localizeCountry } = require('../utils/localizeCountry');
const { pick, intParam, sanitizeHtml, htmlToText } = require('../utils/helpers');

const router = express.Router();

const EDITABLE_FIELDS = ['title', 'content', 'excerpt', 'tags', 'visibility', 'coverImage', 'isPublished'];

const isOwner = (story, user) => user && String(story.author?._id || story.author) === String(user._id);

/** Clean user-supplied story fields; returns only allowed keys. */
function cleanStoryInput(input) {
  const data = pick(input, EDITABLE_FIELDS);
  if (data.content !== undefined) data.content = sanitizeHtml(data.content);
  if (data.title !== undefined) data.title = String(data.title).trim();
  if (data.excerpt !== undefined) data.excerpt = htmlToText(data.excerpt).slice(0, 300);
  if (data.tags !== undefined) {
    data.tags = (Array.isArray(data.tags) ? data.tags : [])
      .map((t) => String(t).trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  if (data.coverImage !== undefined && !/^https:\/\//.test(String(data.coverImage))) delete data.coverImage;
  if (data.isPublished !== undefined) data.isPublished = Boolean(data.isPublished);
  return data;
}

/** The summary made from a story's text when its author doesn't write one. */
const autoExcerpt = (content) => htmlToText(content).slice(0, 300);

/** Marks whether the summary was made from the text, so the editor can leave it blank. */
const withExcerptFlag = (story) => ({ ...story, excerptIsAuto: !story.excerpt || story.excerpt === autoExcerpt(story.content) });

const localizeStoryCountry = (story, lang) => {
  if (story.country) story.country = localizeCountry(story.country, lang);
  return story;
};

const storyValidators = (optional = false) => {
  const v = (field) => (optional ? body(field).optional() : body(field));
  return [
    v('title').isString().trim().isLength({ min: 1, max: 200 }),
    v('content').isString().trim().isLength({ min: 1, max: 200000 }),
    body('visibility').optional().isIn(['public', 'private', 'friends']),
    body('tags').optional().isArray({ max: 20 }),
  ];
};

// Public, published stories
router.get('/', async (req, res) => {
  const page = intParam(req.query.page, { def: 1 });
  const limit = intParam(req.query.limit, { def: 20, max: 50 });
  const query = { visibility: 'public', isPublished: true };
  if (req.query.country) query.country = String(req.query.country);
  if (req.query.author) query.author = String(req.query.author);

  const [stories, total] = await Promise.all([
    Story.find(query)
      .select('-content -comments.content -comments.user')
      .populate('author', 'username firstName lastName avatar')
      .populate('country', 'name code flag')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Story.countDocuments(query),
  ]);

  res.json({
    stories: stories.map((s) => localizeStoryCountry(s, req.language)),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  });
});

// Single story; private/draft stories are only visible to their author
router.get('/:id', auth.optional, async (req, res) => {
  const story = await Story.findById(req.params.id)
    .populate('author', 'username firstName lastName avatar bio')
    .populate('country', 'name code flag continent')
    .populate('comments.user', 'username firstName lastName avatar')
    .lean();

  const visibleToViewer = story && ((story.visibility === 'public' && story.isPublished) || isOwner(story, req.user));
  if (!visibleToViewer) {
    return res.status(404).json({ message: req.t('stories.notFound') });
  }

  if (!isOwner(story, req.user)) {
    await Story.updateOne({ _id: story._id }, { $inc: { views: 1 } });
    story.views += 1;
  }

  res.json(localizeStoryCountry(withExcerptFlag(story), req.language));
});

router.post('/', auth, [...storyValidators(), body('countryId').isMongoId()], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const country = await Country.exists({ _id: req.body.countryId });
  if (!country) return res.status(404).json({ message: req.t('stories.countryNotFound') });

  const data = cleanStoryInput(req.body);
  const story = new Story({
    ...data,
    author: req.user._id,
    country: req.body.countryId,
    excerpt: data.excerpt || htmlToText(data.content).slice(0, 300),
    visibility: data.visibility || 'public',
  });

  await story.save();
  await story.populate([
    { path: 'author', select: 'username firstName lastName avatar' },
    { path: 'country', select: 'name code flag' },
  ]);
  res.status(201).json(story);
});

router.put('/:id', auth, [...storyValidators(true), body('countryId').optional().isMongoId()], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const story = await Story.findById(req.params.id);
  if (!story) return res.status(404).json({ message: req.t('stories.notFound') });
  if (!isOwner(story, req.user)) return res.status(403).json({ message: req.t('stories.notAuthorized') });

  if (req.body.countryId !== undefined) {
    if (!(await Country.exists({ _id: req.body.countryId }))) {
      return res.status(404).json({ message: req.t('stories.countryNotFound') });
    }
    story.country = req.body.countryId;
  }

  const data = cleanStoryInput(req.body);
  const oldAuto = autoExcerpt(story.content);
  const excerpt = data.excerpt !== undefined ? data.excerpt : story.excerpt;
  Object.assign(story, data);
  // A summary the author wrote is kept. One that is blank, or was made from the old text, follows the text.
  story.excerpt = !excerpt || excerpt === oldAuto ? autoExcerpt(story.content) : excerpt;
  await story.save();
  await story.populate([
    { path: 'author', select: 'username firstName lastName avatar bio' },
    { path: 'country', select: 'name code flag continent' },
    { path: 'comments.user', select: 'username firstName lastName avatar' },
  ]);
  res.json(localizeStoryCountry(withExcerptFlag(story.toObject()), req.language));
});

router.delete('/:id', auth, async (req, res) => {
  const story = await Story.findById(req.params.id);
  if (!story) return res.status(404).json({ message: req.t('stories.notFound') });
  if (!isOwner(story, req.user)) return res.status(403).json({ message: req.t('stories.notAuthorized') });
  await story.deleteOne();
  res.json({ message: req.t('stories.deleted') });
});

// Like / unlike (atomic, so concurrent clicks can't double-count)
router.post('/:id/like', auth, async (req, res) => {
  const userId = req.user._id;
  const unliked = await Story.findOneAndUpdate(
    { _id: req.params.id, 'likes.user': userId },
    { $pull: { likes: { user: userId } } },
    { returnDocument: 'after', projection: { likes: 1 } }
  );
  if (unliked) return res.json({ liked: false, likesCount: unliked.likes.length });

  const liked = await Story.findOneAndUpdate(
    { _id: req.params.id, 'likes.user': { $ne: userId } },
    { $push: { likes: { user: userId } } },
    { returnDocument: 'after', projection: { likes: 1 } }
  );
  if (!liked) return res.status(404).json({ message: req.t('stories.notFound') });
  res.json({ liked: true, likesCount: liked.likes.length });
});

router.post('/:id/comments', auth, [body('content').isString().trim().isLength({ min: 1, max: 1000 })], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const story = await Story.findById(req.params.id);
  if (!story || (!(story.visibility === 'public' && story.isPublished) && !isOwner(story, req.user))) {
    return res.status(404).json({ message: req.t('stories.notFound') });
  }

  story.comments.push({ user: req.user._id, content: req.body.content });
  await story.save();
  await story.populate('comments.user', 'username firstName lastName avatar');
  res.status(201).json(story.comments[story.comments.length - 1]);
});

router.delete('/:id/comments/:commentId', auth, async (req, res) => {
  const story = await Story.findById(req.params.id);
  if (!story) return res.status(404).json({ message: req.t('stories.notFound') });

  const comment = story.comments.id(req.params.commentId);
  if (!comment) return res.status(404).json({ message: req.t('stories.commentNotFound') });

  if (String(comment.user) !== String(req.user._id) && !isOwner(story, req.user)) {
    return res.status(403).json({ message: req.t('stories.notAuthorized') });
  }

  comment.deleteOne();
  await story.save();
  res.json({ message: req.t('stories.commentDeleted') });
});

module.exports = router;

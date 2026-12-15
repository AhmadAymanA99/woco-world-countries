const cloudinary = require('cloudinary').v2;
const sanitizeHtmlLib = require('sanitize-html');

/** Copy only the listed keys that are present on `source` (protects against mass assignment). */
function pick(source, keys) {
  const out = {};
  if (!source || typeof source !== 'object') return out;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      out[key] = source[key];
    }
  }
  return out;
}

/** Escape user input for safe use inside a RegExp. */
function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Parse a positive integer query param with bounds. */
function intParam(value, { def, min = 1, max = Number.MAX_SAFE_INTEGER }) {
  const n = parseInt(value, 10);
  if (Number.isNaN(n)) return def;
  return Math.min(Math.max(n, min), max);
}

/** Page and size from ?page=&limit=, plus how many items to skip. */
function pageParams(query, { def = 20, max = 50 } = {}) {
  const page = intParam(query.page, { def: 1 });
  const limit = intParam(query.limit, { def, max });
  return { page, limit, skip: (page - 1) * limit };
}

/** The paging fields every paged list returns next to its items. */
const pageInfo = (total, { page, limit }) => ({ total, page, limit, totalPages: Math.ceil(total / limit) });

const STORY_HTML_OPTIONS = {
  allowedTags: [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'blockquote', 'pre', 'code',
    'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'a', 'img', 'span', 'hr',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt'],
    span: ['class'],
    p: ['class'],
    li: ['class'],
  },
  allowedClasses: { '*': [/^ql-/] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['https', 'data'] },
  transformTags: {
    a: sanitizeHtmlLib.simpleTransform('a', { rel: 'noopener noreferrer nofollow', target: '_blank' }),
  },
};

/** Strip anything that could run script from user-supplied rich text. */
function sanitizeHtml(html) {
  return sanitizeHtmlLib(String(html || ''), STORY_HTML_OPTIONS);
}

/** Plain-text version of HTML (for excerpts). */
function htmlToText(html) {
  return sanitizeHtmlLib(String(html || ''), { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const isCloudinaryConfigured = () =>
  Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

/** Upload a buffer to Cloudinary and resolve with the upload result. */
function uploadImage(buffer, folder) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'image',
        folder,
        transformation: [{ width: 1200, height: 800, crop: 'fill', quality: 'auto' }, { format: 'auto' }],
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(buffer);
  });
}

module.exports = { pick, escapeRegex, intParam, pageParams, pageInfo, sanitizeHtml, htmlToText, uploadImage, isCloudinaryConfigured };

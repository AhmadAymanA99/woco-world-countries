const multer = require('multer');

// In-memory image uploads (max 5 MB), shared by every route that accepts photos.
module.exports = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) return cb(null, true);
    const err = new Error(req.t('validation.imageFilesOnly'));
    err.status = 400;
    cb(err, false);
  },
});

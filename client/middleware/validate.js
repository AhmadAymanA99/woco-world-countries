const { validationResult } = require('express-validator');

/**
 * Put after a route's express-validator rules, before the handler:
 *   router.post('/', auth, [body('name').notEmpty()], rejectInvalid, async (req, res) => ...)
 * Answers 400 { errors: [{ path, msg, ... }] } when any rule failed.
 */
function rejectInvalid(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  next();
}

/** A rule's message in the request's language: body('email').isEmail().withMessage(say('validation.validEmail')) */
const say = (key) => (value, { req }) => req.t(key);

module.exports = { rejectInvalid, say };

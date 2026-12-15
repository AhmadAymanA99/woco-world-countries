/**
 * True when two user references are the same account. Each may be a populated user
 * ({ _id } from the API, { id } right after sign-in) or a bare ID string.
 */
export const sameUser = (a, b) => {
  const id = (u) => (u && typeof u === 'object' ? u._id || u.id : u);
  const ia = id(a);
  return Boolean(ia) && String(ia) === String(id(b));
};

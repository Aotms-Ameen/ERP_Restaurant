// Serialization helpers that keep the JSON contract identical to Mongoose output.
//
// The frontend references `_id` in 381 places. Prisma returns `id`, so every
// response from a converted route must pass through these mappers.

/**
 * Adds an `_id` alias to anything with an `id`, recursively.
 * Dates are passed through untouched; Prisma-only keys are left in place
 * because the previous Mongoose responses also exposed them.
 */
function withId(value) {
  if (Array.isArray(value)) return value.map(withId);
  if (value instanceof Date || value instanceof Buffer) return value;
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      out[key] = withId(val);
    }
    if (out._id === undefined && typeof out.id === 'string') out._id = out.id;
    return out;
  }
  return value;
}

/** Same as withId but tolerates null/undefined. */
function withIds(value) {
  return value == null ? value : withId(value);
}

/**
 * Shapes a user row for API responses.
 * Mongoose used `.select('-password_hash')`, so only that field is removed —
 * adding more stripping would change the existing contract.
 */
function publicUser(user) {
  if (!user) return user;
  // supabase_uid is an internal link to Supabase Auth (two-step login) and is
  // never part of the user contract.
  const { password_hash, supabase_uid, ...rest } = user;
  return withId(rest);
}

/** Shapes a list of user rows. */
function publicUsers(users) {
  return (users || []).map(publicUser);
}

/**
 * Re-folds a Prisma relation back into the foreign-key field it replaces.
 *
 * Mongoose's `.populate('menu_item_id')` swapped the ObjectId for the related
 * document, so the frontend reads `row.menu_item_id.name`. Prisma returns the FK
 * (`menu_item_id: 'abc'`) *and* a sibling relation key (`menuItem: {...}`), so
 * this puts the document where the frontend expects it and drops the sibling.
 *
 * @param {object|object[]} value     row(s) from a Prisma `include` query
 * @param {object}          relations map of { fkField: 'relationKey' }
 */
function foldRelations(value, relations) {
  return Array.isArray(value)
    ? value.map((row) => foldOne(row, relations))
    : foldOne(value, relations);
}

function foldOne(row, relations) {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  for (const [fkField, relationKey] of Object.entries(relations)) {
    if (!(relationKey in out)) continue;
    const related = out[relationKey];
    delete out[relationKey];
    // A null relation also produced null under Mongoose's populate.
    if (related !== null && related !== undefined) out[fkField] = withId(related);
  }
  return withId(out);
}

module.exports = { withId, withIds, publicUser, publicUsers, foldRelations };

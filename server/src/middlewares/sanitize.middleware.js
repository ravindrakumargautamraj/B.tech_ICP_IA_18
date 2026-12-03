/**
 * Express-5-safe NoSQL injection sanitizer: strips keys starting with `$` or containing `.`
 * in-place on `req.body`, `req.params`, and `req.query` without reassigning `req.query`.
 */
export function stripMongoOperators(value) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      stripMongoOperators(value[i]);
    }
    return value;
  }

  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete value[key];
      } else {
        stripMongoOperators(value[key]);
      }
    }
  }

  return value;
}

export function mongoSanitize(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    stripMongoOperators(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    stripMongoOperators(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    stripMongoOperators(req.query);
  }
  next();
}

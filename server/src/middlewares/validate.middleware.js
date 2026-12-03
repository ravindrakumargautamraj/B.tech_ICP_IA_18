/**
 * Validate `req.body` against a Zod schema, returning standard PS01 400 JSON on error.
 */
export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code
      }));

      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: details[0]?.message || 'Request validation failed',
          details
        }
      });
    }

    req.body = result.data;
    return next();
  };
}

export const validate = validateBody;

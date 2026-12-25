import { BadRequestError } from '../utils/errors.js';

export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return next(new BadRequestError('Validation failed', details, 'VALIDATION_ERROR'));
    }
    req[source] = result.data;
    next();
  };
}

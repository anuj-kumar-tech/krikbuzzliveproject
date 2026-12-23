const { z } = require('zod');
const ApiError = require('../utils/ApiError');

const signupSchema = z
  .object({
    name: z
      .string({ required_error: 'Name is required' })
      .trim()
      .min(2, 'Name must be at least 2 characters long')
      .max(80, 'Name cannot exceed 80 characters'),
    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .toLowerCase()
      .email('Please provide a valid email address')
      .max(120, 'Email cannot exceed 120 characters'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(6, 'Password must be at least 6 characters long')
      .max(128, 'Password cannot exceed 128 characters'),
  })
  // Strip any extra fields (such as "role") so callers can never escalate privileges.
  .strip();

const loginSchema = z
  .object({
    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .toLowerCase()
      .email('Please provide a valid email address'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(1, 'Password is required'),
  })
  .strip();

const predictionSchema = z
  .object({
    innings: z.coerce
      .number({ required_error: 'Innings is required' })
      .int('Innings must be an integer')
      .min(1, 'Innings must be 1 or 2')
      .max(2, 'Innings must be 1 or 2'),
    over: z.coerce
      .number({ required_error: 'Over number is required' })
      .int('Over must be an integer')
      .min(0, 'Over cannot be negative'),
    bucket: z.enum(['0-5', '6-10', '11+'], {
      errorMap: () => ({ message: 'Bucket must be one of: 0-5, 6-10, 11+' }),
    }),
  })
  .strip();

const chatSchema = z
  .object({
    text: z
      .string({ required_error: 'Message text is required' })
      .trim()
      .min(1, 'Message text cannot be empty')
      .max(500, 'Message cannot exceed 500 characters'),
  })
  .strip();

const askSchema = z
  .object({
    question: z
      .string({ required_error: 'Question is required' })
      .trim()
      .min(2, 'Question must be at least 2 characters long')
      .max(300, 'Question cannot exceed 300 characters'),
  })
  .strip();

const simulateSchema = z
  .object({
    batsmanRuns: z.coerce.number().int().min(0).max(6).optional(),
    extras: z.coerce.number().int().min(0).max(6).optional(),
    extrasType: z.enum(['none', 'wide', 'no_ball', 'bye', 'leg_bye']).optional(),
    isWicket: z.boolean().optional(),
    wicketType: z.enum(['none', 'bowled', 'caught', 'lbw', 'run_out', 'stumped']).optional(),
  })
  .strip()
  .optional()
  .default({});

const validateBody = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    const message = details.map((d) => d.message).join(', ');
    return next(new ApiError(400, message, { code: 'VALIDATION_ERROR', details }));
  }
  req.body = result.data;
  return next();
};

module.exports = {
  signupSchema,
  loginSchema,
  predictionSchema,
  chatSchema,
  askSchema,
  simulateSchema,
  validateBody,
};

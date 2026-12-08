const { z } = require('zod');

const monetaryAmount = z.coerce
  .number({ invalid_type_error: 'Amount must be a valid number' })
  .positive('Amount must be greater than zero')
  .min(100, 'Minimum transaction amount is NGN 100.00')
  .max(10_000_000, 'Maximum single transaction limit is NGN 10,000,000.00')
  .refine((val) => Math.round(val * 100) === Number((val * 100).toFixed(4)), {
    message: 'Amount can have at most 2 decimal places',
  });

const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name cannot exceed 120 characters'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address')
    .max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password cannot exceed 72 characters')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const depositSchema = z.object({
  amount: monetaryAmount,
  channel: z.enum(['card', 'bank_transfer', 'ussd']).default('bank_transfer'),
  narration: z.string().trim().max(200, 'Narration cannot exceed 200 characters').optional(),
  idempotencyKey: z.string().trim().min(8).max(80).optional(),
});

const transferSchema = z.object({
  recipientIdentifier: z
    .string()
    .trim()
    .min(3, 'Enter recipient email or 10-digit wallet account number')
    .max(160),
  amount: monetaryAmount,
  narration: z.string().trim().max(200, 'Narration cannot exceed 200 characters').optional(),
  idempotencyKey: z.string().trim().min(8).max(80).optional(),
});

const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'frozen']),
  reason: z.string().trim().max(255).optional(),
});

module.exports = {
  registerSchema,
  loginSchema,
  depositSchema,
  transferSchema,
  updateUserStatusSchema,
};

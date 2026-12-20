import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Letters, numbers, dots, underscores and hyphens only'),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(6, 'Reset token is required'),
  password: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

export const statusCreateSchema = z
  .object({
    type: z.enum(['text', 'image', 'video']),
    text: z.string().trim().max(1000).optional().default(''),
    caption: z.string().trim().max(500).optional().default(''),
    mediaUrl: z.string().trim().optional().default(''),
    mediaType: z.string().trim().optional().default(''),
    backgroundColor: z.string().trim().max(200).optional(),
    emoji: z.string().trim().max(32).optional().default(''),
    privacy: z.enum(['all', 'except', 'only']).optional().default('all'),
    excludedUsers: z.array(z.string()).optional().default([]),
    allowedUsers: z.array(z.string()).optional().default([]),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'text' && !val.text) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['text'],
        message: 'Text status content is required',
      });
    }
    if ((val.type === 'image' || val.type === 'video') && !val.mediaUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mediaUrl'],
        message: 'Uploaded media URL is required',
      });
    }
  });

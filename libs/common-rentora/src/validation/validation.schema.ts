import Joi from 'joi';

export const validationSchema = Joi.object({
  JWT_PRIMARY: Joi.string().required(),
  JWT_SECONDARY: Joi.string().required(),

  ADMIN_PRIMARY: Joi.string().required(),
  ADMIN_SECONDARY: Joi.string().required(),

  PORT: Joi.number().required(),

  POSTGRES_USER: Joi.string().required(),
  POSTGRES_PASSWORD: Joi.string().required(),
  POSTGRES_DB: Joi.string().required(),
  POSTGRES_HOST: Joi.string().required(),
  POSTGRES_PORT: Joi.number().required(),

  SMTP_HOST: Joi.string().required(),
  SMTP_PORT: Joi.number().required(),
  SMTP_SECURE: Joi.boolean().required(),
  SMTP_USER: Joi.string().required(),
  SMTP_PASS: Joi.string().required(),

  CLOUDINARY_CLOUD_NAME: Joi.string().required(),
  CLOUDINARY_API_KEY: Joi.string().required(),
  CLOUDINARY_API_SECRET: Joi.string().required(),

  SUPER_ADMIN: Joi.string().required(),

  OPENAI_API_KEY: Joi.string().required(),
  OPENAI_MODEL: Joi.string().required(),

  AI_DAILY_LIMIT: Joi.number().integer().min(1).max(1000).default(20),
  AI_RATE_LIMIT: Joi.number().integer().min(1).max(100).default(6),
  AI_RATE_WINDOW_SECONDS: Joi.number().integer().min(1).max(3600).default(60),
  AI_MAX_HISTORY_TURNS: Joi.number().integer().min(1).max(30).default(8),
  AI_HISTORY_TTL_SECONDS: Joi.number()
    .integer()
    .min(60)
    .max(604800)
    .default(86400),
  AI_MAX_OUTPUT_TOKENS: Joi.number().integer().min(64).max(2000).default(450),
  AI_MAX_RESPONSE_CHARACTERS: Joi.number()
    .integer()
    .min(500)
    .max(12000)
    .default(4000),
  AI_TIMEOUT_MS: Joi.number().integer().min(1000).max(120000).default(15000),
  
  GOOGLE_CLIENT_ID: Joi.string().required(),
  GOOGLE_CLIENT_SECRET: Joi.string().required(),
  GOOGLE_CALLBACK_URL: Joi.string().required()

});
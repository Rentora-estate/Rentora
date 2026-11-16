
import { registerAs } from '@nestjs/config';
import { IgoogleConfig } from '../models';

function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value?.trim()) {
    throw new Error(
      `Missing environment variable: ${name}`,
    );
  }

  return value;
}

export const googleConfig = registerAs(
  'googleConfig',
  (): IgoogleConfig => ({
    CLIENT_ID: requiredEnv('GOOGLE_CLIENT_ID'),
    CLIENT_SECRET: requiredEnv('GOOGLE_CLIENT_SECRET'),
    CALLBACK_URL: requiredEnv('GOOGLE_CALLBACK_URL'),
  }),
);

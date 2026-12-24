import { registerAs } from '@nestjs/config';
import { IJwtconfig } from '../models/jwt.config';

export const jwtconfig = registerAs('JWTCONFIG', (): IJwtconfig => {
  return {
    JWT_PRIMARY: process.env.JWT_SECRET1 as string,
    JWT_SECONDARY: process.env.JWT_SECRET2 as string,
    ADMIN_PRIMARY: process.env.ADMIN_SECRET1 as string,
    ADMIN_SECONDARY: process.env.ADMIN_SECRET2 as string,
  };
});


import { googleConfig } from '@app/common-rentora/configs';
import {
    Injectable,
    UnauthorizedException,
    Inject,
} from '@nestjs/common';

import type {
    ConfigType,
} from '@nestjs/config';

import {
    PassportStrategy,
} from '@nestjs/passport';

import {
    Strategy,
    Profile,
} from 'passport-google-oauth20';


@Injectable()
export class GoogleStrategy extends PassportStrategy(
    Strategy,
    'google',
) {
    constructor(
        @Inject(googleConfig.KEY)
        config: ConfigType<typeof googleConfig>,
    ) {
        super({
            clientID: config.CLIENT_ID,
            clientSecret: config.CLIENT_SECRET,
            callbackURL: config.CALLBACK_URL,
            scope: ['openid', 'email', 'profile'],
        });

    }

    async validate(
        _accessToken: string,
        _refreshToken: string,
        profile: Profile,
    ) {
        const googleId = profile.id;
        const email = profile.emails?.[0]?.value;

        const rawProfile = profile._json as {
            email_verified?: boolean | string;
        };

        const emailVerified =
            rawProfile?.email_verified === true ||
            rawProfile?.email_verified === 'true';

        if (!googleId || !email || !emailVerified) {
            throw new UnauthorizedException(
                'Google account is not verified',
            );
        }

        return {
            googleId,
            email: email.trim().toLowerCase(),
            name: profile.displayName ?? '',
            emailVerified: true,
        };
    }

}

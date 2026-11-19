import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

import { LoginDto } from './dto/login.dto';
import { CreateAuthDto } from './dto/auth.dto';
import { IJwtconfig } from '@app/common-rentora/models/jwt.config';
import {
  EmailStatusEnum,
  OAuthAccount,
  SecretCode,
  User,
  UserSecurity,
} from '@app/common-rentora/database/entity';
import { accauntSatus } from '@app/common-rentora/enums/accaunt-status';
import { SenderService } from '@app/common-rentora/smtp';
import { randomCode } from '@app/common-rentora/helpers';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { forgetPasswordDto } from './dto/forget.dto';
import { ChangedPassword } from './dto/acceptchangePassword.dto';
import { sendVerifyCodeDto } from './dto/sendverifyCode.dto';
import { I18nService, I18nContext } from 'nestjs-i18n';
import {
  createHmac,
  randomInt,
  randomUUID,
} from 'node:crypto';
import { RedisService } from '@app/common-rentora/redis/redis.service';
import { JwtPayload, VerifiedGoogleProfile } from '@app/common-rentora/interfaces';
import { GoogleRegistrationService } from './google-registration.service';
import { CompleteGoogleRegistrationDto } from './dto/complete-google-registration.dto';

@Injectable()
export class AuthService {
  private jwtconfig: IJwtconfig;

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    @InjectRepository(UserSecurity)
    private readonly usersecurityRepo: Repository<UserSecurity>,

    @InjectRepository(SecretCode)
    private readonly secretCodeRepo: Repository<SecretCode>,

    @InjectRepository(OAuthAccount)
    private readonly oauthRepo: Repository<OAuthAccount>,

    private readonly jwtservice: JwtService,
    private readonly redisservice: RedisService,
    private readonly configService: ConfigService,
    private readonly senderservice: SenderService,
    private readonly i18n: I18nService,
    private readonly dataSource: DataSource,
    private readonly googleRegistration: GoogleRegistrationService,
  ) {
    this.jwtconfig = this.configService.get('JWTCONFIG') as IJwtconfig;
  }


  private resetEmailKey(gmail: string): string {
    const email = gmail.trim().toLowerCase();

    return createHmac(
      'sha256',
      this.jwtconfig.JWT_SECRET1,
    )
      .update(`password-reset-email:${email}`)
      .digest('hex');
  }

  private resetCodeHash(
    gmail: string,
    code: string,
  ): string {
    const email = gmail.trim().toLowerCase();

    return createHmac(
      'sha256',
      this.jwtconfig.JWT_SECRET1,
    )
      .update(`password-reset-code:${email}:${code}`)
      .digest('hex');
  }



  private async generateToken(user: User) {
    const sessionVersion =
      await this.redisservice.get(
        `auth:session-version:${user.id}`,
      );

    const token = await this.jwtservice.signAsync(
      {
        sub: user.id,
        gmail: user.gmail,
        role: user.userRole,
        jti: randomUUID(),
        sv: sessionVersion ?? undefined,
      },
      {
        secret: this.jwtconfig.JWT_SECRET1,
      },
    );

    return {
      accessToken: token,
    };
  }


  private t(key: string, args?: Record<string, any>): string {
    return this.i18n.t(key, {
      lang: I18nContext.current()?.lang || 'en',
      args,
    });
  }

  async register(dto: CreateAuthDto) {
    const exists = await this.userRepo.findOne({ where: { gmail: dto.gmail } });

    if (exists) {
      throw new BadRequestException(this.t('auth.USER_ALREADY_EXISTS'));
    }

    const hashPassword = await bcrypt.hash(dto.password, 10);

    const user = this.userRepo.create({
      name: dto.name,
      gmail: dto.gmail,
      password: hashPassword,
      age: dto.age,
      phone: dto.phone,
      accauntStatus: accauntSatus.ACTIVE,
      gmailStatus: EmailStatusEnum.NOT_VERIFIED,
    });

    await this.userRepo.save(user);

    const security = this.usersecurityRepo.create({
      user,
      temporaryBlock: 0,
      permanetlyBlock: false,
      totalAttemps: 0,
      temporaryBlockUntil: null,
    });
    await this.usersecurityRepo.save(security);

    if (user.gmail) {
      void this.senderservice
        .sendEmail({
          to: user.gmail,
          from: process.env.SMTP_FROM || 'no-reply@rentora.am',
          subject: 'Welcome to Rentora',
          template: 'welcome-message',
          context: {
            name: user.name || user.gmail || 'USER',
            year: new Date().getFullYear(),
          },
        })
        .catch((error) => {
          console.error('Email sending failed:', error);
        });
    }

    const token = await this.generateToken(user);

    return {
      ...token,
      message: this.t('auth.REGISTER_SUCCESS', {
        name: user.name || user.gmail,
      }),
    };
  }

  async login(dto: LoginDto) {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.password')
      .leftJoinAndSelect('user.security', 'security')
      .where('user.gmail = :gmail', { gmail: dto.gmail })
      .getOne();

    if (!user) {
      throw new UnauthorizedException(this.t('auth.INCORRECT_CREDENTIALS'));
    }

    if (user.accauntStatus === accauntSatus.PERMANETLY_BLOCK) {
      throw new ForbiddenException(this.t('auth.PERMANENTLY_BANNED'));
    }

    let security = user.security;
    if (!security) {
      security = this.usersecurityRepo.create({
        user,
        temporaryBlock: 0,
        permanetlyBlock: false,
        totalAttemps: 0,
        temporaryBlockUntil: null,
      });
      await this.usersecurityRepo.save(security);
      user.security = security;
    }

    if (
      user.accauntStatus === accauntSatus.TEMPORARY_BLOCK &&
      security.temporaryBlockUntil
    ) {
      const now = new Date();
      if (now < security.temporaryBlockUntil) {
        const remaining = Math.ceil(
          (security.temporaryBlockUntil.getTime() - now.getTime()) / 60000,
        );
        throw new ForbiddenException(
          this.t('auth.TEMPORARILY_BLOCKED_REMAINING', { remaining }),
        );
      }

      user.accauntStatus = accauntSatus.ACTIVE;
      security.temporaryBlockUntil = null;
      await this.userRepo.save(user);
      await this.usersecurityRepo.save(security);
    }

    if (!user.password) {
      throw new UnauthorizedException(this.t('auth.INCORRECT_CREDENTIALS'));
    }

    const passwordCompare = await bcrypt.compare(dto.password, user.password);

    if (!passwordCompare) {
      security.totalAttemps += 1;

      if (security.totalAttemps >= 3) {
        security.totalAttemps = 0;
        security.temporaryBlock += 1;

        const blockUntil = new Date(Date.now() + 15 * 60 * 1000);
        security.temporaryBlockUntil = blockUntil;
        user.accauntStatus = accauntSatus.TEMPORARY_BLOCK;

        await this.userRepo.save(user);
        await this.usersecurityRepo.save(security);

        if (security.temporaryBlock >= 5) {
          security.permanetlyBlock = true;
          user.accauntStatus = accauntSatus.PERMANETLY_BLOCK;
          await this.userRepo.save(user);
          await this.usersecurityRepo.save(security);
          throw new ForbiddenException(
            this.t('auth.PERMANENTLY_BLOCKED_ATTEMPTS'),
          );
        }

        throw new ForbiddenException(this.t('auth.TEMPORARILY_BLOCKED_15'));
      }

      await this.usersecurityRepo.save(security);
      throw new UnauthorizedException(this.t('auth.INCORRECT_CREDENTIALS'));
    }

    if (security.totalAttemps !== 0 || security.temporaryBlockUntil !== null) {
      security.totalAttemps = 0;
      security.temporaryBlockUntil = null;

      await this.usersecurityRepo.save(security);
    }

    if (user.accauntStatus !== accauntSatus.ACTIVE) {
      user.accauntStatus = accauntSatus.ACTIVE;

      await this.userRepo.save(user);
    }

    if (user.gmail) {
      try {
        void this.senderservice.sendEmail({
          to: user.gmail,
          from: process.env.SMTP_FROM || 'no-reply@rentora.am',
          subject: 'New Sign-In to Rentora',
          template: 'login-message',
          context: {
            name: user.name || user.gmail || 'USER',
            year: new Date().getFullYear(),
          },
        });
      } catch (error) {
        console.error('Email sending failed:', error);
      }
    }

    const token = await this.generateToken(user);

    return {
      ...token,
      message: this.t('auth.LOGIN_SUCCESS', { name: user.name || user.gmail }),
    };
  }

  async sendVerifyCode(dto: sendVerifyCodeDto) {
    const user = await this.userRepo.findOne({
      where: {
        gmail: dto.email,
      },
    });

    if (!user) {
      throw new NotFoundException(this.t('auth.USER_NOT_FOUND'));
    }

    await this.secretCodeRepo.delete({
      user: {
        id: user.id,
      },
    });

    const generated = this.secretCodeRepo.create({
      code: randomCode().toString(),
      user,
      createdAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    await this.secretCodeRepo.save(generated);

    void this.senderservice.sendEmail({
      to: user.gmail,
      from: process.env.SMTP_FROM || 'no-reply@example.com',
      subject: 'Verify Email',
      template: 'verify-email',
      context: {
        name: user.name || user.gmail,
        code: generated.code,
        year: new Date().getFullYear(),
      },
    });

    return {
      message: this.t('auth.VERIFICATION_CODE_SENT'),
    };
  }

  async VerifyEmail(dto: VerifyEmailDto, userId: number) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: { secretCode: true },
    });

    if (!user) {
      throw new BadRequestException(this.t('auth.USER_NOT_FOUND'));
    }

    if (user.gmailStatus === EmailStatusEnum.VERIFIED) {
      throw new BadRequestException(this.t('auth.EMAIL_ALREADY_VERIFIED'));
    }

    const secret = await this.secretCodeRepo.findOne({
      where: { code: dto.code, user: { id: user.id } },
    });

    if (!secret) {
      throw new BadRequestException(this.t('auth.INVALID_VERIFICATION_CODE'));
    }

    if (secret.createdAt < new Date()) {
      await this.secretCodeRepo.delete({
        id: secret.id,
      });

      throw new BadRequestException(this.t('auth.VERIFICATION_CODE_EXPIRED'));
    }
    user.gmailStatus = EmailStatusEnum.VERIFIED;
    await this.userRepo.save(user);

    return { message: this.t('auth.EMAIL_VERIFIED', { email: user.gmail }) };
  }

  async forgetPassword(dto: forgetPasswordDto) {
    const gmail = dto.gmail.trim().toLowerCase();
    const emailKey = this.resetEmailKey(gmail);

    const genericResponse = {
      message:
        'If the account is eligible, a reset code will be sent.',
    };

    // Maximum 3 reset requests per email per hour.
    const rate = await this.redisservice.incrementWithExpiry(
      `auth:reset:requests:${emailKey}`,
      3600,
    );

    if (rate.count > 3) {
      return genericResponse;
    }

    const user = await this.userRepo.findOne({
      where: { gmail },
    });

    // Do not reveal whether the account exists.
    if (
      !user ||
      user.gmailStatus !== EmailStatusEnum.VERIFIED
    ) {
      return genericResponse;
    }

    const code = randomInt(
      1_000_000,
      10_000_000,
    ).toString();

    const challengeKey =
      `auth:reset:challenge:${emailKey}`;

    const codeHash = this.resetCodeHash(
      gmail,
      code,
    );

    // Store only the code hash for 10 minutes.
    await this.redisservice.set(
      challengeKey,
      codeHash,
      600,
    );

    try {
      const sent = await this.senderservice.sendEmail({
        to: user.gmail,
        from:
          process.env.SMTP_FROM ||
          'no-reply@rentora.am',
        subject: 'Password Reset Code — Rentora',
        template: 'forget-password',
        context: {
          name: user.name || user.gmail || 'USER',
          code,
          year: new Date().getFullYear(),
        },
      });

      if (sent === false) {
        // Do not leave an unusable challenge active.
        await this.redisservice.delete(challengeKey);
      }
    } catch {
      await this.redisservice.delete(challengeKey);
    }

    return genericResponse;
  }



  async acceptChangePassword(dto: ChangedPassword) {
    const gmail = dto.gmail.trim().toLowerCase();

    const emailKey = this.resetEmailKey(gmail);

    const challengeKey =
      `auth:reset:challenge:${emailKey}`;

    const attemptsKey =
      `auth:reset:attempts:${emailKey}`;

    const expectedHash = this.resetCodeHash(
      gmail,
      dto.code,
    );

    const result =
      await this.redisservice.consumePasswordResetCode(
        challengeKey,
        attemptsKey,
        expectedHash,
      );

    if (result === 'blocked') {
      throw new BadRequestException(
        'Too many attempts. Please try again later.',
      );
    }

    if (result !== 'valid') {
      throw new BadRequestException(
        this.t('auth.INVALID_CODE'),
      );
    }

    const user = await this.userRepo.findOne({
      where: { gmail },
    });

    if (
      !user ||
      user.gmailStatus !== EmailStatusEnum.VERIFIED
    ) {
      throw new BadRequestException(
        this.t('auth.INVALID_CODE'),
      );
    }

    const hashPassword = await bcrypt.hash(
      dto.newPassword,
      10,
    );

    // Revoke old HTTP JWTs before changing the password.
    // If the database save fails, the user might need to
    // sign in again, but old tokens remain invalid.
    await this.redisservice.rotateUserSessionVersion(
      user.id,
      randomUUID(),
    );

    user.password = hashPassword;
    await this.userRepo.save(user);

    // Password successfully changed.
// Disconnect all existing WebSocket sessions.
try {
  await this.redisservice.publishAuthEvent({
    type: 'revoke-all',
    userId: user.id,
  });
} catch (error) {
  // Session version has already been rotated.
  // Old tokens will fail subsequent HTTP/WS checks.
  console.error(
    'Failed to publish session revocation:',
    error,
  );
}

    // The previous SQL secret-code record, if any,
    // is not used for password reset anymore.
    // Email verification continues using SecretCode.

    if (user.gmail) {
      void this.senderservice
        .sendEmail({
          to: user.gmail,
          from:
            process.env.SMTP_FROM ||
            'no-reply@rentora.am',
          subject: 'Password Changed — Rentora',
          template: 'new-password',
          context: {
            name: user.name || user.gmail,
            year: new Date().getFullYear(),
          },
        })
        .catch(() => {
          // Password change must not be rolled back
          // if the notification email fails.
        });
    }

    return {
      message: this.t('auth.PASSWORD_CHANGED'),
    };
  }

  async logout(token: string) {
    const payload = await this.jwtservice.verifyAsync<JwtPayload>(token, {
      secret: this.configService.getOrThrow<string>('JWT_SECRET1'),
    });

    if (!payload.jti || !payload.exp) {
      throw new UnauthorizedException('Invalid token');
    }

    const now = Math.floor(Date.now() / 1000);
    const ttl = payload.exp - now;


    if (ttl > 0) {
      // Persist the revocation first.
      await this.redisservice.set(
        `blacklist:token:${payload.jti}`,
        '1',
        ttl,
      );

      // Ask all Rentora API instances to disconnect
      // sockets authenticated with this JWT.
      try {
        await this.redisservice.publishAuthEvent({
          type: 'logout',
          jti: payload.jti,
        });
      } catch {
        // Blacklist remains the source of truth.
        // Pub/Sub is a best-effort disconnect signal.
      }
    }


    return {
      message: 'Logged out successfully',
    };
  }


  private isUniqueConstraintError(
    error: QueryFailedError,
  ): boolean {
    const driverError = error.driverError as {
      code?: string;
      errno?: number;
    };

    if (driverError.code === '23505') {
      return true;
    }

    if (driverError.errno === 1062) {
      return true;
    }

    return false;
  }


  async completeGoogleRegistration(
    dto: CompleteGoogleRegistrationDto,
  ) {
    const pending = await this.googleRegistration.consume(
      dto.registrationToken,
    );

    if (!pending.googleId || !pending.email) {
      throw new UnauthorizedException(
        'Invalid Google registration',
      );
    }

    const email = pending.email.trim().toLowerCase();
    const phone = dto.phone.trim();

    const existingOAuth = await this.oauthRepo.findOne({
      where: {
        provider: 'google',
        providerUserId: pending.googleId,
      },
    });

    if (existingOAuth) {
      throw new BadRequestException(
        'Google account is already registered',
      );
    }

    const existingEmail = await this.userRepo.findOne({
      where: { gmail: email },
    });

    if (existingEmail) {
      throw new BadRequestException(
        'Email is already registered. Sign in to link Google.',
      );
    }

    const existingPhone = await this.userRepo.findOne({
      where: { phone },
    });

    if (existingPhone) {
      throw new BadRequestException(
        'Phone number is already registered',
      );
    }

    let userId: number;

    try {
      userId = await this.dataSource.transaction(
        async (manager) => {
          const googleAccount = await manager.findOne(
            OAuthAccount,
            {
              where: {
                provider: 'google',
                providerUserId: pending.googleId,
              },
            },
          );

          if (googleAccount) {
            throw new BadRequestException(
              'Google account is already registered',
            );
          }

          const emailOwner = await manager.findOne(User, {
            where: { gmail: email },
          });

          if (emailOwner) {
            throw new BadRequestException(
              'Email is already registered',
            );
          }

          const phoneOwner = await manager.findOne(User, {
            where: { phone },
          });

          if (phoneOwner) {
            throw new BadRequestException(
              'Phone number is already registered',
            );
          }

          const user = manager.create(User, {
            name: pending.name || email.split('@')[0],
            gmail: email,
            phone,
            age: dto.age,
            password: null,
            gmailStatus: EmailStatusEnum.NOT_VERIFIED,
            accauntStatus: accauntSatus.ACTIVE,
          });

          const savedUser = await manager.save(User, user);

          const security = manager.create(UserSecurity, {
            user: savedUser,
            temporaryBlock: 0,
            permanetlyBlock: false,
            totalAttemps: 0,
            temporaryBlockUntil: null,
          });

          await manager.save(UserSecurity, security);

          const oauth = manager.create(OAuthAccount, {
            provider: 'google',
            providerUserId: pending.googleId,
            user: savedUser,
          });

          await manager.save(OAuthAccount, oauth);

          return savedUser.id;
        },
      );
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        this.isUniqueConstraintError(error)
      ) {
        throw new BadRequestException(
          'Account data is already registered',
        );
      }

      throw error;
    }

    const createdUser = await this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.userRole')
      .where('user.id = :id', { id: userId })
      .getOneOrFail();

    const token = await this.generateToken(createdUser);

    return {
      ...token,
      message: 'Google registration completed',
    };
  }


  async googleLogin(profile: VerifiedGoogleProfile) {
    if (
      !profile.googleId ||
      !profile.email ||
      profile.emailVerified !== true
    ) {
      throw new UnauthorizedException(
        'Invalid Google account',
      );
    }

    const email = profile.email.trim().toLowerCase();

    // 1. Ищем привязанный Google-аккаунт.
    const oauth = await this.oauthRepo.findOne({
      where: {
        provider: 'google',
        providerUserId: profile.googleId,
      },
      relations: {
        user: {
          security: true,
        },
      },
    });

    if (oauth) {
      const user = oauth.user;

      // 2. Не допускаем обхода блокировок.
      if (
        user.accauntStatus !== accauntSatus.ACTIVE ||
        user.security?.permanetlyBlock ||
        (user.security?.temporaryBlockUntil &&
          user.security.temporaryBlockUntil > new Date())
      ) {
        throw new ForbiddenException(
          'Account is blocked',
        );
      }

      // 3. Загружаем роль для JWT.
      const authenticatedUser = await this.userRepo
        .createQueryBuilder('user')
        .addSelect('user.userRole')
        .where('user.id = :id', { id: user.id })
        .getOneOrFail();

      return {
        status: 'authenticated' as const,
        ...(await this.generateToken(authenticatedUser)),
      };
    }

    // 4. Проверяем совпадение email.
    const existingUser = await this.userRepo.findOne({
      where: { gmail: email },
    });

    if (existingUser) {
      return {
        status: 'link_required' as const,
      };
    }

    // 5. Начинаем регистрацию через Redis.
    const registrationToken =
      await this.googleRegistration.create({
        googleId: profile.googleId,
        email,
        name: profile.name,
      });

    return {
      status: 'registration_required' as const,
      registrationToken,
    };
  }


}

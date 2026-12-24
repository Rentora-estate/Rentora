import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

import { Admin, AdminSecretcode } from '@app/common-rentora/database/entity';
import { adminRoleEnum } from '@app/common-rentora/enums';
import { IJwtconfig } from '@app/common-rentora/models';
import { CreateAdminDto } from './dto/create-admin-dto';
import { LoginAdminDto } from './dto/login.dto';
import { SenderService } from '@app/common-rentora/smtp';
import { changeAdminPasswordDto } from './dto/change-password.dto';
import { SendCodeChangePasswordDto } from './dto/send-code-change-password';
import { NewPassowrdDto } from './dto/new-password.dto';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { RedisService } from '@app/common-rentora';
import { createHmac, randomInt, randomUUID } from 'crypto';

@Injectable()
export class AdminAuthService {
  private readonly jwtconfig: IJwtconfig;

  constructor(
    @InjectRepository(Admin)
    private readonly adminrepo: Repository<Admin>,

    @InjectRepository(AdminSecretcode)
    private readonly secretCodeRepo: Repository<AdminSecretcode>,

    private readonly jwtservice: JwtService,
    private readonly configService: ConfigService,
    private readonly senderservice: SenderService,
    private readonly i18n: I18nService,
    private readonly redisService: RedisService,
  ) {
    this.jwtconfig = this.configService.get('JWTCONFIG') as IJwtconfig;
  }


  private adminResetEmailKey(gmail: string): string {
    const email = gmail.trim().toLowerCase();

    return createHmac(
      'sha256',
      this.jwtconfig.ADMIN_PRIMARY,
    )
      .update(`admin-reset-email:${email}`)
      .digest('hex');
  }

  private adminResetCodeHash(
    gmail: string,
    code: string,
  ): string {
    const email = gmail.trim().toLowerCase();

    return createHmac(
      'sha256',
      this.jwtconfig.ADMIN_PRIMARY,
    )
      .update(`admin-reset-code:${email}:${code}`)
      .digest('hex');
  }


  private t(key: string, args?: Record<string, any>): string {
    return this.i18n.t(key, {
      lang: I18nContext.current()?.lang || 'am',
      args,
    });
  }


  private async generateToken(admin: Admin) {
    const sessionVersion =
      await this.redisService.get(
        `admin:session-version:${admin.id}`,
      );

    const token = await this.jwtservice.signAsync({
      sub: admin.id,
      gmail: admin.gmail,
      role: admin.adminRole,
      type: 'ADMIN',
      jti: randomUUID(),
      sv: sessionVersion ?? undefined,
    });

    return {
      accessToken: token,
    };
  }


  async loginAdmin(dto: LoginAdminDto) {
    const gmail = dto.gmail.trim().toLowerCase();

    const accountKey = createHmac(
      'sha256',
      this.jwtconfig.ADMIN_PRIMARY,
    )
      .update(`admin-login:${gmail}`)
      .digest('hex');

    const attemptsKey = `admin:login:attempts:${accountKey}`;

    const attempts = await this.redisService.get(attemptsKey);

    if (attempts && Number(attempts) >= 5) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    const admin = await this.adminrepo
      .createQueryBuilder('admin')
      .addSelect('admin.password')
      .where('LOWER(admin.gmail) = :gmail', { gmail })
      .getOne();

    const passwordValid =
      admin?.password
        ? await bcrypt.compare(dto.password, admin.password)
        : false;

    if (!admin || !passwordValid) {
      await this.redisService.incrementWithExpiry(
        attemptsKey,
        15 * 60,
      );

      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    await this.redisService.delete(attemptsKey);

    if (admin.gmail) {
      void this.senderservice
        .sendEmail({
          to: admin.gmail,
          from:
            process.env.SMTP_FROM ||
            'no-reply@rentora.am',
          subject: 'Admin Sign-In Notification — Rentora',
          template: 'admin-login-message',
          context: {
            name: admin.name || admin.gmail,
            gmail: admin.gmail,
            role: admin.adminRole,
            loginTime: new Date().toLocaleString(),
            year: new Date().getFullYear(),
          },
        })
        .catch(() => {
          // Login remains successful even if email fails.
        });
    }

    return this.generateToken(admin);
  }


  async createAdmin(dto: CreateAdminDto, adminId: number) {
    const superAdmin = await this.adminrepo.findOne({
      where: {
        id: adminId,
      },
    });

    if (!superAdmin) {
      throw new BadRequestException(this.t('adminAuth.ADMIN_NOT_FOUND'));
    }

    if (superAdmin.adminRole !== adminRoleEnum.super_admin) {
      throw new ForbiddenException(this.t('adminAuth.ONLY_SUPER_ADMIN_CREATE'));
    }

    const exists = await this.adminrepo.findOne({
      where: {
        gmail: dto.gmail,
      },
    });

    if (exists) {
      throw new BadRequestException(this.t('adminAuth.ADMIN_ALREADY_EXISTS'));
    }

    const password = await bcrypt.hash(dto.password, 10);

    const newAdmin = this.adminrepo.create({
      name: dto.name,
      gmail: dto.gmail.trim().toLowerCase(),
      password,
      adminRole: adminRoleEnum.admin,
    });

    await this.adminrepo.save(newAdmin);

    return {
      message: this.t('adminAuth.ADMIN_CREATED', { name: newAdmin.name }),
    };
  }

  async changeAdminPassword(dto: changeAdminPasswordDto, adminId: number) {
    const admin = await this.adminrepo.findOne({
      where: { id: adminId },
    });

    if (!admin) {
      throw new BadRequestException(this.t('adminAuth.ADMIN_NOT_FOUND'));
    }

    const isMatch = await bcrypt.compare(dto.oldPassword, admin.password);

    if (!isMatch) {
      throw new BadRequestException(this.t('adminAuth.INVALID_OLD_PASSWORD'));
    }

    if (dto.oldPassword === dto.newPassword) {
      throw new BadRequestException(
        this.t('adminAuth.NEW_PASSWORD_MUST_BE_DIFFERENT'),
      );
    }

    const samePassword = await bcrypt.compare(dto.newPassword, admin.password);

    if (samePassword) {
      throw new BadRequestException(
        this.t('adminAuth.NEW_PASSWORD_MUST_BE_DIFFERENT'),
      );
    }

    const newPasswordHash = await bcrypt.hash(
      dto.newPassword,
      10,
    );

    // Revoke existing admin JWTs before saving.
    await this.redisService.set(
      `admin:session-version:${admin.id}`,
      randomUUID(),
    );

    admin.password = newPasswordHash;

    await this.adminrepo.save(admin);

    if (admin.gmail) {
      void this.senderservice.sendEmail({
        to: admin.gmail,
        from: process.env.SMTP_FROM || 'no-reply@rentora.am',
        subject: 'Admin Password Changed — Rentora',
        template: 'admin-password',
        context: {
          name: admin.name || admin.gmail,
          gmail: admin.gmail,
          role: admin.adminRole,
          changedAt: new Date().toLocaleString(),
          year: new Date().getFullYear(),
        },
      });
    }

    const superAdminEmail = process.env.SUPER_ADMIN;

    if (superAdminEmail) {
      void this.senderservice.sendEmail({
        to: superAdminEmail,
        from: process.env.SMTP_FROM || 'no-reply@rentora.am',
        subject: 'Rentora Admin Password Changed',
        template: 'admin-password',
        context: {
          name: admin.name || admin.gmail,
          gmail: admin.gmail,
          adminName: admin.name,
          adminEmail: admin.gmail,
          role: admin.adminRole,
          changedAt: new Date().toLocaleString(),
          year: new Date().getFullYear(),
        },
      });
    }

    return {
      message: this.t('adminAuth.PASSWORD_CHANGED'),
    };
  }

  async SendCodeforgetPassword(
    dto: SendCodeChangePasswordDto,
  ) {
    const gmail = dto.gmail.trim().toLowerCase();

    const emailKey = this.adminResetEmailKey(gmail);

    const genericResponse = {
      message:
        'If the administrator account exists, a verification code will be sent.',
    };

    const rate =
      await this.redisService.incrementWithExpiry(
        `admin:reset:requests:${emailKey}`,
        3600,
      );

    if (rate.count > 3) {
      return genericResponse;
    }

    const admin = await this.adminrepo.findOne({
      where: { gmail },
    });

    if (!admin) {
      return genericResponse;
    }

    const code = randomInt(
      1_000_000,
      10_000_000,
    ).toString();

    const challengeKey =
      `admin:reset:challenge:${emailKey}`;

    const codeHash = this.adminResetCodeHash(
      gmail,
      code,
    );

    await this.redisService.set(
      challengeKey,
      codeHash,
      600,
    );

    try {
      const sent = await this.senderservice.sendEmail({
        to: admin.gmail,
        from:
          process.env.SMTP_FROM ||
          'no-reply@rentora.am',
        subject: 'Admin Password Reset — Rentora',
        template: 'forget-password',
        context: {
          name: admin.name || admin.gmail,
          code,
          year: new Date().getFullYear(),
        },
      });

      if (sent === false) {
        await this.redisService.delete(challengeKey);
      }
    } catch {
      await this.redisService.delete(challengeKey);
    }

    return genericResponse;
  }


  async acceptNewpassword(dto: NewPassowrdDto) {
    const gmail = dto.gmail.trim().toLowerCase();

    const emailKey =
      this.adminResetEmailKey(gmail);

    const challengeKey =
      `admin:reset:challenge:${emailKey}`;

    const attemptsKey =
      `admin:reset:attempts:${emailKey}`;

    const expectedHash =
      this.adminResetCodeHash(
        gmail,
        dto.code,
      );

    const result =
      await this.redisService.consumePasswordResetCode(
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
        'Invalid or expired verification code',
      );
    }

    const admin = await this.adminrepo.findOne({
      where: { gmail },
    });

    if (!admin) {
      throw new BadRequestException(
        'Invalid verification code',
      );
    }

    const samePassword = await bcrypt.compare(
      dto.newPassword,
      admin.password,
    );

    if (samePassword) {
      throw new BadRequestException(
        this.t(
          'adminAuth.NEW_PASSWORD_MUST_BE_DIFFERENT_PREVIOUS',
        ),
      );
    }

    const hashPassword = await bcrypt.hash(
      dto.newPassword,
      10,
    );

    // Revoke existing admin JWTs.
    await this.redisService.set(
      `admin:session-version:${admin.id}`,
      randomUUID(),
    );

    admin.password = hashPassword;
    await this.adminrepo.save(admin);

    if (admin.gmail) {
      void this.senderservice
        .sendEmail({
          to: admin.gmail,
          from:
            process.env.SMTP_FROM ||
            'no-reply@rentora.am',
          subject: 'Admin Password Changed — Rentora',
          template: 'admin-password',
          context: {
            name: admin.name || admin.gmail,
            gmail: admin.gmail,
            role: admin.adminRole,
            changedAt: new Date().toLocaleString(),
            year: new Date().getFullYear(),
          },
        })
        .catch(() => { });
    }

    return {
      message: this.t('adminAuth.PASSWORD_CHANGED'),
    };
  }

}

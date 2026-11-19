import {
  Admin,
  Property,
  PropertyDeletionLog,
} from '@app/common-rentora/database/entity';
import {
  adminRoleEnum,
  PropertyPublishing,
  PropertyStatus,
} from '@app/common-rentora/enums';
import { SenderService } from '@app/common-rentora/smtp';
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { deleteUserPropertyDto as DeleteUserPropertyDto } from './dto/delete-user-property.dto';
import { PaginationDto } from './dto/pagination.dto';

@Injectable()
export class AdminsPropertiesService {
  constructor(
    @InjectRepository(Property)
    private readonly propertyrepo: Repository<Property>,

    @InjectRepository(Admin)
    private readonly adminRepo: Repository<Admin>,

    @InjectRepository(PropertyDeletionLog)
    private readonly propertyDeletedrepo: Repository<PropertyDeletionLog>,

    private readonly senderserive: SenderService,
    private readonly dataSource: DataSource,

    private readonly i18n: I18nService,
  ) { }


  async getPaginatedProperties(
    publishing: PropertyPublishing,
    pagination: PaginationDto,
  ) {
    const page = pagination.page ?? 1;
    const limit = pagination.limit ?? 20;

    const [properties, total] =
      await this.propertyrepo.findAndCount({
        where: {
          publishing,
          ...(publishing === PropertyPublishing.ACTIVE
            ? { status: PropertyStatus.ACTIVE }
            : {}),
        },

        relations: {
          owner: true,
          images: true,
          agency: {
            image: true,
          },
        },

        order: {
          createdAt: 'DESC',
          id: 'DESC',
        },

        skip: (page - 1) * limit,
        take: limit,
      });

    const data = properties.map((property) => {
      const { owner, ...propertyData } = property;

      return {
        ...propertyData,
        owner: owner
          ? {
            id: owner.id,
            name: owner.name,
            gmail: owner.gmail,
            phone: owner.phone,
          }
          : null,
      };
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    };
  }



  private async findModerationProperties(
    publishing: PropertyPublishing,
    status?: PropertyStatus,
  ) {
    const properties = await this.propertyrepo.find({
      where: {
        publishing,
        ...(status !== undefined ? { status } : {}),
      },
      relations: {
        owner: true,
        images: true,
        agency: { image: true },
      },
      order: {
        createdAt: 'DESC',
      },
      take: 50,
    });

    return properties.map((property) => {
      const { owner, ...propertyData } = property;

      return {
        ...propertyData,
        owner: owner
          ? {
            id: owner.id,
            name: owner.name,
            gmail: owner.gmail,
            phone: owner.phone,
          }
          : null,
      };
    });
  }


  private t(key: string, args?: Record<string, any>): string {
    return this.i18n.t(key, {
      lang: I18nContext.current()?.lang || 'am',
      args,
    });
  }


  async viewActiveProperties() {
    return this.findModerationProperties(
      PropertyPublishing.ACTIVE,
      PropertyStatus.ACTIVE,
    );
  }

  async viewRejectedProperties() {
    return this.findModerationProperties(
      PropertyPublishing.REJECTED,
    );
  }

  async viewExpiredProperties() {
    return this.findModerationProperties(
      PropertyPublishing.EXPIRED,
    );
  }

  async viewOneProperty(propertyId: number, adminId: number) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });

    if (!admin) {
      throw new BadRequestException(this.t('adminProperty.TRY_AGAIN_LATER'));
    }

    const property = await this.propertyrepo.findOne({
      where: { id: propertyId },
      relations: { owner: true, images: true, agency: { image: true } },
    });

    if (!property) {
      throw new BadRequestException(this.t('adminProperty.PROPERTY_NOT_FOUND'));
    }

    const { owner, ...propertyData } = property;

    return {
      ...propertyData,
      owner: owner
        ? {
          id: owner.id,
          name: owner.name,
          gmail: owner.gmail,
          phone: owner.phone,
        }
        : null,
    };
  }

  async acceptPropertyListing(propertyId: number, adminId: number) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });

    if (!admin) {
      throw new BadRequestException(this.t('adminProperty.TRY_AGAIN_LATER'));
    }

    const property = await this.propertyrepo.findOne({
      where: { id: propertyId },
      relations: { owner: true },
    });

    if (!property) {
      throw new BadRequestException(this.t('adminProperty.PROPERTY_NOT_FOUND'));
    }

    if (property.publishing === PropertyPublishing.ACTIVE) {
      throw new BadRequestException(
        this.t('adminProperty.PROPERTY_ALREADY_ACCEPTED'),
      );
    }

    if (property.publishing === PropertyPublishing.REJECTED) {
      throw new BadRequestException(
        this.t('adminProperty.PROPERTY_ALREADY_REJECTED'),
      );
    }

    property.publishing = PropertyPublishing.ACTIVE;
    await this.propertyrepo.save(property);

    const user = property.owner;
    if (user) {
      void this.senderserive.sendEmail({
        to: user.gmail,
        from: process.env.SMTP_FROM || 'no-reply@rentora.am',
        subject: 'Property Approved — Rentora',
        template: 'property-accepted',
        context: {
          name: user.name || user.gmail,
          propertyTitle: property.title,
          propertyId: property.id,
          year: new Date().getFullYear(),
        },
      });
    }

    return { message: this.t('adminProperty.PROPERTY_ACCEPTED') };
  }

  async viewPropertyListing() {
    return this.findModerationProperties(
      PropertyPublishing.PENDING,
    );
  }

  async rejectPropertyListing(propId: number, adminId: number) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });

    if (!admin) {
      throw new BadRequestException(this.t('adminProperty.TRY_AGAIN_LATER'));
    }

    const property = await this.propertyrepo.findOne({
      where: { id: propId },
      relations: { owner: true },
    });

    if (!property) {
      throw new BadRequestException(this.t('adminProperty.PROPERTY_NOT_FOUND'));
    }

    if (property.publishing === PropertyPublishing.ACTIVE) {
      throw new BadRequestException(
        this.t('adminProperty.PROPERTY_ALREADY_ACCEPTED'),
      );
    }

    if (property.publishing === PropertyPublishing.REJECTED) {
      throw new BadRequestException(
        this.t('adminProperty.PROPERTY_ALREADY_REJECTED'),
      );
    }

    property.publishing = PropertyPublishing.REJECTED;
    await this.propertyrepo.save(property);

    const user = property.owner;
    if (user) {
      void this.senderserive.sendEmail({
        to: user.gmail,
        from: process.env.SMTP_FROM || 'no-reply@rentora.am',
        subject: 'Property Moderation Update — Rentora',
        template: 'property-rejected',
        context: {
          name: user.name || user.gmail,
          propertyTitle: property.title,
          propertyId: property.id,
          year: new Date().getFullYear(),
        },
      });
    }

    return { message: this.t('adminProperty.PROPERTY_REJECTED') };
  }

  async achiveProperty(propId: number, adminId: number) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });

    if (!admin) {
      throw new BadRequestException(this.t('adminProperty.TRY_AGAIN_LATER'));
    }

    const property = await this.propertyrepo.findOne({
      where: { id: propId },
      relations: { owner: true },
    });

    if (!property) {
      throw new BadRequestException(this.t('adminProperty.PROPERTY_NOT_FOUND'));
    }

    if (property.status === PropertyStatus.ARCHIVED) {
      throw new BadRequestException(
        this.t('adminProperty.PROPERTY_ALREADY_ARCHIVED'),
      );
    }

    property.status = PropertyStatus.ARCHIVED;
    await this.propertyrepo.save(property);

    const user = property.owner;
    if (user) {
      void this.senderserive.sendEmail({
        to: user.gmail,
        from: process.env.SMTP_FROM || 'no-reply@rentora.am',
        subject: 'Property Archived — Rentora',
        template: 'property-archived',
        context: {
          name: user.name || user.gmail,
          propertyTitle: property.title,
          propertyId: property.id,
          archivedAt: new Date().toLocaleString(),
          year: new Date().getFullYear(),
        },
      });
    }

    return { message: this.t('adminProperty.PROPERTY_ARCHIVED') };
  }

  async restoreProperty(propId: number, adminId: number) {
    const admin = await this.adminRepo.findOne({
      where: {
        id: adminId,
      },
    });

    if (!admin) {
      throw new BadRequestException(this.t('adminProperty.ADMIN_NOT_FOUND'));
    }

    const property = await this.propertyrepo.findOne({
      where: {
        id: propId,
      },
    });

    if (!property) {
      throw new BadRequestException(this.t('adminProperty.PROPERTY_NOT_FOUND'));
    }

    if (property.status === PropertyStatus.ACTIVE) {
      throw new BadRequestException(
        this.t('adminProperty.PROPERTY_ALREADY_ACTIVE'),
      );
    }

    property.status = PropertyStatus.ACTIVE;

    if (property.publishing !== PropertyPublishing.ACTIVE) {
      property.publishing = PropertyPublishing.PENDING;
    }

    await this.propertyrepo.save(property);

    return {
      message: this.t('adminProperty.PROPERTY_RESTORED'),
    };
  }


  async deleteProperty(
    propId: number,
    adminId: number,
    dto: DeleteUserPropertyDto,
  ) {
    const admin = await this.adminRepo.findOne({
      where: { id: adminId },
    });

    if (
      !admin ||
      admin.adminRole !== adminRoleEnum.super_admin
    ) {
      throw new ForbiddenException(
        'Only super administrators can delete properties',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const property = await manager.findOne(Property, {
        where: { id: propId },
      });

      if (!property) {
        throw new BadRequestException(
          this.t('adminProperty.PROPERTY_NOT_FOUND'),
        );
      }

      // Both operations must succeed together.
      await manager.remove(Property, property);

      const deletionLog = manager.create(
        PropertyDeletionLog,
        {
          propertyId: propId,
          reason: dto.reason,
          admin: { id: adminId },
        },
      );

      await manager.save(PropertyDeletionLog, deletionLog);

      return {
        message: this.t('adminProperty.PROPERTY_DELETED'),
      };
    });
  }

}

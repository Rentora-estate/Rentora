import {
  Agency,
  EmailStatusEnum,
  Property,
  PropertyImage,
  PropertyViews,
  Report,
  User,
} from '@app/common-rentora/database/entity';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { I18nContext, I18nService } from 'nestjs-i18n';

import { CreatePropertyDto } from './dto/create-property.dto';
import {
  accauntSatus,
  PropertyPublishing,
  PropertyStatus,
} from '@app/common-rentora/enums';
import { changePropertyDto } from './dto/change-property.dto';
import { PhotoValidator } from '@app/common-rentora/helpers';
import { UploadService } from '../upload/upload.service';
import { SenderService } from '@app/common-rentora/smtp';
import { CreateReportDto } from './dto/create-report.dto';
import { PropertyMapDto } from './dto/property-map.dto';
import { applyPropertyFilters } from '../search/property-filter.helper';
import { PropertyPriceHistory } from '@app/common-rentora/database/entity/price-history';
import { SubscriptionService } from '../subscription/subscription.service';
import { CatalogPaginationDto } from './dto/catalog-pagination.dto';

@Injectable()
export class PropertiesService {
  private readonly logger = new Logger(PropertiesService.name);
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    @InjectRepository(Property)
    private readonly propertyRepo: Repository<Property>,

    @InjectRepository(PropertyImage)
    private readonly propertImageRepo: Repository<PropertyImage>,

    @InjectRepository(Report)
    private readonly reportRepo: Repository<Report>,

    @InjectRepository(PropertyPriceHistory)
    private readonly priceHistoryRepo: Repository<PropertyPriceHistory>,

    @InjectRepository(PropertyViews)
    private readonly propertyViews: Repository<PropertyViews>,

    @InjectRepository(Agency)
    private readonly agencyRepo: Repository<Agency>,

    private readonly uploadservice: UploadService,
    private readonly senderservice: SenderService,
    private readonly i18n: I18nService,
    private readonly subscriptionService: SubscriptionService,
    private readonly dataSource: DataSource,
  ) { }

  private t(key: string, args?: Record<string, any>): string {
    return this.i18n.t(key, {
      lang: I18nContext.current()?.lang || 'am',
      args,
    });
  }


  async paginatedProperties(
    pagination: CatalogPaginationDto,
  ) {
    const page = pagination.page ?? 1;
    const limit = pagination.limit ?? 20;

    const [properties, total] =
      await this.propertyRepo.findAndCount({
        where: {
          status: PropertyStatus.ACTIVE,
          publishing: PropertyPublishing.ACTIVE,
        },

        select: {
          id: true,
          title: true,
          description: true,
          price: true,
          currency: true,
          city: true,
          address: true,
          category: true,
          listing: true,
          rooms: true,
          area: true,
          status: true,
          publishing: true,
          boops: true,
          createdAt: true,
          owner: {
            id: true,
            name: true,
            phone: true,
            gmailStatus: true,
          },
        },

        relations: {
          owner: true,
          images: true,
          agency: {
            image: true,
          },
        },

        order: {
          boops: 'DESC',
          createdAt: 'DESC',
          id: 'DESC',
        },

        skip: (page - 1) * limit,
        take: limit,
      });

    return {
      data: properties,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    };
  }

async createProperty(
  userId: number,
  dto: CreatePropertyDto,
  files: Express.Multer.File[] = [],
) {
  if (files != null && !Array.isArray(files)) {
    throw new BadRequestException('Invalid files payload');
  }

  const safeFiles = Array.isArray(files) ? files : [];

  // 1. Verify user.
  const user = await this.userRepo.findOne({
    where: { id: userId },
  });

    // 1. Verify user.
    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new BadRequestException(
        this.t('property.USER_NOT_FOUND'),
      );
    }

    if (user.gmailStatus !== EmailStatusEnum.VERIFIED) {
      throw new BadRequestException(
        this.t('property.VERIFY_EMAIL'),
      );
    }

    // 2. Verify agency ownership.
    let agency: Agency | null = null;

    if (dto.agencyId !== undefined) {
      agency = await this.agencyRepo.findOne({
        where: { id: dto.agencyId },
        relations: { owner: true },
      });

      if (!agency) {
        throw new NotFoundException('Agency Not Found');
      }

      if (!agency.verified) {
        throw new ConflictException('Agency Not verified');
      }

      if (!agency.owner || agency.owner.id !== userId) {
        throw new ForbiddenException(
          'You cannot create a property for this agency',
        );
      }
    }

    // 3. Check property limit.
    await this.checkActivePropertyLimit(userId);

    // 4. Validate files before uploading.
    for (const file of safeFiles) {
      PhotoValidator.validator(file);
    }

    // 5. Upload images.
    const uploadedImages =
      await this.uploadservice.uploadImages(safeFiles);

    let savedProperty: Property;

    try {
      // 6. Save everything inside one transaction.
      savedProperty = await this.dataSource.transaction(
        async (manager) => {
          const propertyRepo =
            manager.getRepository(Property);

          const priceHistoryRepo =
            manager.getRepository(PropertyPriceHistory);

          const propertyImageRepo =
            manager.getRepository(PropertyImage);

          // Explicit allowlist of user-controlled fields.
          const property = propertyRepo.create({
            title: dto.title,
            description: dto.description,
            city: dto.city,
            category: dto.category,
            listing: dto.listing,

            price: dto.price,
            currency: dto.currency,
            rooms: dto.rooms,
            area: dto.area,

            bedrooms: dto.bedrooms,
            bathrooms: dto.bathrooms,
            floor: dto.floor,
            totalFloors: dto.totalFloors,
            ceilingHeight: dto.ceilingHeight,
            constructionYear: dto.constructionYear,
            condition: dto.condition,
            buildingType: dto.buildingType,
            features: dto.features,

            address: dto.address,
            latitude: dto.latitude,
            longitude: dto.longitude,

            // Server-controlled fields.
            owner: user,
            agency: agency ?? undefined,
            status: PropertyStatus.ACTIVE,
            publishing: PropertyPublishing.PENDING,
            boops: false,
          });


          const lockedUser = await manager
            .getRepository(User)
            .createQueryBuilder('user')
            .setLock('pessimistic_write')
            .where('user.id = :userId', { userId })
            .getOne();

          if (!lockedUser) {
            throw new NotFoundException('User not found');
          }

          if (lockedUser.accauntStatus !== accauntSatus.ACTIVE) {
            throw new ForbiddenException('User account is not active');
          }

          const config =
            await this.subscriptionService.getUserConfig(userId);

          const activeCount = await propertyRepo.count({
            where: {
              owner: { id: userId },
              status: PropertyStatus.ACTIVE,
            },
          });

          if (activeCount >= config.maxProperties) {
            throw new ForbiddenException(
              `Your ${config.plan} plan allows maximum ` +
              `${config.maxProperties} active properties`,
            );
          }


          const saved = await propertyRepo.save(property);

          // Initial price history.
          const priceHistory = priceHistoryRepo.create({
            property: saved,
            price: Number(saved.price),
            currency: saved.currency,
          });

          await priceHistoryRepo.save(priceHistory);

          // Uploaded images.
          if (uploadedImages.length > 0) {
            const images = uploadedImages.map(
              (uploaded, index) => {
                const file = safeFiles[index];

                return propertyImageRepo.create({
                  url: uploaded.secure_url,
                  publicId: uploaded.public_id,
                  size: file.size,
                  property: saved,
                });
              },
            );

            await propertyImageRepo.save(images);
          }

          return saved;
        },
      );
    } catch (error: unknown) {
      // Clean up Cloudinary files if DB transaction fails.
      const publicIds = uploadedImages.map(
        (image) => image.public_id,
      );

      if (publicIds.length > 0) {
        this.logger.warn(
          `Property creation failed. Cleaning up ${publicIds.length} Cloudinary images.`,
        );

        try {
          await this.uploadservice.deleteImages(publicIds);
        } catch (cleanupError: unknown) {
          this.logger.error(
            'Cloudinary cleanup failed',
            cleanupError instanceof Error
              ? cleanupError.stack
              : String(cleanupError),
          );
        }
      }

      throw error;
    }

    // 7. Send notification after successful commit.
    if (user.gmail) {
      void this.senderservice
        .sendEmail({
          to: user.gmail,
          from:
            process.env.SMTP_FROM ||
            'no-reply@rentora.am',
          subject: 'Property Listing Created — Rentora',
          template: 'created-property',
          context: {
            name: user.name || user.gmail,
            title: savedProperty.title,
            category: savedProperty.category,
            location:
              savedProperty.address || savedProperty.city,
            price: savedProperty.price,
            currency: savedProperty.currency,
            propertyId: savedProperty.id,
            year: new Date().getFullYear(),
          },
        })
        .catch((error: unknown) => {
          this.logger.error(
            'Failed to send property-created email',
            error instanceof Error
              ? error.stack
              : String(error),
          );
        });
    }

    // 8. Return the created property.
    return this.propertyRepo.findOne({
      where: { id: savedProperty.id },
      relations: {
        images: true,
        agency: { image: true },
      },
    });
  }

  async changeProperty(
    userId: number,
    propId: number,
    dto: changePropertyDto,
  ) {
    const property = await this.propertyRepo.findOne({
      where: {
        id: propId,
        owner: { id: userId },
      },
    });

    if (!property) {
      throw new BadRequestException(
        this.t('property.PROPERTY_NOT_FOUND'),
      );
    }

    const oldPrice = Number(property.price);
    const oldCurrency = property.currency;

    // Only editable property fields.
    // System fields are never copied from the request.

    const editableFields = [
      'title',
      'description',
      'city',
      'category',
      'listing',
      'price',
      'rooms',
      'area',
      'currency',
      'bedrooms',
      'bathrooms',
      'floor',
      'totalFloors',
      'ceilingHeight',
      'constructionYear',
      'condition',
      'buildingType',
      'features',
      'address',
      'latitude',
      'longitude',
    ] as const;

    for (const field of editableFields) {
      if (dto[field] !== undefined) {
        Object.assign(property, {
          [field]: dto[field],
        });
      }
    }

    const savedProperty =
      await this.propertyRepo.save(property);

    const priceChanged =
      dto.price !== undefined &&
      Number(dto.price) !== oldPrice;

    const currencyChanged =
      dto.currency !== undefined &&
      dto.currency !== oldCurrency;

    if (priceChanged || currencyChanged) {
      const history = this.priceHistoryRepo.create({
        property: savedProperty,
        price: Number(savedProperty.price),
        currency: savedProperty.currency,
      });

      await this.priceHistoryRepo.save(history);
    }

    return savedProperty;
  }


  async myProperties(userId: number) {
    const properties = await this.propertyRepo.find({
      where: {
        owner: {
          id: userId,
          accauntStatus: accauntSatus.ACTIVE,
        },
      },

      relations: {
        images: true,
        agency: {
          image: true,
        },
      },

      order: {
        createdAt: 'DESC',
        id: 'DESC',
      },
    });

    return properties;
  }

  async deleteProperty(userId: number, propId: number) {
    const property = await this.propertyRepo.findOne({
      where: { id: propId, owner: { id: userId } },
    });

    if (!property) {
      throw new NotFoundException(this.t('property.PROPERTY_NOT_FOUND'));
    }

    await this.propertyRepo.delete(property.id);

    return {
      message: this.t('property.PROPERTY_DELETED', {
        title: property.title,
      }),
    };
  }

  async findProperty(propId: number) {
    const property = await this.propertyRepo
      .createQueryBuilder('property')
      .leftJoinAndSelect('property.images', 'images')
      .leftJoin('property.owner', 'owner')
      .leftJoinAndSelect('owner.image', 'ownerImage')
      .leftJoinAndSelect('property.agency', 'agency')
      .leftJoinAndSelect('agency.image', 'agencyImage')
      .addSelect(['owner.id', 'owner.name', 'owner.phone', 'owner.gmailStatus'])
      .where('property.id = :propId', { propId })
      .andWhere('property.status = :status', {
        status: PropertyStatus.ACTIVE,
      })
      .andWhere('property.publishing = :publishing', {
        publishing: PropertyPublishing.ACTIVE,
      })
      .getOne();

    if (!property) {
      throw new NotFoundException(
        this.t('property.PROPERTY_NOT_FOUND_TRY_AGAIN'),
      );
    }

    // Atomic update avoids lost increments and does not write the fully joined
    // property graph back to PostgreSQL.
    await this.propertyRepo.increment({ id: property.id }, 'view', 1);
    property.view = Number(property.view ?? 0) + 1;

    const propertyView = this.propertyViews.create({
      property,
    });

    await this.propertyViews.save(propertyView);

    return property;
  }

  // apps/rentora/src/properties/properties.service.ts

  async allProperties() {
    return this.propertyRepo.find({
      where: {
        status: PropertyStatus.ACTIVE,
        publishing: PropertyPublishing.ACTIVE, // Фикс SEC-03: только опубликованные
      },
      select: {
        id: true,
        title: true,
        description: true,
        price: true,
        currency: true,
        city: true,
        address: true,
        category: true,
        listing: true,
        rooms: true,
        area: true,
        status: true,
        publishing: true,
        boops: true,
        createdAt: true,
        owner: {
          id: true,
          name: true,
          phone: true,
          gmailStatus: true, // Фикс SEC-02: исключаем email, age, пароли, системные флаги
        },
      },
      relations: {
        owner: true,
        images: true,
        agency: { image: true },
      },
      order: {
        boops: 'DESC',
        createdAt: 'DESC',
      },
    });
  }

  async featuredProperties() {
    return this.propertyRepo.find({
      where: {
        status: PropertyStatus.ACTIVE,
        publishing: PropertyPublishing.ACTIVE,
        boops: true,
      },
      select: {
        id: true,
        title: true,
        description: true,
        price: true,
        currency: true,
        city: true,
        address: true,
        category: true,
        listing: true,
        rooms: true,
        area: true,
        status: true,
        publishing: true,
        boops: true,
        createdAt: true,
        owner: {
          id: true,
          name: true,
          phone: true,
          gmailStatus: true,
        },
      },
      relations: {
        owner: true,
        images: true,
        agency: { image: true },
      },
      order: {
        createdAt: 'DESC',
        id: 'DESC',
      },
    });
  }

  async achiveProperty(propid: number, userId: number) {
    const property = await this.propertyRepo.findOne({
      where: { id: propid, owner: { id: userId } },
      relations: { owner: true },
    });

    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!property) {
      throw new BadRequestException(this.t('property.TRY_AGAIN_LATER'));
    }

    if (!user) {
      throw new BadRequestException(this.t('property.TRY_AGAIN_LATER'));
    }

    if (property.status === PropertyStatus.ARCHIVED) {
      throw new BadRequestException(
        this.t('property.PROPERTY_ALREADY_ARCHIVED'),
      );
    }

    if (property.owner.id !== userId) {
      throw new ForbiddenException(this.t('property.CANNOT_ARCHIVE_PROPERTY'));
    }

    property.status = PropertyStatus.ARCHIVED;
    await this.propertyRepo.save(property);

    return {
      message: this.t('property.PROPERTY_ARCHIVED'),
    };
  }

  async restoreProperty(propid: number, userId: number) {
    const property = await this.propertyRepo.findOne({
      where: {
        id: propid,
        owner: { id: userId },
      },
      relations: {
        owner: true,
      },
    });

    if (!property) {
      throw new BadRequestException(this.t('property.TRY_AGAIN_LATER'));
    }

    if (property.owner.id !== userId) {
      throw new ForbiddenException(this.t('property.CANNOT_RESTORE_PROPERTY'));
    }

    if (property.status !== PropertyStatus.ARCHIVED) {
      throw new BadRequestException(this.t('property.PROPERTY_NOT_ARCHIVED'));
    }

    property.status = PropertyStatus.ACTIVE;

    await this.propertyRepo.save(property);

    return {
      message: this.t('property.PROPERTY_RESTORED'),
    };
  }


  async compareProperties(
    userId: number,
    propId1: number,
    propId2: number,
  ) {  
    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new BadRequestException(
        this.t('property.TRY_AGAIN_LATER'),
      );
    }

    if (propId1 === propId2) {
      throw new BadRequestException(
        this.t('property.CANNOT_COMPARE_SAME_PROPERTY'),
      );
    }

    // Only published and active properties are comparable.
    const whereVisible = (id: number) => ({
      id,
      status: PropertyStatus.ACTIVE,
      publishing: PropertyPublishing.ACTIVE,
    });

    const [prop1, prop2] = await Promise.all([
      this.propertyRepo.findOne({
        where: whereVisible(propId1),
        relations: {
          images: true,
          owner: true,
          agency: { image: true },
        },
      }),

      this.propertyRepo.findOne({
        where: whereVisible(propId2),
        relations: {
          images: true,
          owner: true,
          agency: { image: true },
        },
      }),
    ]);

    if (!prop1 || !prop2) {
      throw new NotFoundException(
        this.t('property.PROPERTIES_NOT_FOUND'),
      );
    }

    // Never serialize the full User entity.
    const toPublicProperty = (property: Property) => {
      const { owner, ...propertyData } = property;

      return {
        ...propertyData,

        owner: owner
          ? {
            id: owner.id,
            name: owner.name,
            phone: owner.phone,
            gmailStatus: owner.gmailStatus,
          }
          : null,

        pricePerSquareMeter:
          property.area > 0
            ? Number(property.price) / property.area
            : null,
      };
    };

    return {
      firstProperty: toPublicProperty(prop1),
      secondProperty: toPublicProperty(prop2),
    };
  }


  async createPropertyReport(
    dto: CreateReportDto,
    userId: number,
    propId: number,
  ) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new BadRequestException(this.t('property.TRY_AGAIN_LATER'));
    }

    const prop = await this.propertyRepo.findOne({
      where: { id: propId },
    });

    const oldReport = await this.reportRepo.findOne({
      where: {
        user: { id: userId },
        property: { id: propId },
      },
    });

    if (oldReport) {
      throw new BadRequestException(this.t('property.ALREADY_REPORTED'));
    }

    if (!prop) {
      throw new BadRequestException(this.t('property.TRY_AGAIN_LATER'));
    }

    const report = this.reportRepo.create({
      user,
      property: prop,
      reason: dto.report,
      description: dto.description,
    });

    await this.reportRepo.save(report);

    return { message: this.t('property.REPORT_SENT') };
  }

  async viewMyreports(userid: number) {
    const user = await this.userRepo.findOne({
      where: { id: userid },
    });

    if (!user) {
      throw new BadRequestException(this.t('property.TRY_AGAIN_LATER'));
    }

    const report = await this.reportRepo.find({
      where: { user: { id: userid } },
      relations: {
        property: { agency: { image: true } },
      },
    });

    if (!report) {
      throw new BadRequestException(this.t('property.TRY_AGAIN_LATER'));
    }

    return report;
  }

  async viewPropertiesOnMap(dto: PropertyMapDto) {
    if (dto.south > dto.north) {
      throw new BadRequestException(
        this.t('property.INVALID_MAP_LATITUDE_BOUNDS'),
      );
    }

    if (dto.west > dto.east) {
      throw new BadRequestException(
        this.t('property.INVALID_MAP_LONGITUDE_BOUNDS'),
      );
    }

    const query = this.propertyRepo
      .createQueryBuilder('property')
      .leftJoinAndSelect('property.images', 'images')
      .leftJoinAndSelect('property.agency', 'agency')
      .leftJoinAndSelect('agency.image', 'agencyImage')
      .where('property.status = :status', {
        status: PropertyStatus.ACTIVE,
      })
      .andWhere('property.publishing = :publishing', {
        publishing: PropertyPublishing.ACTIVE,
      })
      .andWhere('property.latitude IS NOT NULL')
      .andWhere('property.longitude IS NOT NULL')
      .andWhere('property.latitude BETWEEN :south AND :north', {
        south: dto.south,
        north: dto.north,
      })
      .andWhere('property.longitude BETWEEN :west AND :east', {
        west: dto.west,
        east: dto.east,
      });

    return applyPropertyFilters(query, dto, {
      prioritizeBoops: true,
    }).getMany();
  }

  async viewMyPropertiesOnMap(userId: number, dto: PropertyMapDto) {
    if (dto.south > dto.north) {
      throw new BadRequestException(
        this.t('property.INVALID_MAP_LATITUDE_BOUNDS'),
      );
    }

    if (dto.west > dto.east) {
      throw new BadRequestException(
        this.t('property.INVALID_MAP_LONGITUDE_BOUNDS'),
      );
    }

    const query = this.propertyRepo
      .createQueryBuilder('property')
      .innerJoin('property.owner', 'owner')
      .leftJoinAndSelect('property.images', 'images')
      .leftJoinAndSelect('property.agency', 'agency')
      .leftJoinAndSelect('agency.image', 'agencyImage')
      .where('owner.id = :userId', { userId })
      .andWhere('property.latitude IS NOT NULL')
      .andWhere('property.longitude IS NOT NULL')
      .andWhere('property.latitude BETWEEN :south AND :north', {
        south: dto.south,
        north: dto.north,
      })
      .andWhere('property.longitude BETWEEN :west AND :east', {
        west: dto.west,
        east: dto.east,
      });

    return applyPropertyFilters(query, dto).getMany();
  }

  async viewPriceHistory(propId: number) {
    const property = await this.propertyRepo.findOne({
      where: {
        id: propId,
        status: PropertyStatus.ACTIVE,
        publishing: PropertyPublishing.ACTIVE,
      },
    });

    if (!property) {
      throw new NotFoundException(
        'Property not found',
      );
    }

    return this.priceHistoryRepo.find({
      where: {
        property: { id: property.id },
      },
      order: {
        createdAt: 'ASC',
      },
    });
  }


  private async checkActivePropertyLimit(userId: number): Promise<void> {
    const config = await this.subscriptionService.getUserConfig(userId);

    const activePropertiesCount = await this.propertyRepo.count({
      where: {
        owner: { id: userId },
        status: PropertyStatus.ACTIVE,
      },
    });

    if (activePropertiesCount >= config.maxProperties) {
      throw new ForbiddenException(
        `Your ${config.plan} plan allows maximum ${config.maxProperties} active properties`,
      );
    }
  }
  async activateBoops(userId: number, propertyId: number) {
    return this.dataSource.transaction(async (manager) => {
      const propertyRepo = manager.getRepository(Property);
      const userRepo = manager.getRepository(User);

      // 1. Find the property and lock it
      const property = await propertyRepo.findOne({
        where: {
          id: propertyId,
          owner: { id: userId },
        },
        lock: { mode: 'pessimistic_write' },
      });

      if (!property) {
        throw new NotFoundException(
          'Property not found or does not belong to you',
        );
      }

      // 2. Check whether Boops are still active
      if (
        property.boops &&
        property.boopsExpiredAt &&
        property.boopsExpiredAt > new Date()
      ) {
        throw new BadRequestException(
          'Boops are already activated for this property',
        );
      }

      // 3. Lock and find the user
      const user = await userRepo.findOne({
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user) {
        throw new NotFoundException('User not found');
      }

      // 4. Check the Boops balance
      if (user.boopsCount <= 0) {
        throw new BadRequestException(
          'You have no boops. Upgrade your plan or buy more boops.',
        );
      }

      // 5. Activate Boops for 3 days
      const startedAt = new Date();
      const expiresAt = new Date(startedAt);
      expiresAt.setDate(expiresAt.getDate() + 3);

      user.boopsCount -= 1;

      property.boops = true;
      property.boopsExpiredAt = expiresAt;

      // 6. Save both changes in the transaction
      await userRepo.save(user);
      await propertyRepo.save(property);

      return {
        message: 'Boops activated successfully',
        boopsRemaining: user.boopsCount,
        propertyId: property.id,
        expiresAt,
      };
    });
  }
}

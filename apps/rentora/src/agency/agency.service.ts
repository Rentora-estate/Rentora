import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';

import { CreateAgencyDto } from './dto/create-agency.dto';
import { UploadService } from '../upload/upload.service';
import {
  Agency,
  Property,
  PropertyPublishing,
  PropertyStatus,
  User,
} from '@app/common-rentora';
import { AgencyImage, PhotoValidator } from '@app/common-rentora';
import { ChangeAgencyDto } from './dto/change-agency.dto';

@Injectable()
export class AgencyService {
  private readonly logger = new Logger(AgencyService.name);

  constructor(
    @InjectRepository(Agency)
    private readonly agencyRepo: Repository<Agency>,

    @InjectRepository(AgencyImage)
    private readonly agencyImageRepo: Repository<AgencyImage>,

    @InjectRepository(Property)
    private readonly propertyRepo: Repository<Property>,

    private readonly uploadservice: UploadService,
  ) {}

  async createAgency(
    dto: CreateAgencyDto,
    userId: number,
    file?: Express.Multer.File,
  ) {
    const existingAgency = await this.agencyRepo.findOne({
      where: { owner: { id: userId } },
    });

    if (existingAgency) {
      throw new ConflictException({
        message: 'You already have an agency',
        code: 'AGENCY_ALREADY_EXISTS',
      });
    }

    // Validate and upload before persisting: a failed logo upload must not
    // leave an agency that the client believes was never created.
    let upload: { secure_url: string; public_id: string } | undefined;
    if (file) {
      PhotoValidator.validator(file);
      try {
        upload = await this.uploadservice.uploadImage(file);
      } catch {
        this.logger.warn('Agency logo upload failed');
        throw new ServiceUnavailableException({
          message: 'Logo upload is temporarily unavailable. Please try again.',
          code: 'AGENCY_LOGO_UPLOAD_FAILED',
        });
      }
    }

    try {
      await this.agencyRepo.manager.transaction(async (manager) => {
        // Serialize creation for this owner, including simultaneous requests.
        const owner = await manager
          .getRepository(User)
          .createQueryBuilder('user')
          .setLock('pessimistic_write')
          .where('user.id = :userId', { userId })
          .getOne();

        if (!owner) throw new NotFoundException('User not found');

        const agencies = manager.getRepository(Agency);
        if (await agencies.findOne({ where: { owner: { id: userId } } })) {
          throw new ConflictException({
            message: 'You already have an agency',
            code: 'AGENCY_ALREADY_EXISTS',
          });
        }

        const savedAgency = await agencies.save(
          agencies.create({
            ...this.getAllowedAgencyFields(dto),
            owner: { id: userId },
          }),
        );
        if (upload && file) {
          const images = manager.getRepository(AgencyImage);
          await images.save(
            images.create({
              url: upload.secure_url,
              publicId: upload.public_id,
              size: file.size,
              agency: savedAgency,
            }),
          );
        }
      });
    } catch (error: unknown) {
      if (upload) {
        try {
          await this.uploadservice.deleteImage(upload.public_id);
        } catch {
          this.logger.warn('Failed to clean up unlinked agency logo');
        }
      }
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505'
      ) {
        throw new ConflictException({
          message: 'An agency with this name or phone already exists',
          code: 'AGENCY_DETAILS_CONFLICT',
        });
      }
      throw error;
    }

    return { message: 'Agency successfully created' };
  }

  async changeAgency(
    dto: ChangeAgencyDto,
    userId: number,
    file?: Express.Multer.File,
  ) {
    const existingAgency = await this.agencyRepo.findOne({
      where: {
        owner: {
          id: userId,
        },
      },
      relations: {
        image: true,
      },
    });

    if (!existingAgency) {
      throw new NotFoundException('Agency not found');
    }

    Object.assign(existingAgency, this.getAllowedAgencyFields(dto));

    existingAgency.verified = false;
    existingAgency.verificationRejectionReason = null;

    if (file) {
      PhotoValidator.validator(file);

      const uploaded = await this.uploadservice.uploadImage(file);

      if (existingAgency.image) {
        const oldPublicId = existingAgency.image.publicId;

        existingAgency.image.url = uploaded.secure_url;
        existingAgency.image.publicId = uploaded.public_id;
        existingAgency.image.size = file.size;

        await this.agencyImageRepo.save(existingAgency.image);

        if (oldPublicId && oldPublicId !== uploaded.public_id) {
          try {
            await this.uploadservice.deleteImage(oldPublicId);
          } catch {
            // The new logo is already stored. A failed remote cleanup must not
            // roll back a valid agency update.
          }
        }
      } else {
        const image = this.agencyImageRepo.create({
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
          size: file.size,
          agency: existingAgency,
        });

        await this.agencyImageRepo.save(image);
      }
    }

    await this.agencyRepo.save(existingAgency);

    return {
      message: 'Agency successfully updated',
    };
  }

  async getAllAgencies() {
    return this.agencyRepo.find({
      where: {
        verified: true,
      },
      relations: {
        image: true,
      },
    });
  }

  async getOneAgency(agencyId: number) {
    const agency = await this.agencyRepo.findOne({
      where: { id: agencyId, verified: true },
      relations: { image: true },
    });

    if (!agency) {
      throw new NotFoundException('Agency Not Found');
    }

    return agency;
  }

  // apps/rentora/src/agency/agency.service.ts

  async deleteAgency(agencyId: number, userId: number) {
    const existingAgency = await this.agencyRepo.findOne({
      where: { id: agencyId, owner: { id: userId } },
      relations: { image: true },
    });

    if (!existingAgency) {
      throw new NotFoundException('Agency Not Found');
    }

    if (existingAgency.image) {
      if (existingAgency.image.publicId) {
        await this.uploadservice.deleteImage(existingAgency.image.publicId);
      }
      await this.agencyImageRepo.remove(existingAgency.image);
    }

    await this.agencyRepo.remove(existingAgency);
    return { message: 'Agency successfully deleted' };
  }

  async getMyAgency(userId: number) {
    const agency = await this.agencyRepo.findOne({
      where: { owner: { id: userId } },
      relations: { image: true },
    });

    // if (!agency) {
    //   throw new NotFoundException('You dont have agency');
    // }

    return agency;
  }

  private getAllowedAgencyFields(dto: CreateAgencyDto | ChangeAgencyDto) {
    return {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description }
        : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.email !== undefined ? { email: dto.email } : {}),
      ...(dto.address !== undefined ? { address: dto.address } : {}),
      ...(dto.website !== undefined ? { website: dto.website } : {}),
    };
  }

  async getAgencyProperties(agencyId: number, page: number, limit: number) {
    const [items, total] = await this.propertyRepo.findAndCount({
      where: {
        agency: { id: agencyId },
        status: PropertyStatus.ACTIVE,
        publishing: PropertyPublishing.ACTIVE,
      },
      relations: { images: true },
      take: limit,
      skip: (page - 1) * limit,
      order: { boops: 'DESC', createdAt: 'DESC' },
    });

    return { items, total, page, limit };
  }
}

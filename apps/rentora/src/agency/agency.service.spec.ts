/// <reference types="jest" />
import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

jest.mock('@app/common-rentora', () => ({
  ...jest.requireActual('@app/common-rentora/database/entity/agency'),
  ...jest.requireActual('@app/common-rentora/database/entity/agency-image'),
  ...jest.requireActual('@app/common-rentora/database/entity/user'),
  ...jest.requireActual('@app/common-rentora/database/entity/property'),
  ...jest.requireActual('@app/common-rentora/helpers/photo-validator'),
}));

import { AgencyService } from './agency.service';

describe('AgencyService creation', () => {
  const dto = {
    name: 'Test agency',
    description: 'Description',
    phone: '+37499123456',
    email: 'test@example.invalid',
    address: 'Yerevan',
  };
  const file = {
    buffer: Buffer.from('test'),
    size: 4,
    mimetype: 'image/png',
  } as Express.Multer.File;
  const agencies = { findOne: jest.fn(), create: jest.fn(), save: jest.fn() };
  const images = { create: jest.fn(), save: jest.fn() };
  const ownerQuery = {
    setLock: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getOne: jest.fn(),
  };
  const manager = {
    getRepository: jest.fn((entity: { name: string }) =>
      entity.name === 'User'
        ? { createQueryBuilder: () => ownerQuery }
        : entity.name === 'AgencyImage'
          ? images
          : agencies,
    ),
    transaction: jest.fn(async (work: (m: typeof manager) => Promise<void>) =>
      work(manager),
    ),
  };
  const upload = { uploadImage: jest.fn(), deleteImage: jest.fn() };
  const service = new AgencyService(
    { ...agencies, manager } as never,
    images as never,
    {} as never,
    upload as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    ownerQuery.setLock.mockReturnThis();
    ownerQuery.where.mockReturnThis();
    ownerQuery.getOne.mockResolvedValue({ id: 1 });
    manager.getRepository.mockImplementation((entity) =>
      entity.name === 'User'
        ? { createQueryBuilder: () => ownerQuery }
        : entity.name === 'AgencyImage'
          ? images
          : agencies,
    );
    manager.transaction.mockImplementation(async (work) => work(manager));
    agencies.findOne.mockResolvedValue(null);
    agencies.create.mockReturnValue({ id: 2 });
    agencies.save.mockResolvedValue({ id: 2 });
    upload.uploadImage.mockResolvedValue({
      secure_url: 'https://example.invalid/logo',
      public_id: 'test',
    });
    upload.deleteImage.mockResolvedValue(undefined);
  });

  it('does not persist an agency if the logo upload fails', async () => {
    upload.uploadImage.mockRejectedValue(new Error('unavailable'));
    await expect(service.createAgency(dto, 1, file)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(manager.transaction).not.toHaveBeenCalled();
    expect(agencies.save).not.toHaveBeenCalled();
  });

  it('cleans up the uploaded logo when a unique constraint fails', async () => {
    agencies.save.mockRejectedValue(
      new QueryFailedError(
        'insert',
        [],
        Object.assign(new Error(), { code: '23505' }),
      ),
    );
    await expect(service.createAgency(dto, 1, file)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(upload.deleteImage).toHaveBeenCalledWith('test');
    expect(images.save).not.toHaveBeenCalled();
  });

  it('saves the agency and logo in the same transaction', async () => {
    await expect(service.createAgency(dto, 1, file)).resolves.toEqual({
      message: 'Agency successfully created',
    });
    expect(manager.transaction).toHaveBeenCalledTimes(1);
    expect(agencies.save).toHaveBeenCalledTimes(1);
    expect(images.save).toHaveBeenCalledTimes(1);
    expect(upload.deleteImage).not.toHaveBeenCalled();
  });
});

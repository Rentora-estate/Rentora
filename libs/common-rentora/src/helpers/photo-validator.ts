import { BadRequestException } from '@nestjs/common';

export class PhotoValidator {
  static validator(file: Express.Multer.File) {
    const MAX_SIZE = 20 * 1024 * 1024;
    const ALLOWED_TYPES = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
    ];

    if (file.size > MAX_SIZE) {
      throw new BadRequestException(
        `file - ${file.originalname},maximum file size 20MB`,
      );
    }

    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(
        `file - ${file.originalname}, please use JPEG, PNG or WEBP format`,
      );
    }

    return file;
  }
}

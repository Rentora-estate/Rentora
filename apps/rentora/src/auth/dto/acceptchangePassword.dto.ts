
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class ChangedPassword {
  @IsEmail()
  gmail: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  newPassword: string;

  @IsString()
  @Matches(/^\d{7}$/, {
    message: 'Invalid verification code',
  })
  code: string;
}

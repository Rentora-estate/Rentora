
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsStrongPassword,
  Matches,
} from 'class-validator';

export class NewPassowrdDto {
  @IsEmail()
  @IsNotEmpty()
  gmail: string;

  @IsString()
  @Matches(/^\d{7}$/, {
    message: 'Code must contain exactly 7 digits',
  })
  code: string;

  @IsString()
  @IsStrongPassword()
  @IsNotEmpty()
  newPassword: string;
}

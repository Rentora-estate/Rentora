
import {
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class CompleteGoogleRegistrationDto {
  @IsString()
  @MinLength(1)
  registrationToken: string;

  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/)
  phone: string;

  @IsInt()
  @Min(18)
  @Max(120)
  age: number;
}

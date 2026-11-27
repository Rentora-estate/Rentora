import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional } from 'class-validator';

import {
  ArmeniaCity,
  PropertyCategory,
  PropertyCurrency,
} from '@app/common-rentora/enums';

export enum MarketOperation {
  SALE = 'sale',
  RENT = 'rent',
}

export class MarketPulseDto {
  @IsEnum(MarketOperation)
  operation: MarketOperation = MarketOperation.SALE;

  @IsEnum(PropertyCurrency)
  currency: PropertyCurrency = PropertyCurrency.DOLLAR;

  @IsOptional()
  @IsEnum(ArmeniaCity)
  city?: ArmeniaCity;

  @IsOptional()
  @IsEnum(PropertyCategory)
  category?: PropertyCategory;

  @Transform(({ value }) => Number(value))
  @IsIn([30, 90, 180])
  period: 30 | 90 | 180 = 90;
}

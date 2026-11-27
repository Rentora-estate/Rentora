import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  Property,
} from '@app/common-rentora/database/entity';
import { PropertyPriceHistory } from '@app/common-rentora/database/entity/price-history';

import { MarketController } from './market.controller';
import { MarketService } from './market.service';

@Module({
  imports: [TypeOrmModule.forFeature([Property, PropertyPriceHistory])],
  controllers: [MarketController],
  providers: [MarketService],
})
export class MarketModule {}

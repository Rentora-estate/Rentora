import { Controller, Get, Query } from '@nestjs/common';

import { MarketPulseDto } from './dto/market-pulse.dto';
import { MarketService } from './market.service';

@Controller('market')
export class MarketController {
  constructor(private readonly marketService: MarketService) {}

  @Get('pulse')
  getPulse(@Query() dto: MarketPulseDto) {
    return this.marketService.getPulse(dto);
  }
}

import { Agency, AgencyImage } from '@app/common-rentora';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminsAgencyService } from './admins-agency.service';
import { AdminsAgencyController } from './admins-agency.controller';
import { Admin } from 'openai/resources';

@Module({
  imports: [TypeOrmModule.forFeature([Agency, AgencyImage, Admin])],
  providers: [AdminsAgencyService],
  controllers: [AdminsAgencyController],
})
export class AdminsAgencyModule {}

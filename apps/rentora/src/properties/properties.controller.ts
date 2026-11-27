import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { PropertiesService } from './properties.service';
import { CreatePropertyDto } from './dto/create-property.dto';
import { AuthGuard } from '@app/common-rentora/guard';
import { AuthUser } from '@app/common-rentora/decorators';
import { changePropertyDto } from './dto/change-property.dto';
import { FilesInterceptor } from '@nestjs/platform-express';
import { CreateReportDto } from './dto/create-report.dto';
import { PropertyMapDto } from './dto/property-map.dto';
import { CatalogPaginationDto } from './dto/catalog-pagination.dto';

@Controller('properties')
export class PropertiesController {
  constructor(private readonly propertyservice: PropertiesService) { }

  @Post('create')
  @UseGuards(AuthGuard)

  @UseInterceptors(
    FilesInterceptor('photos', 10, {
      limits: {
        files: 10,
        fileSize: 8 * 1024 * 1024,
        fields: 100,
        fieldSize: 64 * 1024,
        parts: 110,
      },
    }),
  )
  createProperty(
    @Body() body: CreatePropertyDto,
    @AuthUser('id') userid: number,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    return this.propertyservice.createProperty(userid, body, files);
  }

  @Patch(':id')
  @UseGuards(AuthGuard)
  updateProperty(
    @Param('id', ParseIntPipe) propId: number,
    @Body() body: changePropertyDto,
    @AuthUser('id') userId: number,
  ) {
    return this.propertyservice.changeProperty(userId, propId, body);
  }

  @Get('my')
  @UseGuards(AuthGuard)
  viewMyproperty(@AuthUser('id') userId: number) {
    return this.propertyservice.myProperties(userId);
  }

  @Get(':id/price-history')
  viewPriceHistory(@Param('id', ParseIntPipe) propId: number) {
    return this.propertyservice.viewPriceHistory(propId);
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  deleteProperty(@Param('id', ParseIntPipe) propId: number, @AuthUser('id') userId: number) {
    return this.propertyservice.deleteProperty(userId, propId);
  }

  @Post('find/:id')
  findeProperty(@Param('id', ParseIntPipe) propId: number) {
    return this.propertyservice.findProperty(propId);
  }

  @Get('map')
  viewPropertiesOnMap(@Query() dto: PropertyMapDto) {
    return this.propertyservice.viewPropertiesOnMap(dto);
  }

  @Get('featured')
  featuredProperties() {
    return this.propertyservice.featuredProperties();
  }

  @Get()
  allProperties() {
    return this.propertyservice.allProperties();
  }

  @Post('archive/:id')
  @UseGuards(AuthGuard)
  archiveProperty(@AuthUser('id') userId: number, @Param('id', ParseIntPipe) propId: number) {
    return this.propertyservice.achiveProperty(propId, userId);
  }

  @Post('restore/:id')
  @UseGuards(AuthGuard)
  restoreProperty(@AuthUser('id') userId: number, @Param('id', ParseIntPipe) propId: number) {
    return this.propertyservice.restoreProperty(propId, userId);
  }

  @Post('comapre/:id1/:id2')
  @UseGuards(AuthGuard)
  propertyCompare(
    @AuthUser('id') userId: number,
    @Param('id1', ParseIntPipe) propId1: number,
    @Param('id2', ParseIntPipe) propId2: number,
  ) {
    return this.propertyservice.compareProperties(userId, propId1, propId2);
  }

  @Post('report/:id')
  @UseGuards(AuthGuard)
  reportProperty(
    @Body() body: CreateReportDto,
    @AuthUser('id') userId: number,
    @Param('id', ParseIntPipe) propId: number,
  ) {
    return this.propertyservice.createPropertyReport(body, userId, propId);
  }

  @Get('my-reports')
  @UseGuards(AuthGuard)
  viewMyReports(@AuthUser('id') userId: number) {
    return this.propertyservice.viewMyreports(userId);
  }

  @Get('my/map')
  @UseGuards(AuthGuard)
  async viewMyPropertiesOnMap(
    @AuthUser('id') userId: number,
    @Query() dto: PropertyMapDto,
  ) {
    return this.propertyservice.viewMyPropertiesOnMap(userId, dto);
  }

  @Post('boops/:id')
  @UseGuards(AuthGuard)
  activateBoops(@AuthUser('id') userId: number, @Param('id', ParseIntPipe) propId: number) {
    return this.propertyservice.activateBoops(userId, propId);
  }


  @Get('catalog')
  getPaginatedCatalog(
    @Query() pagination: CatalogPaginationDto,
  ) {
    return this.propertyservice.paginatedProperties(
      pagination,
    );
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Stage } from '@prisma/client';
import { JwtGuard } from '../auth/jwt.guard';
import { ApplicationsService } from './applications.service';
import {
  CreateApplicationDto,
  UpdateApplicationDto,
  UpdateStageDto,
} from './dto/application.dto';

@Controller('applications')
@UseGuards(JwtGuard)
export class ApplicationsController {
  constructor(private readonly appService: ApplicationsService) {}

  @Get()
  list(
    @Req() req: any,
    @Query('q') q?: string,
    @Query('stage') stage?: Stage,
  ) {
    return this.appService.list(req.user.sub, q, stage);
  }

  @Get(':id')
  findOne(@Req() req: any, @Param('id') id: string) {
    return this.appService.findOne(req.user.sub, id);
  }

  @Post()
  create(@Req() req: any, @Body() dto: CreateApplicationDto) {
    return this.appService.create(req.user.sub, dto);
  }

  @Patch(':id')
  update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateApplicationDto,
  ) {
    return this.appService.update(req.user.sub, id, dto);
  }

  @Patch(':id/stage')
  updateStage(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateStageDto,
  ) {
    return this.appService.updateStage(req.user.sub, id, dto);
  }

  @Post(':id/extract-skills')
  extractSkills(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { resumeText?: string },
  ) {
    return this.appService.extractSkills(req.user.sub, id, body?.resumeText);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.appService.remove(req.user.sub, id);
  }
}

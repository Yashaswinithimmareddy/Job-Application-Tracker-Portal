import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtGuard } from '../auth/jwt.guard';
import { ImportService } from './import.service';

@Controller('import')
@UseGuards(JwtGuard)
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post('csv')
  @UseInterceptors(FileInterceptor('file'))
  importCsv(@Req() req: any, @UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('CSV file is required');
    return this.importService.importCsv(req.user.sub, file.buffer);
  }

  @Post('quick-add')
  quickAdd(
    @Req() req: any,
    @Body()
    dto: {
      url: string;
      jdText?: string;
      roleTitle?: string;
      companyName?: string;
    },
  ) {
    return this.importService.quickAdd(req.user.sub, dto);
  }
}

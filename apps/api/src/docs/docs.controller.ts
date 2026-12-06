import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtGuard } from '../auth/jwt.guard';
import { DocsService } from './docs.service';

@Controller('docs')
@UseGuards(JwtGuard)
export class DocsController {
  constructor(private readonly docsService: DocsService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @Req() req: any,
    @Body('applicationId') applicationId: string,
    @Body('kind') kind: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.docsService.upload(req.user.sub, applicationId, kind, file);
  }

  @Get(':id/download')
  download(@Req() req: any, @Param('id') id: string) {
    return this.docsService.getDownloadUrl(req.user.sub, id);
  }
}

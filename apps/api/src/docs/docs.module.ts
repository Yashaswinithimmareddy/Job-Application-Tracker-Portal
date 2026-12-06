import { Module } from '@nestjs/common';
import { DocsController } from './docs.controller';
import { DocsService } from './docs.service';
import { StorageService } from './storage.service';

@Module({
  controllers: [DocsController],
  providers: [DocsService, StorageService],
})
export class DocsModule {}

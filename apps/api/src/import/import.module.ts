import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications/applications.module';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';

@Module({
  imports: [ApplicationsModule],
  controllers: [ImportController],
  providers: [ImportService],
})
export class ImportModule {}

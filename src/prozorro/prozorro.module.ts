import { Module } from '@nestjs/common';
import { ProzorroApiService } from './prozorro-api.service';
import { ProzorroController } from './prozorro.controller';
import { TenderProcessorService } from './tender-processor.service';
import { ExporterService } from './exporter.service';

@Module({
  providers: [ProzorroApiService, TenderProcessorService, ExporterService],
  controllers: [ProzorroController]
})
export class ProzorroModule {}

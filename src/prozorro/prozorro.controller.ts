import { Controller, Get, Logger, Query } from '@nestjs/common';
import { ProzorroApiService } from './prozorro-api.service';
import { TenderProcessorService } from './tender-processor.service';
import { ExporterService } from './exporter.service';

@Controller('prozorro')
export class ProzorroController {
    private readonly logger = new Logger(ProzorroController.name);
    constructor(
        private readonly api: ProzorroApiService,
        private readonly processor: TenderProcessorService,
        private readonly exporter: ExporterService,
    ) { }


    @Get('parse')
    async parse(@Query('pages') pages?: string) {
        const result = this.processor.createEmptyResult();

        for await (const tender of this.api.getTenders({
            maxPages: pages ? parseInt(pages) : undefined,
        })) {
            this.processor.processTender(tender, result);
        }

        const files = await this.processor.saveResults(result);

        return {
            status: 'ok',
            files
        };

    }


}

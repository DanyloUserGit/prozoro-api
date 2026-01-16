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
        const maxPages = pages ? parseInt(pages) : undefined;

        let pageNumber = 0;

        // Генератор сторінок
        for await (const page of this.api.getTendersByPages({ maxPages })) {
            pageNumber++;

            for (const tender of page) {
                this.processor.processTender(tender, result);
            }

            // Збереження у реальному часі після кожної сторінки
            await this.processor.saveResults(result);

            this.logger.log(`💾 Сторінка ${pageNumber} оброблена та збережена`);
        }

        return {
            status: 'ok',
            message: `Збереження відбувалося після кожної сторінки, оброблено ${pageNumber} сторінок`,
        };
    }


}

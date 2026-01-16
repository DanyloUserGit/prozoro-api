import { Injectable, Logger } from '@nestjs/common';
import { KEYWORDS } from './keywords.config';
import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';

@Injectable()
export class TenderProcessorService {
    private readonly logger = new Logger(TenderProcessorService.name);

    createEmptyResult(): Record<string, any[]> {
        const result: Record<string, any[]> = {};
        KEYWORDS.forEach(k => (result[k] = []));
        return result;
    }

    processTender(tender: any, result: Record<string, any[]>) {
        KEYWORDS.forEach(keyword => {
            if (this.tenderContainsKeyword(tender, keyword)) {
                result[keyword].push(this.mapTender(tender));

                this.logger.log(
                    `🎯 MATCH: ${keyword} → ${tender.title}`
                );
            }
        });
    }

    /**
     * 🔽 НОВИЙ МЕТОД ЗБЕРЕЖЕННЯ
     */
    async saveResults(result: Record<string, any[]>) {
        const dir = path.join(process.cwd(), 'results');

        // створити папку якщо нема
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        const files: string[] = [];

        for (const [keyword, items] of Object.entries(result)) {
            const filePath = path.join(dir, `${keyword}.xlsx`);

            const worksheet = XLSX.utils.json_to_sheet(items);
            const workbook = XLSX.utils.book_new();

            XLSX.utils.book_append_sheet(workbook, worksheet, 'data');

            // якщо файл є — буде перезаписаний
            XLSX.writeFile(workbook, filePath);

            this.logger.log(`💾 Збережено файл: ${filePath}`);
            files.push(filePath);
        }

        return files;
    }

    private tenderContainsKeyword(tender: any, keyword: string): boolean {
        const text = `
          ${tender.title || ''}
          ${tender.description || ''}
          ${tender.items?.map(i => i.description).join(' ') || ''}
          ${tender.lots?.map(l => l.title).join(' ') || ''}
        `.toLowerCase();

        return text.includes(keyword.toLowerCase());
    }

    private mapTender(tender: any) {
        return {
            title: tender.title,
            status: tender.status,
            description: tender.description,
            lots: tender.items?.map(i => i.description).join('; '),
            amount: tender.value?.amount,
            buyer: tender.procuringEntity?.name,
            edrpou: tender.procuringEntity?.identifier?.id,
            contact: tender.procuringEntity?.contactPoint?.name,
            address: tender.procuringEntity?.address?.streetAddress,
            email: tender.procuringEntity?.contactPoint?.email,
            phone: tender.procuringEntity?.contactPoint?.telephone,
            website: tender.procuringEntity?.contactPoint?.url,
            link: `https://prozorro.gov.ua/tender/${tender.tenderID}`,
        };
    }
}

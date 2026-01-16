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
            "Название закупки": tender.title,
            "Статус": tender.status,
            "Описание": tender.description,
            "Лоты (товары)": tender.items?.map(i => i.description).join('; '),
            "Сумма": tender.value?.amount,
            "Заказчик": tender.procuringEntity?.name,
            "ЕГРПОУ": tender.procuringEntity?.identifier?.id,
            "Контактное лицо": tender.procuringEntity?.contactPoint?.name,
            "Адрес": tender.procuringEntity?.address?.streetAddress,
            "Email": tender.procuringEntity?.contactPoint?.email,
            "Телефон": tender.procuringEntity?.contactPoint?.telephone,
            "Веб-сайт": tender.procuringEntity?.contactPoint?.url,
            "Ссылка на тендер": `https://prozorro.gov.ua/tender/${tender.tenderID}`,
        };
    }
}

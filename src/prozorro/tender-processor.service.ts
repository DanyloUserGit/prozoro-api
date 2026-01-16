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
    private excelSafe(value: any, limit = 32000) {
        if (typeof value !== 'string') return value;
        if (value.length <= limit) return value;
        return value.slice(0, limit) + '…';
    }

    /**
     * 🔽 НОВИЙ МЕТОД ЗБЕРЕЖЕННЯ
     */
    async saveResults(result: Record<string, any[]>) {
        const resultsDir = path.join(process.cwd(), 'results');
        const backupsDir = path.join(process.cwd(), 'backups');

        // створюємо папки, якщо їх нема
        [resultsDir, backupsDir].forEach(dir => {
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        });

        const files: string[] = [];
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-'); // для filename

        for (const [keyword, items] of Object.entries(result)) {
            const filePath = path.join(resultsDir, `${keyword}.xlsx`);
            const tempPath = filePath + '.tmp.xlsx';
            const backupPath = path.join(backupsDir, `${keyword}-${timestamp}.xlsx`);

            // 🧷 1. Створюємо бекап попереднього файлу (якщо існує)
            if (fs.existsSync(filePath)) {
                fs.copyFileSync(filePath, backupPath);
            }

            // 📊 2. Генеруємо Excel
            const worksheet = XLSX.utils.json_to_sheet(items);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'data');

            // 🧨 3. Запис у tmp
            XLSX.writeFile(workbook, tempPath);

            // 🔁 4. Атомарна заміна
            fs.renameSync(tempPath, filePath);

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
            "Название закупки": this.excelSafe(tender.title),
            "Статус": tender.status,
            "Описание": this.excelSafe(tender.description),
            "Лоты (товары)": this.excelSafe(
                tender.items?.map(i => i.description).join('; ')
            ),
            "Сумма": tender.value?.amount,
            "Заказчик": this.excelSafe(tender.procuringEntity?.name),
            "ЕГРПОУ": tender.procuringEntity?.identifier?.id,
            "Контактное лицо": this.excelSafe(
                tender.procuringEntity?.contactPoint?.name
            ),
            "Адрес": this.excelSafe(
                tender.procuringEntity?.address?.streetAddress
            ),
            "Email": tender.procuringEntity?.contactPoint?.email,
            "Телефон": tender.procuringEntity?.contactPoint?.telephone,
            "Веб-сайт": tender.procuringEntity?.contactPoint?.url,
            "Ссылка на тендер": `https://prozorro.gov.ua/tender/${tender.tenderID}`,
        };
    }

}

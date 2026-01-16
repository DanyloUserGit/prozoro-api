import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';


const API_URL = 'https://public.api.openprocurement.org/api/2.5/tenders';

@Injectable()
export class ProzorroApiService {
    private readonly logger = new Logger(ProzorroApiService.name);
    private axiosInstance = axios.create({
        httpsAgent: new https.Agent({ keepAlive: true }),
        timeout: 15000, // 15 секунд timeout
    });

    private async safeGetTender(id: string, retry = 2) {
        try {
            const res = await this.axiosInstance.get(`${API_URL}/${id}`);
            return res.data.data;
        } catch (e) {
            if (retry > 0) {
                this.logger.warn(`🔁 Retry tender ${id}, залишилось ${retry} спроби`);
                await new Promise(r => setTimeout(r, 500));
                return this.safeGetTender(id, retry - 1);
            }
            this.logger.error(`❌ Не вдалося завантажити тендер ${id}`);
            return null;
        }
    }

    private chunkArray<T>(arr: T[], size: number): T[][] {
        const result: T[][] = [];
        for (let i = 0; i < arr.length; i += size) {
            result.push(arr.slice(i, i + size));
        }
        return result;
    }

    private saveOffset(offset: string) {
        const file = path.join(process.cwd(), 'resume-offset.json');
        fs.writeFileSync(file, JSON.stringify({ offset }, null, 2));
    }

    private loadOffset(): string | undefined {
        const file = path.join(process.cwd(), 'resume-offset.json');
        if (!fs.existsSync(file)) return undefined;
        const data = fs.readFileSync(file, 'utf-8');
        try {
            return JSON.parse(data).offset;
        } catch {
            return undefined;
        }
    }


    async *getTenders(options?: { dateFrom?: string; maxPages?: number }) {
        let offset: string = options?.dateFrom ?? '2025-01-01T00:00:00.000000+02:00';
        let pageCount = 0;
        const limitPerPage = 100;
        const CONCURRENCY = 20; // паралельних запитів
        const minDate = new Date(offset);

        const seenTenders = new Set<string>(); // щоб уникнути дублікатів

        while (true) {
            if (options?.maxPages && pageCount >= options.maxPages) {
                this.logger.log('⛔ Досягнуто ліміт сторінок');
                break;
            }

            this.logger.log(`🚀 Завантаження сторінки ${pageCount + 1} | OFFSET: ${offset}`);

            let data;
            try {
                const res = await this.axiosInstance.get(API_URL, {
                    params: { offset, limit: limitPerPage },
                });
                data = res.data;
            } catch (err) {
                this.logger.error(`❌ Помилка при завантаженні сторінки ${pageCount + 1}: ${err}`);
                await new Promise(r => setTimeout(r, 1000));
                continue; // повторюємо сторінку
            }

            if (!data.data || data.data.length === 0) {
                this.logger.log(`⚠️ Сторінка ${pageCount + 1} порожня, зупинка`);
                break;
            }

            this.logger.log(`✅ Сторінка ${pageCount + 1} отримана, тендерів: ${data.data.length}`);

            // Паралельне завантаження деталей тендерів на одній сторінці
            const chunks = this.chunkArray(data.data, CONCURRENCY);

            for (const chunk of chunks) {
                const tenders = await Promise.all(chunk.map(i => this.safeGetTender((i as any).id)));

                for (const tender of tenders) {
                    if (!tender) continue;

                    if (seenTenders.has(tender.tenderID)) continue; // пропускаємо дублікати
                    seenTenders.add(tender.tenderID);

                    const created = new Date(tender.dateModified);
                    if (created < minDate) {
                        this.logger.log(
                            `⛔ Старий тендер ${tender.tenderID} | dateModified=${tender.dateModified}. Зупинка генератора.`
                        );
                        return;
                    }

                    // yield для обробки далі
                    yield tender;
                }
            }

            pageCount++;
            if (!data.next_page?.offset) {
                this.logger.log('🏁 Кінець пагінації');
                break;
            }

            offset = data.next_page.offset;

            // Легкий throttle між сторінками, щоб не навантажувати API
            await new Promise(r => setTimeout(r, 50));
        }
    }

    async *getTendersByPages(options?: { dateFrom?: string; maxPages?: number }) {
        let offset: string = options?.dateFrom ?? this.loadOffset() ?? '2025-01-01T00:00:00.000000+02:00';
        let pageCount = 0;
        const limitPerPage = 100;
        const CONCURRENCY = 20;
        const minDate = new Date(offset);
        const seenTenders = new Set<string>();

        while (true) {
            if (options?.maxPages && pageCount >= options.maxPages) break;

            this.logger.log(`🚀 Завантаження сторінки ${pageCount + 1} | OFFSET: ${offset}`);

            let data;
            try {
                const res = await this.axiosInstance.get(API_URL, {
                    params: { offset, limit: limitPerPage },
                });
                data = res.data;
            } catch (err) {
                this.logger.error(`❌ Помилка завантаження сторінки ${pageCount + 1}: ${err}`);
                await new Promise(r => setTimeout(r, 1000));
                continue;
            }

            if (!data.data || data.data.length === 0) {
                this.logger.log(`⚠️ Сторінка ${pageCount + 1} порожня, зупинка`);
                break;
            }

            // Паралельне завантаження деталей тендерів на сторінці
            const chunks = this.chunkArray(data.data, CONCURRENCY);
            const pageTenders: any[] = [];

            for (const chunk of chunks) {
                const tenders = await Promise.all(chunk.map(i => this.safeGetTender((i as any).id)));

                for (const tender of tenders) {
                    if (!tender) continue;
                    if (seenTenders.has(tender.tenderID)) continue;
                    seenTenders.add(tender.tenderID);

                    const created = new Date(tender.dateModified);
                    if (created < minDate) {
                        this.logger.log(`⛔ Старий тендер ${tender.tenderID}, зупинка генератора`);
                        return;
                    }

                    pageTenders.push(tender);
                }
            }

            pageCount++;
            offset = data.next_page?.offset;

            if (offset) this.saveOffset(offset);
            this.logger.log(`✅ Сторінка ${pageCount} готова, тендерів: ${pageTenders.length}`);

            yield pageTenders;

            if (!offset) {
                this.logger.log('🏁 Кінець пагінації');
                break;
            }

            await new Promise(r => setTimeout(r, 50));
        }
    }


    private async getTenderById(id: string) {
        const res = await axios.get(`${API_URL}/${id}`);
        return res.data.data;
    }
}

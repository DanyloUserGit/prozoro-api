import { Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';

@Injectable()
export class ExporterService {
  async exportToExcel(
    data: Record<string, any[]>,
  ): Promise<string> {
    const workbook = new ExcelJS.Workbook();

    for (const keyword of Object.keys(data)) {
      if (!data[keyword].length) continue;

      const sheet = workbook.addWorksheet(keyword.slice(0, 30));
      sheet.columns = Object.keys(data[keyword][0]).map(key => ({
        header: key,
        key,
      }));
      data[keyword].forEach(row => sheet.addRow(row));
    }

    const filename = 'prozorro_result.xlsx';
    await workbook.xlsx.writeFile(filename);
    return filename;
  }
}

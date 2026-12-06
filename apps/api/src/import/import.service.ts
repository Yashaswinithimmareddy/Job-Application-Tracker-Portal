import { Injectable } from '@nestjs/common';
import { Stage } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import { ApplicationsService } from '../applications/applications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly applicationsService: ApplicationsService,
  ) {}

  async importCsv(userId: string, csvBuffer: Buffer) {
    const records = parse(csvBuffer.toString('utf8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;

    let imported = 0;
    for (const row of records) {
      const stageVal = (row.stage || 'SAVED').toUpperCase();
      const stage = Object.values(Stage).includes(stageVal as Stage)
        ? (stageVal as Stage)
        : Stage.SAVED;

      await this.applicationsService.create(userId, {
        companyName: row.company || row.companyName || 'Unknown Company',
        roleTitle: row.roleTitle || row.role || 'Software Engineer',
        url: row.url || undefined,
        stage,
        location: row.location || undefined,
        source: row.source || 'CSV Import',
        salaryNote: row.salaryNote || undefined,
      });
      imported += 1;
    }

    return { imported };
  }

  async quickAdd(
    userId: string,
    dto: { url: string; jdText?: string; roleTitle?: string; companyName?: string },
  ) {
    const jd = dto.jdText || '';
    const titleMatch = jd.match(
      /^([A-Z][A-Za-z0-9\s/&+-]{3,60}?)(?:\s+at\s+|\s+@\s+|\n|$)/m,
    );
    const companyMatch =
      jd.match(/(?:at|@)\s+([A-Z][A-Za-z0-9 .&-]{1,40}?)(?:\r?\n|$)/) ||
      dto.url?.match(/https?:\/\/(?:www\.|careers\.|jobs\.)?([^./]+)/i);

    const roleTitle =
      dto.roleTitle || titleMatch?.[1]?.trim() || 'Software Engineer';
    const companyName =
      dto.companyName ||
      companyMatch?.[1]?.trim() ||
      'Target Company';

    const locMatch = jd.match(/Location:\s*([^\n]+)/i);
    const srcMatch = jd.match(/Source:\s*([^\n]+)/i);

    return this.applicationsService.create(userId, {
      roleTitle,
      companyName,
      url: dto.url,
      jdText: dto.jdText,
      location: locMatch?.[1]?.trim(),
      source: srcMatch?.[1]?.trim() || 'Quick Add',
      stage: Stage.SAVED,
    });
  }
}

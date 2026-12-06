import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const STAGES = [
  'SAVED',
  'APPLIED',
  'OA',
  'SCREEN',
  'TECH',
  'HM',
  'OFFER',
  'ACCEPTED',
  'REJECT',
  'WITHDRAWN',
] as const;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string) {
    const apps = await this.prisma.application.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });

    const funnel = Object.fromEntries(
      STAGES.map((stage) => [
        stage,
        apps.filter((a) => a.stage === stage).length,
      ]),
    );

    const perWeekRaw = await this.prisma.$queryRaw<
      Array<{ week: Date; cnt: bigint }>
    >`
      SELECT date_trunc('week', "createdAt") AS week, COUNT(*)::bigint AS cnt
      FROM "Application"
      WHERE "userId" = ${userId}
      GROUP BY 1
      ORDER BY 1 DESC
      LIMIT 8
    `;

    const perWeek = perWeekRaw
      .map((row) => ({
        week: new Date(row.week).toISOString().slice(0, 10),
        cnt: Number(row.cnt),
      }))
      .reverse();

    const appliedOrBeyond = apps.filter((a) => a.stage !== 'SAVED').length;
    const responses = apps.filter((a) =>
      ['OA', 'SCREEN', 'TECH', 'HM', 'OFFER', 'ACCEPTED', 'REJECT'].includes(
        a.stage,
      ),
    ).length;
    const offers = apps.filter((a) =>
      ['OFFER', 'ACCEPTED'].includes(a.stage),
    ).length;

    return {
      totalApplications: apps.length,
      funnel,
      perWeek,
      metrics: {
        responseRatePct: appliedOrBeyond
          ? Math.round((responses / appliedOrBeyond) * 100)
          : 0,
        offerRatePct: appliedOrBeyond
          ? Math.round((offers / appliedOrBeyond) * 100)
          : 0,
      },
    };
  }
}

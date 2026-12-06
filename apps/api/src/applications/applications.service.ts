import { Injectable, NotFoundException } from '@nestjs/common';
import { Stage } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateApplicationDto,
  UpdateApplicationDto,
  UpdateStageDto,
} from './dto/application.dto';

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, q?: string, stage?: Stage) {
    return this.prisma.application.findMany({
      where: {
        userId,
        ...(stage ? { stage } : {}),
        ...(q
          ? {
              OR: [
                { roleTitle: { contains: q, mode: 'insensitive' } },
                { location: { contains: q, mode: 'insensitive' } },
                { company: { name: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: { company: true, tasks: true, docs: true, notes: true },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async findOne(userId: string, id: string) {
    const app = await this.prisma.application.findFirst({
      where: { id, userId },
      include: {
        company: { include: { contacts: { where: { userId } } } },
        tasks: { orderBy: { dueAt: 'asc' } },
        docs: { orderBy: { createdAt: 'desc' } },
        notes: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!app) {
      throw new NotFoundException('Application not found');
    }
    return app;
  }

  async create(userId: string, dto: CreateApplicationDto) {
    let companyId = dto.companyId;
    if (!companyId && dto.companyName) {
      const company = await this.prisma.company.upsert({
        where: { name: dto.companyName.trim() },
        update: {},
        create: { name: dto.companyName.trim(), location: dto.location },
      });
      companyId = company.id;
    }

    return this.prisma.application.create({
      data: {
        userId,
        companyId,
        roleTitle: dto.roleTitle,
        location: dto.location,
        source: dto.source,
        url: dto.url,
        salaryNote: dto.salaryNote,
        stage: dto.stage ?? Stage.SAVED,
        statusNote: dto.statusNote,
        jdText: dto.jdText,
        tags: dto.tags ?? [],
      },
      include: { company: true },
    });
  }

  async update(userId: string, id: string, dto: UpdateApplicationDto) {
    await this.findOne(userId, id);
    return this.prisma.application.update({
      where: { id },
      data: dto,
      include: { company: true },
    });
  }

  async updateStage(userId: string, id: string, dto: UpdateStageDto) {
    await this.findOne(userId, id);
    return this.prisma.application.update({
      where: { id },
      data: {
        stage: dto.stage,
        ...(dto.note !== undefined ? { statusNote: dto.note } : {}),
      },
      include: { company: true },
    });
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);
    return this.prisma.application.delete({ where: { id } });
  }

  async extractSkills(userId: string, id: string, resumeText?: string) {
    const app = await this.findOne(userId, id);
    const nlpBase = process.env.NLP_URL || 'http://localhost:8000';
    const kwRes = await fetch(`${nlpBase}/keywords`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: app.jdText || '' }),
    });
    const { skills } = (await kwRes.json()) as { skills: string[] };

    let matchScore: number | undefined;
    if (resumeText) {
      const matchRes = await fetch(`${nlpBase}/match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jdText: app.jdText || '', resumeText }),
      });
      const matchJson = (await matchRes.json()) as { score?: number };
      matchScore = matchJson.score;
    }

    return this.prisma.application.update({
      where: { id },
      data: {
        skills,
        ...(matchScore !== undefined ? { matchScore } : {}),
      },
      include: { company: true },
    });
  }
}

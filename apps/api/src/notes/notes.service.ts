import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, applicationId: string, content: string) {
    const app = await this.prisma.application.findFirst({
      where: { id: applicationId, userId },
    });
    if (!app) throw new NotFoundException('Application not found');
    return this.prisma.note.create({
      data: { applicationId, content },
    });
  }

  async remove(userId: string, id: string) {
    const note = await this.prisma.note.findFirst({
      where: { id, application: { userId } },
    });
    if (!note) throw new NotFoundException('Note not found');
    return this.prisma.note.delete({ where: { id } });
  }
}

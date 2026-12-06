import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.contact.findMany({
      where: { userId },
      include: { company: true },
    });
  }

  async create(
    userId: string,
    dto: {
      name: string;
      companyName?: string;
      email?: string;
      phone?: string;
      title?: string;
      notes?: string;
    },
  ) {
    let companyId: string | undefined;
    if (dto.companyName) {
      const company = await this.prisma.company.upsert({
        where: { name: dto.companyName.trim() },
        update: {},
        create: { name: dto.companyName.trim() },
      });
      companyId = company.id;
    }

    return this.prisma.contact.create({
      data: {
        userId,
        companyId,
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        title: dto.title,
        notes: dto.notes,
      },
      include: { company: true },
    });
  }

  async remove(userId: string, id: string) {
    const contact = await this.prisma.contact.findFirst({
      where: { id, userId },
    });
    if (!contact) throw new NotFoundException('Contact not found');
    return this.prisma.contact.delete({ where: { id } });
  }
}

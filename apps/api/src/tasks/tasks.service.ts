import { Injectable, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import * as ics from 'ics';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTaskDto, UpdateTaskDto } from './dto/task.dto';

export function buildIcsString(task: {
  id: string;
  title: string;
  dueAt: Date;
  roleTitle?: string;
  companyName?: string;
}): string {
  const dt = new Date(task.dueAt);
  const start: [number, number, number, number, number] = [
    dt.getUTCFullYear(),
    dt.getUTCMonth() + 1,
    dt.getUTCDate(),
    dt.getUTCHours(),
    dt.getUTCMinutes(),
  ];
  const { error, value } = ics.createEvent({
    uid: `${task.id}@jobtracker.local`,
    start,
    startInputType: 'utc',
    duration: { minutes: 30 },
    title: `Job Tracker: ${task.title}`,
    description: `${task.roleTitle || 'Application'} @ ${task.companyName || 'Company'}`,
    alarms: [
      {
        action: 'display',
        description: `Reminder: ${task.title}`,
        trigger: { minutes: 30, before: true },
      },
    ],
  });
  if (error || !value) {
    throw new Error(`ICS generation failed: ${error?.message}`);
  }
  return value;
}

@Injectable()
export class TasksService {
  private readonly reminderQueue: Queue;

  constructor(private readonly prisma: PrismaService) {
    this.reminderQueue = new Queue('reminders', {
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT || 6379),
      },
    });
  }

  async createTask(userId: string, dto: CreateTaskDto) {
    const app = await this.prisma.application.findFirst({
      where: { id: dto.applicationId, userId },
      include: { company: true },
    });
    if (!app) {
      throw new NotFoundException('Application not found');
    }

    const dueDate = new Date(dto.dueAt);
    const task = await this.prisma.task.create({
      data: {
        applicationId: dto.applicationId,
        title: dto.title,
        dueAt: dueDate,
      },
    });

    const delayMs = Math.max(0, dueDate.getTime() - Date.now() - 30 * 60 * 1000);
    await this.reminderQueue.add(
      'notify',
      {
        userId,
        taskId: task.id,
        dueAt: dueDate.toISOString(),
        title: task.title,
        roleTitle: app.roleTitle,
        companyName: app.company?.name,
      },
      { delay: delayMs },
    );

    return task;
  }

  async updateTask(userId: string, id: string, dto: UpdateTaskDto) {
    const task = await this.prisma.task.findFirst({
      where: { id, application: { userId } },
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    return this.prisma.task.update({ where: { id }, data: dto });
  }

  async getIcs(userId: string, id: string): Promise<string> {
    const task = await this.prisma.task.findFirst({
      where: { id, application: { userId } },
      include: { application: { include: { company: true } } },
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    return buildIcsString({
      id: task.id,
      title: task.title,
      dueAt: task.dueAt,
      roleTitle: task.application.roleTitle,
      companyName: task.application.company?.name,
    });
  }
}

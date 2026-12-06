import { Worker } from 'bullmq';
import * as fs from 'fs';
import * as path from 'path';
import { buildIcsString } from '../tasks/tasks.service';

export function startReminderWorker() {
  const outDir = path.resolve(process.env.ICS_OUTPUT_DIR || './uploads/ics');
  fs.mkdirSync(outDir, { recursive: true });

  return new Worker(
    'reminders',
    async (job) => {
      const { taskId, dueAt, title, roleTitle, companyName } = job.data;
      const icsContent = buildIcsString({
        id: taskId,
        title,
        dueAt: new Date(dueAt),
        roleTitle,
        companyName,
      });
      const filePath = path.join(outDir, `reminder-${taskId}.ics`);
      fs.writeFileSync(filePath, icsContent, 'utf8');
      return { delivered: true, filePath };
    },
    {
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT || 6379),
      },
    },
  );
}

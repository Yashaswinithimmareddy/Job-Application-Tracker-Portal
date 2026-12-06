import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from './storage.service';

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
]);
const MAX_BYTES = 5 * 1024 * 1024;

@Injectable()
export class DocsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async upload(
    userId: string,
    applicationId: string,
    kind: string,
    file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('File exceeds 5MB limit');
    }
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}`);
    }
    const app = await this.prisma.application.findFirst({
      where: { id: applicationId, userId },
    });
    if (!app) throw new NotFoundException('Application not found');

    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `${userId}/${applicationId}/${Date.now()}-${safeName}`;
    const url = await this.storage.saveFile(key, file.buffer, file.mimetype);

    return this.prisma.document.create({
      data: {
        applicationId,
        kind: kind || 'resume',
        filename: file.originalname,
        url,
        sizeBytes: file.size,
        mimeType: file.mimetype,
      },
    });
  }

  async getDownloadUrl(userId: string, docId: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id: docId, application: { userId } },
    });
    if (!doc) throw new NotFoundException('Document not found');
    const key = doc.url.replace(/^s3:\/\/[^/]+\//, '').replace(/^\/uploads\//, '');
    const signedUrl = await this.storage.getSignedDownloadUrl(key);
    return { doc, signedUrl };
  }
}

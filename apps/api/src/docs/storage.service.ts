import { Injectable } from '@nestjs/common';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class StorageService {
  private readonly driver = process.env.STORAGE_DRIVER || 'local';
  private readonly uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
  private readonly bucket = process.env.S3_BUCKET || 'jobtracker-docs';
  private readonly s3: S3Client | null;

  constructor() {
    if (this.driver === 's3') {
      this.s3 = new S3Client({
        endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
        region: 'us-east-1',
        forcePathStyle: true,
        credentials: {
          accessKeyId: process.env.S3_ACCESS_KEY || 'minioadmin',
          secretAccessKey: process.env.S3_SECRET_KEY || 'minioadmin',
        },
      });
    } else {
      this.s3 = null;
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  async saveFile(key: string, buffer: Buffer, mimeType: string): Promise<string> {
    if (this.driver === 's3' && this.s3) {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: buffer,
          ContentType: mimeType,
        }),
      );
      return `s3://${this.bucket}/${key}`;
    }
    const targetPath = path.join(this.uploadDir, key);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, buffer);
    return `/uploads/${key}`;
  }

  async getSignedDownloadUrl(key: string): Promise<string> {
    if (this.driver === 's3' && this.s3) {
      const cmd = new GetObjectCommand({ Bucket: this.bucket, Key: key });
      return getSignedUrl(this.s3, cmd, { expiresIn: 300 });
    }
    return `/uploads/${key}`;
  }
}

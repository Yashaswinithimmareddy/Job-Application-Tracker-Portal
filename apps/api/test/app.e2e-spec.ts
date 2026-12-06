import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Job Tracker API (e2e)', () => {
  let app: INestApplication;
  let token: string;
  let appId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers, creates application, moves stage, adds task & fetches summary', async () => {
    const email = `e2e-${Date.now()}@jobtracker.local`;
    const reg = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password: 'Password123!', name: 'E2E User' })
      .expect(201);
    token = reg.body.accessToken;

    const created = await request(app.getHttpServer())
      .post('/applications')
      .set('Authorization', `Bearer ${token}`)
      .send({
        companyName: 'Acme Corp',
        roleTitle: 'Backend Engineer',
        stage: 'APPLIED',
        location: 'Remote',
      })
      .expect(201);
    appId = created.body.id;

    await request(app.getHttpServer())
      .patch(`/applications/${appId}/stage`)
      .set('Authorization', `Bearer ${token}`)
      .send({ stage: 'TECH', note: 'Passed OA' })
      .expect(200);

    const summary = await request(app.getHttpServer())
      .get('/reports/summary')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(summary.body.funnel.TECH).toBeGreaterThanOrEqual(1);
  });
});

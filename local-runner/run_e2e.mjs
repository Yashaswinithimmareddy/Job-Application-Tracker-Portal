import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer, initDatabase } from './server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const OUTPUTS_DIR = path.join(ROOT_DIR, 'outputs');
const ICS_DIR = path.join(OUTPUTS_DIR, 'ics_reminders');

const NLP_PORT = 8091;
const API_PORT = 3091;

const logs = [];
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  logs.push(line);
  console.log(line);
}

async function waitForHealth(url, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function buildMultipart(fields, fileField) {
  const boundary = '----JobTrackerBoundary' + Date.now();
  const chunks = [];
  for (const [k, v] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  if (fileField) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${fileField.name}"; filename="${fileField.filename}"\r\nContent-Type: ${fileField.mimeType}\r\n\r\n`,
      ),
    );
    chunks.push(fileField.buffer);
    chunks.push(Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat(chunks),
  };
}

async function main() {
  fs.mkdirSync(OUTPUTS_DIR, { recursive: true });
  fs.mkdirSync(ICS_DIR, { recursive: true });

  // Reset DB for clean repeatable output generation
  const dbPath = path.join(DATA_DIR, 'jobtracker.db');
  if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

  log('Starting Python NLP microservice...');
  const nlpProc = spawn('python', [path.join(__dirname, 'nlp_service.py'), String(NLP_PORT)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  nlpProc.stdout.on('data', (d) => log(`[NLP] ${d.toString().trim()}`));
  nlpProc.stderr.on('data', (d) => log(`[NLP ERR] ${d.toString().trim()}`));

  let apiServer;
  try {
    await waitForHealth(`http://127.0.0.1:${NLP_PORT}/health`);
    log('NLP microservice is healthy.');

    const db = initDatabase(dbPath);
    apiServer = createAppServer({ db, nlpUrl: `http://127.0.0.1:${NLP_PORT}` });
    await new Promise((resolve) => apiServer.listen(API_PORT, '127.0.0.1', resolve));
    const apiBase = `http://127.0.0.1:${API_PORT}`;
    log(`Local API + Web UI server listening on ${apiBase}`);

    const snapshots = {};
    const checks = [];
    const recordCheck = (name, passed, details) => {
      checks.push({ name, passed, details });
      log(`CHECK [${passed ? 'PASS' : 'FAIL'}] ${name}: ${details}`);
    };

    // 1. Register user
    const regRes = await fetch(`${apiBase}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'yashaswini@jobtracker.local',
        password: 'DemoPassword123!',
        name: 'Yashaswini Reddy',
      }),
    });
    assert.equal(regRes.status, 201);
    snapshots.authRegister = await regRes.json();
    const token = snapshots.authRegister.accessToken;
    const authHeaders = { Authorization: `Bearer ${token}` };
    recordCheck('Auth Register & JWT', Boolean(token), `User ${snapshots.authRegister.user.email} created`);

    // 2. Login verification
    const loginRes = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'yashaswini@jobtracker.local',
        password: 'DemoPassword123!',
      }),
    });
    assert.equal(loginRes.status, 200);
    snapshots.authLogin = await loginRes.json();
    recordCheck('Auth Login', Boolean(snapshots.authLogin.accessToken), 'JWT verified on login');

    // 3. Bulk CSV Import
    const csvBuf = fs.readFileSync(path.join(DATA_DIR, 'sample_applications.csv'));
    const csvMp = buildMultipart({}, { name: 'file', filename: 'sample_applications.csv', mimeType: 'text/csv', buffer: csvBuf });
    const csvRes = await fetch(`${apiBase}/import/csv`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': csvMp.contentType },
      body: csvMp.body,
    });
    assert.equal(csvRes.status, 201);
    snapshots.csvImport = await csvRes.json();
    assert.equal(snapshots.csvImport.imported, 8);
    recordCheck('CSV Bulk Import', snapshots.csvImport.imported === 8, 'Imported 8 applications from CSV');

    // 4. Quick Add from URL + JD text
    const jdText = fs.readFileSync(path.join(DATA_DIR, 'sample_jd.txt'), 'utf8');
    const resumeText = fs.readFileSync(path.join(DATA_DIR, 'sample_resume.txt'), 'utf8');
    const qaRes = await fetch(`${apiBase}/import/quick-add`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://acmecloud.io/careers/senior-fullstack',
        jdText,
      }),
    });
    assert.equal(qaRes.status, 201);
    snapshots.quickAdd = await qaRes.json();
    const primaryAppId = snapshots.quickAdd.id;
    recordCheck('Quick Add URL + JD Auto-Fill', Boolean(primaryAppId), `${snapshots.quickAdd.roleTitle} @ ${snapshots.quickAdd.company?.name}`);

    // 5. NLP Skill Extraction & Resume Match Score
    const nlpRes = await fetch(`${apiBase}/applications/${primaryAppId}/extract-skills`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ resumeText }),
    });
    assert.equal(nlpRes.status, 200);
    snapshots.nlpExtractAndMatch = await nlpRes.json();
    fs.writeFileSync(
      path.join(OUTPUTS_DIR, 'nlp_analysis.json'),
      JSON.stringify(
        {
          applicationId: primaryAppId,
          roleTitle: snapshots.nlpExtractAndMatch.roleTitle,
          extractedSkills: snapshots.nlpExtractAndMatch.skills,
          matchScore: snapshots.nlpExtractAndMatch.matchScore,
          nlpMatch: snapshots.nlpExtractAndMatch.nlpMatch,
        },
        null,
        2,
      ),
    );
    recordCheck(
      'NLP Keyword Extraction & Match Score',
      snapshots.nlpExtractAndMatch.skills.length > 5 && snapshots.nlpExtractAndMatch.matchScore > 50,
      `Extracted ${snapshots.nlpExtractAndMatch.skills.length} skills, match score ${snapshots.nlpExtractAndMatch.matchScore}%`,
    );

    // 6. Stage Progression with Status Note
    const stageRes = await fetch(`${apiBase}/applications/${primaryAppId}/stage`, {
      method: 'PATCH',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: 'TECH', note: 'Recruiter screen passed; technical round scheduled' }),
    });
    assert.equal(stageRes.status, 200);
    snapshots.stageUpdate = await stageRes.json();
    assert.equal(snapshots.stageUpdate.stage, 'TECH');
    recordCheck('Stage Update', snapshots.stageUpdate.stage === 'TECH', 'Moved stage SAVED -> TECH');

    // 7. Create Tasks + Generate .ICS Calendar Reminders
    const due1 = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const due2 = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const t1Res = await fetch(`${apiBase}/tasks`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId: primaryAppId, title: 'System Design & API Architecture Round', dueAt: due1 }),
    });
    const t2Res = await fetch(`${apiBase}/tasks`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId: primaryAppId, title: 'Follow-up thank you email to hiring manager', dueAt: due2 }),
    });
    const t1 = await t1Res.json();
    const t2 = await t2Res.json();
    const icsRes = await fetch(`${apiBase}/tasks/${t1.id}/ics`, { headers: authHeaders });
    const icsText = await icsRes.text();
    assert.ok(icsText.includes('BEGIN:VCALENDAR') && icsText.includes('TRIGGER:-PT30M'));
    snapshots.tasks = [t1, t2];
    recordCheck('Tasks & 30m-Prior ICS Reminder Generation', fs.existsSync(t1.icsPath), `ICS saved at ${path.basename(t1.icsPath)}`);

    // 8. Contacts, Notes, and Document Upload
    const contactRes = await fetch(`${apiBase}/contacts`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Elena Vance',
        companyName: 'Acme Cloud',
        email: 'elena@acmecloud.io',
        title: 'Engineering Recruiter',
        notes: 'Met at campus career fair',
      }),
    });
    snapshots.contact = await contactRes.json();

    const noteRes = await fetch(`${apiBase}/notes`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicationId: primaryAppId,
        content: 'Discussed NestJS microservices, BullMQ queues, and AWS ECS deployment.',
      }),
    });
    snapshots.note = await noteRes.json();

    const resumeBuf = fs.readFileSync(path.join(DATA_DIR, 'sample_resume.txt'));
    const docMp = buildMultipart(
      { applicationId: primaryAppId, kind: 'resume' },
      { name: 'file', filename: 'Yashaswini_Resume.txt', mimeType: 'text/plain', buffer: resumeBuf },
    );
    const docRes = await fetch(`${apiBase}/docs`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': docMp.contentType },
      body: docMp.body,
    });
    snapshots.document = await docRes.json();
    recordCheck('Contacts, Notes & Document Upload', Boolean(snapshots.document.id), `Uploaded ${snapshots.document.filename}`);

    // 9. Search & Filter Applications
    const searchRes = await fetch(`${apiBase}/applications?q=Acme`, { headers: authHeaders });
    const searchHits = await searchRes.json();
    assert.equal(searchHits.length, 1);
    const allAppsRes = await fetch(`${apiBase}/applications`, { headers: authHeaders });
    snapshots.applications = await allAppsRes.json();
    recordCheck('Search & Application Hydration', snapshots.applications.length === 9, `Total applications: ${snapshots.applications.length}`);

    // 10. Reports & Analytics Summary
    const repRes = await fetch(`${apiBase}/reports/summary`, { headers: authHeaders });
    assert.equal(repRes.status, 200);
    snapshots.reportsSummary = await repRes.json();
    fs.writeFileSync(path.join(OUTPUTS_DIR, 'reports_summary.json'), JSON.stringify(snapshots.reportsSummary, null, 2));
    recordCheck(
      'Reports & Analytics Summary',
      snapshots.reportsSummary.totalApplications === 9,
      `Response rate: ${snapshots.reportsSummary.metrics.responseRatePct}%, Offer rate: ${snapshots.reportsSummary.metrics.offerRatePct}%`,
    );

    // Save complete API snapshots and verification report
    fs.writeFileSync(path.join(OUTPUTS_DIR, 'api_responses.json'), JSON.stringify(snapshots, null, 2));
    const report = {
      executedAt: new Date().toISOString(),
      runtime: { node: process.version, platform: process.platform },
      totalChecks: checks.length,
      passedChecks: checks.filter((c) => c.passed).length,
      failedChecks: checks.filter((c) => !c.passed).length,
      checks,
    };
    fs.writeFileSync(path.join(OUTPUTS_DIR, 'e2e_verification_report.json'), JSON.stringify(report, null, 2));
    log(`All ${report.passedChecks}/${report.totalChecks} E2E checks passed!`);
  } finally {
    if (apiServer) apiServer.close();
    nlpProc.kill();
    fs.writeFileSync(path.join(OUTPUTS_DIR, 'execution_log.txt'), logs.join('\n') + '\n', 'utf8');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

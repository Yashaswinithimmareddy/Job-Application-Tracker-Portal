import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const ICS_DIR = path.join(ROOT_DIR, 'outputs', 'ics_reminders');
const PUBLIC_HTML = path.join(__dirname, 'public', 'index.html');

const STAGES = ['SAVED', 'APPLIED', 'OA', 'SCREEN', 'TECH', 'HM', 'OFFER', 'REJECT', 'WITHDRAWN', 'ACCEPTED'];
const JWT_SECRET = process.env.JWT_SECRET || 'local-dev-jwt-secret';

function cuid() {
  return 'c' + crypto.randomBytes(11).toString('hex');
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(candidate, 'hex'));
}

function signJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000) })).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyJwt(token) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
}

function formatIcsUtc(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    date.getUTCFullYear() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

function buildIcs({ id, title, dueAt, roleTitle, companyName }) {
  const start = new Date(dueAt);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//JobTrackerPortal//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${id}@jobtracker.local`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:Job Tracker: ${title}`,
    `DESCRIPTION:${roleTitle || 'Application'} @ ${companyName || 'Company'}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:Reminder: ${title}`,
    'TRIGGER:-PT30M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const vals = [];
    let cur = '';
    let inQuotes = false;
    for (const ch of line) {
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        vals.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    vals.push(cur.trim());
    const row = {};
    headers.forEach((h, i) => {
      row[h] = vals[i] || '';
    });
    return row;
  });
}

export function initDatabase(dbPath = path.join(DATA_DIR, 'jobtracker.db')) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(ICS_DIR, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      website TEXT,
      location TEXT,
      notes TEXT
    );
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      companyId TEXT REFERENCES companies(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      title TEXT,
      notes TEXT
    );
    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      companyId TEXT REFERENCES companies(id) ON DELETE SET NULL,
      roleTitle TEXT NOT NULL,
      location TEXT,
      source TEXT,
      url TEXT,
      salaryNote TEXT,
      stage TEXT NOT NULL DEFAULT 'SAVED',
      statusNote TEXT,
      jdText TEXT,
      skillsJson TEXT NOT NULL DEFAULT '[]',
      tagsJson TEXT NOT NULL DEFAULT '[]',
      matchScore INTEGER,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      applicationId TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      dueAt TEXT NOT NULL,
      done INTEGER NOT NULL DEFAULT 0,
      icsPath TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      applicationId TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      filename TEXT NOT NULL,
      url TEXT NOT NULL,
      sizeBytes INTEGER,
      mimeType TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      applicationId TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
  `);
  return db;
}

function jsonResponse(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    ...headers,
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const buf = Buffer.concat(chunks);
  return buf;
}

function extractMultipart(buffer, contentType) {
  const boundaryMatch = contentType.match(/boundary=([^\s;]+)/);
  if (!boundaryMatch) return { fields: {}, file: null };
  const boundary = '--' + boundaryMatch[1];
  const raw = buffer.toString('latin1');
  const parts = raw.split(boundary).slice(1, -1);
  const fields = {};
  let file = null;
  for (const part of parts) {
    const idx = part.indexOf('\r\n\r\n');
    if (idx === -1) continue;
    const headerStr = part.slice(0, idx);
    const bodyStr = part.slice(idx + 4, -2);
    const nameMatch = headerStr.match(/name="([^"]+)"/);
    if (!nameMatch) continue;
    const fieldName = nameMatch[1];
    const fileMatch = headerStr.match(/filename="([^"]+)"/);
    if (fileMatch) {
      const mimeMatch = headerStr.match(/Content-Type:\s*([^\r\n]+)/i);
      file = {
        originalname: fileMatch[1],
        mimetype: mimeMatch ? mimeMatch[1].trim() : 'application/octet-stream',
        buffer: Buffer.from(bodyStr, 'latin1'),
      };
    } else {
      fields[fieldName] = Buffer.from(bodyStr, 'latin1').toString('utf8');
    }
  }
  return { fields, file };
}

export function createAppServer({ db, nlpUrl = 'http://127.0.0.1:8000' }) {
  function upsertCompany(name, location) {
    if (!name) return null;
    const clean = name.trim();
    const existing = db.prepare('SELECT * FROM companies WHERE name = ?').get(clean);
    if (existing) return existing.id;
    const id = cuid();
    db.prepare('INSERT INTO companies (id, name, location) VALUES (?, ?, ?)').run(id, clean, location || null);
    return id;
  }

  function hydrateApp(row) {
    if (!row) return null;
    const company = row.companyId
      ? db.prepare('SELECT * FROM companies WHERE id = ?').get(row.companyId)
      : null;
    const tasks = db.prepare('SELECT * FROM tasks WHERE applicationId = ? ORDER BY dueAt ASC').all(row.id)
      .map((t) => ({ ...t, done: Boolean(t.done) }));
    const docs = db.prepare('SELECT * FROM documents WHERE applicationId = ? ORDER BY createdAt DESC').all(row.id);
    const notes = db.prepare('SELECT * FROM notes WHERE applicationId = ? ORDER BY createdAt DESC').all(row.id);
    return {
      ...row,
      skills: JSON.parse(row.skillsJson || '[]'),
      tags: JSON.parse(row.tagsJson || '[]'),
      company,
      tasks,
      docs,
      notes,
    };
  }

  function requireAuth(req, res) {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    if (!token) {
      jsonResponse(res, 401, { message: 'Missing authentication token' });
      return null;
    }
    const payload = verifyJwt(token);
    if (!payload) {
      jsonResponse(res, 401, { message: 'Invalid token' });
      return null;
    }
    return payload;
  }

  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      });
      return res.end();
    }

    const urlObj = new URL(req.url, 'http://127.0.0.1');
    const pathname = urlObj.pathname;

    if (req.method === 'GET' && pathname === '/') {
      const html = fs.existsSync(PUBLIC_HTML) ? fs.readFileSync(PUBLIC_HTML, 'utf8') : '<h1>JobTracker</h1>';
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    if (req.method === 'GET' && pathname === '/health') {
      return jsonResponse(res, 200, { status: 'ok' });
    }

    // AUTH
    if (req.method === 'POST' && pathname === '/auth/register') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const email = (body.email || '').toLowerCase().trim();
      if (!email || !body.password) return jsonResponse(res, 400, { message: 'Email and password required' });
      const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (exists) return jsonResponse(res, 409, { message: 'Email already registered' });
      const id = cuid();
      const createdAt = new Date().toISOString();
      db.prepare('INSERT INTO users (id, email, password, name, createdAt) VALUES (?, ?, ?, ?, ?)').run(
        id,
        email,
        hashPassword(body.password),
        body.name || null,
        createdAt,
      );
      const accessToken = signJwt({ sub: id, email });
      return jsonResponse(res, 201, { user: { id, email, name: body.name || null, createdAt }, accessToken });
    }

    if (req.method === 'POST' && pathname === '/auth/login') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const email = (body.email || '').toLowerCase().trim();
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (!user || !verifyPassword(body.password || '', user.password)) {
        return jsonResponse(res, 401, { message: 'Invalid credentials' });
      }
      const accessToken = signJwt({ sub: user.id, email: user.email });
      return jsonResponse(res, 200, {
        user: { id: user.id, email: user.email, name: user.name, createdAt: user.createdAt },
        accessToken,
      });
    }

    // AUTHENTICATED ROUTES
    const user = requireAuth(req, res);
    if (!user) return;

    // APPLICATIONS
    if (req.method === 'GET' && pathname === '/applications') {
      const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
      const stage = urlObj.searchParams.get('stage');
      let rows = db.prepare('SELECT * FROM applications WHERE userId = ? ORDER BY updatedAt DESC').all(user.sub);
      let hydrated = rows.map(hydrateApp);
      if (stage) hydrated = hydrated.filter((a) => a.stage === stage);
      if (q) {
        hydrated = hydrated.filter(
          (a) =>
            a.roleTitle.toLowerCase().includes(q) ||
            (a.location || '').toLowerCase().includes(q) ||
            (a.company?.name || '').toLowerCase().includes(q),
        );
      }
      return jsonResponse(res, 200, hydrated);
    }

    if (req.method === 'POST' && pathname === '/applications') {
      const dto = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const id = cuid();
      const now = new Date().toISOString();
      const companyId = dto.companyId || upsertCompany(dto.companyName, dto.location);
      const stage = STAGES.includes(dto.stage) ? dto.stage : 'SAVED';
      db.prepare(`
        INSERT INTO applications (id, userId, companyId, roleTitle, location, source, url, salaryNote, stage, statusNote, jdText, tagsJson, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        user.sub,
        companyId,
        dto.roleTitle || 'Software Engineer',
        dto.location || null,
        dto.source || null,
        dto.url || null,
        dto.salaryNote || null,
        stage,
        dto.statusNote || null,
        dto.jdText || null,
        JSON.stringify(dto.tags || []),
        now,
        now,
      );
      return jsonResponse(res, 201, hydrateApp(db.prepare('SELECT * FROM applications WHERE id = ?').get(id)));
    }

    const appIdMatch = pathname.match(/^\/applications\/([^/]+)$/);
    if (appIdMatch) {
      const id = appIdMatch[1];
      const existing = db.prepare('SELECT * FROM applications WHERE id = ? AND userId = ?').get(id, user.sub);
      if (!existing) return jsonResponse(res, 404, { message: 'Application not found' });

      if (req.method === 'GET') {
        const app = hydrateApp(existing);
        if (app.companyId) {
          app.company.contacts = db.prepare('SELECT * FROM contacts WHERE userId = ? AND companyId = ?').all(user.sub, app.companyId);
        }
        return jsonResponse(res, 200, app);
      }

      if (req.method === 'DELETE') {
        db.prepare('DELETE FROM applications WHERE id = ?').run(id);
        return jsonResponse(res, 200, { deleted: true, id });
      }
    }

    const stageMatch = pathname.match(/^\/applications\/([^/]+)\/stage$/);
    if (req.method === 'PATCH' && stageMatch) {
      const id = stageMatch[1];
      const dto = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const existing = db.prepare('SELECT * FROM applications WHERE id = ? AND userId = ?').get(id, user.sub);
      if (!existing) return jsonResponse(res, 404, { message: 'Application not found' });
      const stage = STAGES.includes(dto.stage) ? dto.stage : existing.stage;
      db.prepare('UPDATE applications SET stage = ?, statusNote = COALESCE(?, statusNote), updatedAt = ? WHERE id = ?').run(
        stage,
        dto.note ?? null,
        new Date().toISOString(),
        id,
      );
      return jsonResponse(res, 200, hydrateApp(db.prepare('SELECT * FROM applications WHERE id = ?').get(id)));
    }

    const extractMatch = pathname.match(/^\/applications\/([^/]+)\/extract-skills$/);
    if (req.method === 'POST' && extractMatch) {
      const id = extractMatch[1];
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const existing = db.prepare('SELECT * FROM applications WHERE id = ? AND userId = ?').get(id, user.sub);
      if (!existing) return jsonResponse(res, 404, { message: 'Application not found' });

      const kwRes = await fetch(`${nlpUrl}/keywords`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: existing.jdText || '' }),
      });
      const { skills } = await kwRes.json();

      let matchResult = null;
      if (body.resumeText) {
        const mRes = await fetch(`${nlpUrl}/match`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jdText: existing.jdText || '', resumeText: body.resumeText }),
        });
        matchResult = await mRes.json();
      }

      db.prepare('UPDATE applications SET skillsJson = ?, matchScore = COALESCE(?, matchScore), updatedAt = ? WHERE id = ?').run(
        JSON.stringify(skills || []),
        matchResult?.score ?? null,
        new Date().toISOString(),
        id,
      );
      const updated = hydrateApp(db.prepare('SELECT * FROM applications WHERE id = ?').get(id));
      return jsonResponse(res, 200, { ...updated, nlpMatch: matchResult });
    }

    // TASKS & ICS REMINDERS
    if (req.method === 'POST' && pathname === '/tasks') {
      const dto = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const app = db.prepare('SELECT a.*, c.name AS companyName FROM applications a LEFT JOIN companies c ON a.companyId = c.id WHERE a.id = ? AND a.userId = ?').get(dto.applicationId, user.sub);
      if (!app) return jsonResponse(res, 404, { message: 'Application not found' });
      const id = cuid();
      const now = new Date().toISOString();
      const icsContent = buildIcs({
        id,
        title: dto.title,
        dueAt: dto.dueAt,
        roleTitle: app.roleTitle,
        companyName: app.companyName,
      });
      const icsPath = path.join(ICS_DIR, `reminder-${id}.ics`);
      fs.writeFileSync(icsPath, icsContent, 'utf8');
      db.prepare('INSERT INTO tasks (id, applicationId, title, dueAt, done, icsPath, createdAt) VALUES (?, ?, ?, ?, 0, ?, ?)').run(
        id,
        dto.applicationId,
        dto.title,
        new Date(dto.dueAt).toISOString(),
        icsPath,
        now,
      );
      const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
      return jsonResponse(res, 201, { ...task, done: Boolean(task.done) });
    }

    const taskPatch = pathname.match(/^\/tasks\/([^/]+)$/);
    if (req.method === 'PATCH' && taskPatch) {
      const id = taskPatch[1];
      const dto = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const task = db.prepare('SELECT t.* FROM tasks t JOIN applications a ON t.applicationId = a.id WHERE t.id = ? AND a.userId = ?').get(id, user.sub);
      if (!task) return jsonResponse(res, 404, { message: 'Task not found' });
      db.prepare('UPDATE tasks SET done = COALESCE(?, done), title = COALESCE(?, title) WHERE id = ?').run(
        dto.done === undefined ? null : dto.done ? 1 : 0,
        dto.title ?? null,
        id,
      );
      const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
      return jsonResponse(res, 200, { ...updated, done: Boolean(updated.done) });
    }

    const taskIcs = pathname.match(/^\/tasks\/([^/]+)\/ics$/);
    if (req.method === 'GET' && taskIcs) {
      const id = taskIcs[1];
      const task = db.prepare(`
        SELECT t.*, a.roleTitle, c.name AS companyName
        FROM tasks t
        JOIN applications a ON t.applicationId = a.id
        LEFT JOIN companies c ON a.companyId = c.id
        WHERE t.id = ? AND a.userId = ?
      `).get(id, user.sub);
      if (!task) return jsonResponse(res, 404, { message: 'Task not found' });
      const icsText = buildIcs(task);
      res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8' });
      return res.end(icsText);
    }

    // CONTACTS
    if (req.method === 'GET' && pathname === '/contacts') {
      const rows = db.prepare(`
        SELECT ct.*, c.name AS companyName
        FROM contacts ct LEFT JOIN companies c ON ct.companyId = c.id
        WHERE ct.userId = ?
      `).all(user.sub);
      return jsonResponse(res, 200, rows);
    }

    if (req.method === 'POST' && pathname === '/contacts') {
      const dto = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const id = cuid();
      const companyId = upsertCompany(dto.companyName);
      db.prepare('INSERT INTO contacts (id, userId, companyId, name, email, phone, title, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        id,
        user.sub,
        companyId,
        dto.name,
        dto.email || null,
        dto.phone || null,
        dto.title || null,
        dto.notes || null,
      );
      return jsonResponse(res, 201, db.prepare('SELECT * FROM contacts WHERE id = ?').get(id));
    }

    // NOTES
    if (req.method === 'POST' && pathname === '/notes') {
      const dto = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const app = db.prepare('SELECT id FROM applications WHERE id = ? AND userId = ?').get(dto.applicationId, user.sub);
      if (!app) return jsonResponse(res, 404, { message: 'Application not found' });
      const id = cuid();
      const now = new Date().toISOString();
      db.prepare('INSERT INTO notes (id, applicationId, content, createdAt) VALUES (?, ?, ?, ?)').run(
        id,
        dto.applicationId,
        dto.content,
        now,
      );
      return jsonResponse(res, 201, db.prepare('SELECT * FROM notes WHERE id = ?').get(id));
    }

    // DOCS
    if (req.method === 'POST' && pathname === '/docs') {
      const buf = await readBody(req);
      const { fields, file } = extractMultipart(buf, req.headers['content-type'] || '');
      if (!file) return jsonResponse(res, 400, { message: 'No file uploaded' });
      const app = db.prepare('SELECT id FROM applications WHERE id = ? AND userId = ?').get(fields.applicationId, user.sub);
      if (!app) return jsonResponse(res, 404, { message: 'Application not found' });
      const id = cuid();
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      const relPath = path.join(user.sub, fields.applicationId, `${Date.now()}-${safeName}`);
      const fullPath = path.join(UPLOAD_DIR, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, file.buffer);
      const url = `/uploads/${relPath.replace(/\\/g, '/')}`;
      const now = new Date().toISOString();
      db.prepare('INSERT INTO documents (id, applicationId, kind, filename, url, sizeBytes, mimeType, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        id,
        fields.applicationId,
        fields.kind || 'resume',
        file.originalname,
        url,
        file.buffer.length,
        file.mimetype,
        now,
      );
      return jsonResponse(res, 201, db.prepare('SELECT * FROM documents WHERE id = ?').get(id));
    }

    // IMPORT CSV & QUICK ADD
    if (req.method === 'POST' && pathname === '/import/csv') {
      const buf = await readBody(req);
      const { file } = extractMultipart(buf, req.headers['content-type'] || '');
      if (!file) return jsonResponse(res, 400, { message: 'CSV file required' });
      const rows = parseCsv(file.buffer.toString('utf8'));
      const now = new Date().toISOString();
      let imported = 0;
      for (const r of rows) {
        const companyId = upsertCompany(r.company || r.companyName || 'Unknown', r.location);
        const stageVal = (r.stage || 'SAVED').toUpperCase();
        const stage = STAGES.includes(stageVal) ? stageVal : 'SAVED';
        db.prepare(`
          INSERT INTO applications (id, userId, companyId, roleTitle, location, source, url, salaryNote, stage, tagsJson, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)
        `).run(
          cuid(),
          user.sub,
          companyId,
          r.roleTitle || 'Software Engineer',
          r.location || null,
          r.source || 'CSV Import',
          r.url || null,
          r.salaryNote || null,
          stage,
          now,
          now,
        );
        imported += 1;
      }
      return jsonResponse(res, 201, { imported });
    }

    if (req.method === 'POST' && pathname === '/import/quick-add') {
      const dto = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const jd = dto.jdText || '';
      const titleMatch = jd.match(/^([A-Z][A-Za-z0-9\s/&+-]{3,60}?)(?:\s+at\s+|\s+@\s+|\n|$)/m);
      const companyMatch =
        jd.match(/(?:at|@)\s+([A-Z][A-Za-z0-9 .&-]{1,40}?)(?:\r?\n|$)/) ||
        dto.url?.match(/https?:\/\/(?:www\.|careers\.|jobs\.)?([^./]+)/i);
      const roleTitle = dto.roleTitle || titleMatch?.[1]?.trim() || 'Software Engineer';
      const companyName = dto.companyName || companyMatch?.[1]?.trim() || 'Target Company';
      const locMatch = jd.match(/Location:\s*([^\n]+)/i);
      const srcMatch = jd.match(/Source:\s*([^\n]+)/i);
      const id = cuid();
      const now = new Date().toISOString();
      const companyId = upsertCompany(companyName, locMatch?.[1]?.trim());
      db.prepare(`
        INSERT INTO applications (id, userId, companyId, roleTitle, location, source, url, stage, jdText, tagsJson, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'SAVED', ?, '["quick-add"]', ?, ?)
      `).run(
        id,
        user.sub,
        companyId,
        roleTitle,
        locMatch?.[1]?.trim() || null,
        srcMatch?.[1]?.trim() || 'Quick Add',
        dto.url || null,
        jd || null,
        now,
        now,
      );
      return jsonResponse(res, 201, hydrateApp(db.prepare('SELECT * FROM applications WHERE id = ?').get(id)));
    }

    // REPORTS
    if (req.method === 'GET' && pathname === '/reports/summary') {
      const apps = db.prepare('SELECT * FROM applications WHERE userId = ? ORDER BY createdAt ASC').all(user.sub);
      const funnel = Object.fromEntries(STAGES.map((s) => [s, apps.filter((a) => a.stage === s).length]));
      const weekMap = new Map();
      for (const a of apps) {
        const d = new Date(a.createdAt);
        const day = d.getUTCDay();
        const monday = new Date(d);
        monday.setUTCDate(d.getUTCDate() - ((day + 6) % 7));
        const key = monday.toISOString().slice(0, 10);
        weekMap.set(key, (weekMap.get(key) || 0) + 1);
      }
      const perWeek = Array.from(weekMap.entries()).map(([week, cnt]) => ({ week, cnt }));
      const appliedOrBeyond = apps.filter((a) => a.stage !== 'SAVED').length;
      const responses = apps.filter((a) => ['OA', 'SCREEN', 'TECH', 'HM', 'OFFER', 'ACCEPTED', 'REJECT'].includes(a.stage)).length;
      const offers = apps.filter((a) => ['OFFER', 'ACCEPTED'].includes(a.stage)).length;
      return jsonResponse(res, 200, {
        totalApplications: apps.length,
        funnel,
        perWeek,
        metrics: {
          responseRatePct: appliedOrBeyond ? Math.round((responses / appliedOrBeyond) * 100) : 0,
          offerRatePct: appliedOrBeyond ? Math.round((offers / appliedOrBeyond) * 100) : 0,
        },
      });
    }

    return jsonResponse(res, 404, { message: `Route not found: ${req.method} ${pathname}` });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = initDatabase();
  const port = Number(process.env.API_PORT || 3001);
  const server = createAppServer({ db, nlpUrl: process.env.NLP_URL || 'http://127.0.0.1:8000' });
  server.listen(port, '127.0.0.1', () => {
    console.log(`JobTracker Local API + Web UI running at http://127.0.0.1:${port}`);
  });
}

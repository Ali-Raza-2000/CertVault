/**
 * CertVault — Full-Stack Certificate Verification System
 * Backend: Node.js built-in modules only (http, fs, path, crypto, url)
 * Database: JSON file (db.json) — no external deps required
 *
 * Run:  node server.js
 * Open: http://localhost:3000
 */

'use strict';

const http   = require('http');
const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');
const url    = require('url');

const PORT    = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');
const PUBLIC  = path.join(__dirname, 'public');

// ═══════════════════════════════════════════════════════
//  DATABASE LAYER  (JSON file, atomic writes)
// ═══════════════════════════════════════════════════════

function readDB() {
  try {
    if (!fs.existsSync(DB_FILE)) return getEmptyDB();
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    console.error('DB read error:', e.message);
    return getEmptyDB();
  }
}

function writeDB(db) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

function getEmptyDB() {
  return { certificates: [], activity: [], meta: { created: new Date().toISOString() } };
}

function generateID() {
  const year = new Date().getFullYear();
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `CERT-${year}-${rand}`;
}

function seedDB() {
  const db = readDB();
  if (db.certificates.length > 0) return;
  const now = new Date();
  const seeds = [
    {
      id: 'CERT-2024-DEMO0001', name: 'Alice Johnson', email: 'alice@example.com',
      org: 'Tech Academy', course: 'Full Stack Web Development', type: 'Completion',
      grade: 'A', issueDate: '2024-03-15', expiryDate: '2026-03-15',
      notes: 'Top of class. Graduated with distinction.', status: 'Active',
      issuedAt: '2024-03-15T10:00:00.000Z'
    },
    {
      id: 'CERT-2024-DEMO0002', name: 'Bob Martinez', email: 'bob@example.com',
      org: 'Data Institute', course: 'Machine Learning Fundamentals', type: 'Achievement',
      grade: 'B+', issueDate: '2024-04-20', expiryDate: '',
      notes: '', status: 'Active', issuedAt: '2024-04-20T11:30:00.000Z'
    },
    {
      id: 'CERT-2024-DEMO0003', name: 'Carol White', email: 'carol@example.com',
      org: 'Design School', course: 'UX/UI Design Bootcamp', type: 'Professional',
      grade: 'A+', issueDate: '2023-01-10', expiryDate: '2024-01-10',
      notes: '', status: 'Active', issuedAt: '2023-01-10T09:00:00.000Z'
    },
    {
      id: 'CERT-2024-DEMO0004', name: 'David Lee', email: 'david@example.com',
      org: 'Cyber Academy', course: 'Ethical Hacking & Security', type: 'Training',
      grade: 'Pass', issueDate: '2024-05-01', expiryDate: '2027-05-01',
      notes: '', status: 'Revoked',
      revokedAt: '2024-06-01T08:00:00.000Z',
      revokeReason: 'Administrative decision',
      revokeComments: 'Policy violation detected during review.',
      issuedAt: '2024-05-01T10:00:00.000Z'
    },
    {
      id: 'CERT-2025-DEMO0005', name: 'Eva Chen', email: 'eva@example.com',
      org: 'Cloud University', course: 'AWS Solutions Architect', type: 'Professional',
      grade: 'Distinction', issueDate: '2025-01-05', expiryDate: '2027-01-05',
      notes: 'Passed all modules with distinction.', status: 'Active',
      issuedAt: '2025-01-05T08:45:00.000Z'
    }
  ];
  db.certificates = seeds;
  db.activity = [
    { type: 'revoke', message: 'Revoked certificate for <strong>David Lee</strong> — Administrative decision', time: '2024-06-01T08:00:00.000Z' },
    { type: 'issue',  message: 'Issued Training Certificate to <strong>David Lee</strong>', time: '2024-05-01T10:00:00.000Z' },
    { type: 'issue',  message: 'Issued Professional Certification to <strong>Eva Chen</strong>', time: '2025-01-05T08:45:00.000Z' },
    { type: 'issue',  message: 'Issued Achievement Certificate to <strong>Bob Martinez</strong>', time: '2024-04-20T11:30:00.000Z' },
    { type: 'issue',  message: 'Issued Completion Certificate to <strong>Alice Johnson</strong>', time: '2024-03-15T10:00:00.000Z' },
  ];
  writeDB(db);
  console.log('✓ Demo data seeded into db.json');
}

// ═══════════════════════════════════════════════════════
//  BUSINESS LOGIC
// ═══════════════════════════════════════════════════════

function effectiveStatus(cert) {
  if (cert.status === 'Revoked') return 'Revoked';
  if (cert.expiryDate) {
    if (new Date(cert.expiryDate + 'T23:59:59') < new Date()) return 'Expired';
  }
  return 'Active';
}

function getStats(certs) {
  let active = 0, revoked = 0, expired = 0;
  certs.forEach(c => {
    const s = effectiveStatus(c);
    if (s === 'Active') active++;
    else if (s === 'Revoked') revoked++;
    else expired++;
  });
  return { total: certs.length, active, revoked, expired };
}

function logActivity(db, type, message) {
  db.activity.unshift({ type, message, time: new Date().toISOString() });
  if (db.activity.length > 100) db.activity = db.activity.slice(0, 100);
}

// ═══════════════════════════════════════════════════════
//  HTTP HELPERS
// ═══════════════════════════════════════════════════════

const MIME = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};

function sendJSON(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function sendError(res, code, message) {
  sendJSON(res, code, { success: false, error: message });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, filePath) {
  const ext  = path.extname(filePath);
  const mime = MIME[ext] || 'application/octet-stream';
  try {
    const data = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}

function getQueryParams(reqUrl) {
  return Object.fromEntries(new url.URL('http://x' + reqUrl).searchParams);
}

// ═══════════════════════════════════════════════════════
//  API ROUTER
// ═══════════════════════════════════════════════════════

async function handleAPI(req, res) {
  const method  = req.method.toUpperCase();
  const reqPath = req.url.split('?')[0].replace(/\/$/, '') || '/';

  // CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }

  // ── GET /api/stats ──────────────────────────────────
  if (method === 'GET' && reqPath === '/api/stats') {
    const db = readDB();
    return sendJSON(res, 200, { success: true, data: getStats(db.certificates) });
  }

  // ── GET /api/certificates ───────────────────────────
  if (method === 'GET' && reqPath === '/api/certificates') {
    const db     = readDB();
    const q      = getQueryParams(req.url);
    let certs    = db.certificates;

    // Filtering
    if (q.search) {
      const s = q.search.toLowerCase();
      certs = certs.filter(c =>
        c.name.toLowerCase().includes(s) ||
        c.id.toLowerCase().includes(s) ||
        c.course.toLowerCase().includes(s) ||
        c.email.toLowerCase().includes(s) ||
        c.org.toLowerCase().includes(s)
      );
    }
    if (q.status && q.status !== 'all') {
      certs = certs.filter(c => effectiveStatus(c) === q.status);
    }

    // Add computed status to each
    const result = certs.map(c => ({ ...c, computedStatus: effectiveStatus(c) }));
    return sendJSON(res, 200, { success: true, data: result, total: result.length, stats: getStats(db.certificates) });
  }

  // ── GET /api/certificates/:id ───────────────────────
  const certIdMatch = reqPath.match(/^\/api\/certificates\/([A-Z0-9-]+)$/i);
  if (method === 'GET' && certIdMatch) {
    const db   = readDB();
    const cert = db.certificates.find(c => c.id.toUpperCase() === certIdMatch[1].toUpperCase());
    if (!cert) return sendError(res, 404, 'Certificate not found');
    return sendJSON(res, 200, { success: true, data: { ...cert, computedStatus: effectiveStatus(cert) } });
  }

  // ── POST /api/certificates ──────────────────────────
  if (method === 'POST' && reqPath === '/api/certificates') {
    let body;
    try { body = await readBody(req); } catch { return sendError(res, 400, 'Invalid request body'); }

    const { name, email, org, course, type, grade, issueDate, expiryDate, notes } = body;
    if (!name || !email || !org || !course || !issueDate) {
      return sendError(res, 400, 'Missing required fields: name, email, org, course, issueDate');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendError(res, 400, 'Invalid email format');
    }

    const cert = {
      id: generateID(),
      name: name.trim(), email: email.trim().toLowerCase(),
      org: org.trim(), course: course.trim(),
      type: type || 'Completion', grade: (grade || 'N/A').trim(),
      issueDate, expiryDate: expiryDate || '',
      notes: (notes || '').trim(), status: 'Active',
      issuedAt: new Date().toISOString()
    };

    const db = readDB();
    db.certificates.unshift(cert);
    logActivity(db, 'issue', `Issued <strong>${esc(cert.type)}</strong> to <strong>${esc(cert.name)}</strong> — ${esc(cert.course)}`);
    writeDB(db);

    console.log(`[ISSUE] ${cert.id} → ${cert.name}`);
    return sendJSON(res, 201, { success: true, data: cert, message: 'Certificate issued successfully' });
  }

  // ── GET /api/verify ─────────────────────────────────
  if (method === 'GET' && reqPath === '/api/verify') {
    const q  = getQueryParams(req.url);
    const db = readDB();
    let results = [];

    if (q.id) {
      const cert = db.certificates.find(c => c.id.toUpperCase() === q.id.toUpperCase());
      if (cert) results = [cert];
    } else if (q.email) {
      results = db.certificates.filter(c => c.email.toLowerCase() === q.email.toLowerCase());
    } else if (q.name) {
      results = db.certificates.filter(c => c.name.toLowerCase().includes(q.name.toLowerCase()));
    } else {
      return sendError(res, 400, 'Provide at least one of: id, email, name');
    }

    const searchTerm = q.id || q.email || q.name;
    logActivity(db, 'verify', `Verification lookup: <strong>${esc(searchTerm)}</strong> — ${results.length} result(s)`);
    writeDB(db);

    const data = results.map(c => ({ ...c, computedStatus: effectiveStatus(c) }));
    return sendJSON(res, 200, { success: true, data, found: data.length > 0, total: data.length });
  }

  // ── PUT /api/certificates/:id/revoke ────────────────
  const revokeMatch = reqPath.match(/^\/api\/certificates\/([A-Z0-9-]+)\/revoke$/i);
  if (method === 'PUT' && revokeMatch) {
    let body;
    try { body = await readBody(req); } catch { return sendError(res, 400, 'Invalid request body'); }

    const { reason, comments } = body;
    if (!reason) return sendError(res, 400, 'Revocation reason is required');

    const db  = readDB();
    const idx = db.certificates.findIndex(c => c.id.toUpperCase() === revokeMatch[1].toUpperCase());
    if (idx === -1) return sendError(res, 404, 'Certificate not found');

    const cert = db.certificates[idx];
    if (cert.status === 'Revoked') return sendError(res, 409, 'Certificate is already revoked');

    cert.status         = 'Revoked';
    cert.revokeReason   = reason;
    cert.revokeComments = comments || '';
    cert.revokedAt      = new Date().toISOString();
    db.certificates[idx] = cert;

    logActivity(db, 'revoke', `Revoked certificate for <strong>${esc(cert.name)}</strong> — Reason: ${esc(reason)}`);
    writeDB(db);

    console.log(`[REVOKE] ${cert.id} → ${cert.name} (${reason})`);
    return sendJSON(res, 200, { success: true, data: { ...cert, computedStatus: 'Revoked' }, message: 'Certificate revoked' });
  }

  // ── DELETE /api/certificates/:id ────────────────────
  const deleteMatch = reqPath.match(/^\/api\/certificates\/([A-Z0-9-]+)$/i);
  if (method === 'DELETE' && deleteMatch) {
    const db  = readDB();
    const idx = db.certificates.findIndex(c => c.id.toUpperCase() === deleteMatch[1].toUpperCase());
    if (idx === -1) return sendError(res, 404, 'Certificate not found');

    const cert = db.certificates.splice(idx, 1)[0];
    logActivity(db, 'revoke', `Deleted certificate <strong>${cert.id}</strong> for <strong>${esc(cert.name)}</strong>`);
    writeDB(db);

    console.log(`[DELETE] ${cert.id} → ${cert.name}`);
    return sendJSON(res, 200, { success: true, message: 'Certificate deleted' });
  }

  // ── GET /api/activity ───────────────────────────────
  if (method === 'GET' && reqPath === '/api/activity') {
    const db    = readDB();
    const limit = parseInt(getQueryParams(req.url).limit) || 20;
    return sendJSON(res, 200, { success: true, data: db.activity.slice(0, limit) });
  }

  // ── GET /api/export ─────────────────────────────────
  if (method === 'GET' && reqPath === '/api/export') {
    const db     = readDB();
    const certs  = db.certificates;
    const headers = ['ID','Name','Email','Organization','Course','Type','Grade','Issue Date','Expiry Date','Status','Notes','Issued At'];
    const rows    = certs.map(c => [
      c.id, c.name, c.email, c.org, c.course, c.type,
      c.grade, c.issueDate, c.expiryDate || '',
      effectiveStatus(c), c.notes || '',
      c.issuedAt
    ].map(v => `"${String(v || '').replace(/"/g, '""')}"`));

    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const fname = `certvault-export-${new Date().toISOString().split('T')[0]}.csv`;
    res.writeHead(200, {
      'Content-Type': 'text/csv',
      'Content-Disposition': `attachment; filename="${fname}"`,
      'Access-Control-Allow-Origin': '*'
    });
    return res.end(csv);
  }

  sendError(res, 404, 'API endpoint not found');
}

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ═══════════════════════════════════════════════════════
//  MAIN SERVER
// ═══════════════════════════════════════════════════════

const server = http.createServer(async (req, res) => {
  const parsedPath = req.url.split('?')[0];

  // Log every request
  const ts = new Date().toISOString().replace('T', ' ').split('.')[0];
  console.log(`${ts} ${req.method} ${req.url}`);

  // API routes
  if (parsedPath.startsWith('/api/')) {
    try {
      await handleAPI(req, res);
    } catch (err) {
      console.error('API error:', err);
      sendError(res, 500, 'Internal server error');
    }
    return;
  }

  // Static files
  let filePath = path.join(PUBLIC, parsedPath === '/' ? 'index.html' : parsedPath);
  // Prevent directory traversal
  if (!filePath.startsWith(PUBLIC)) { res.writeHead(403); return res.end('Forbidden'); }
  // Fallback to index.html for SPA behaviour
  if (!fs.existsSync(filePath)) filePath = path.join(PUBLIC, 'index.html');
  serveStatic(res, filePath);
});

seedDB();
server.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════╗');
  console.log(`║  CertVault Server running on         ║`);
  console.log(`║  http://localhost:${PORT}              ║`);
  console.log('╚══════════════════════════════════════╝\n');
});

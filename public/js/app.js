/**
 * CertVault — Frontend Application
 * All data operations go through the REST API backend.
 * No localStorage — 100% server-side persistence.
 */

'use strict';

const API = '';  // same origin

// ═══════════════════════════════════════════════
//  BOOT
// ═══════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  initNav();
  initVerifyTabs();
  initIssuePreview();
  setDefaultDate();
  refreshDashboard();
});

// ═══════════════════════════════════════════════
//  API HELPERS
// ═══════════════════════════════════════════════
async function api(method, endpoint, body) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + endpoint, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
const GET    = (ep)      => api('GET', ep);
const POST   = (ep, b)   => api('POST', ep, b);
const PUT    = (ep, b)   => api('PUT', ep, b);
const DELETE = (ep)      => api('DELETE', ep);

// ═══════════════════════════════════════════════
//  NAVIGATION
// ═══════════════════════════════════════════════
function initNav() {
  document.querySelectorAll('.nav-item').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      goPage(el.dataset.page);
    });
  });
}

function goPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const pg  = document.getElementById('page-' + id);
  const nav = document.querySelector(`.nav-item[data-page="${id}"]`);
  if (pg)  pg.classList.remove('hidden');
  if (nav) nav.classList.add('active');

  if (id === 'dashboard') refreshDashboard();
  if (id === 'records')   fetchRecords();
}

// ═══════════════════════════════════════════════
//  DASHBOARD
// ═══════════════════════════════════════════════
async function refreshDashboard() {
  try {
    const [statsRes, certsRes, actRes] = await Promise.all([
      GET('/api/stats'),
      GET('/api/certificates'),
      GET('/api/activity?limit=15')
    ]);
    renderStats(statsRes.data);
    renderRecentTable(certsRes.data.slice(0, 8));
    renderActivity(actRes.data);
    updateSidebar(statsRes.data);
  } catch (e) {
    showToast('Failed to load dashboard: ' + e.message, 'error');
  }
}

function renderStats(s) {
  setText('s-total',   s.total);
  setText('s-active',  s.active);
  setText('s-revoked', s.revoked);
  setText('s-expired', s.expired);
}

function updateSidebar(s) {
  setText('sb-total',   s.total);
  setText('sb-active',  s.active);
  setText('sb-revoked', s.revoked);
}

function renderRecentTable(certs) {
  const tbody = document.getElementById('dash-tbody');
  if (!certs.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty">No certificates yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = certs.map(c => `
    <tr>
      <td class="id-cell">${c.id}</td>
      <td style="color:var(--text)">${esc(c.name)}</td>
      <td>${esc(c.course)}</td>
      <td>${fmt(c.issueDate)}</td>
      <td>${badge(c.computedStatus)}</td>
    </tr>`).join('');
}

function renderActivity(acts) {
  const ul = document.getElementById('act-list');
  if (!acts.length) {
    ul.innerHTML = `<li class="act-empty">No activity yet.</li>`;
    return;
  }
  ul.innerHTML = acts.map(a => `
    <li class="act-item">
      <div class="act-dot ${a.type}"></div>
      <span class="act-txt">${a.message}</span>
      <span class="act-time">${timeAgo(a.time)}</span>
    </li>`).join('');
}

async function refreshActivity() {
  try {
    const r = await GET('/api/activity?limit=15');
    renderActivity(r.data);
  } catch(e) {}
}

// ═══════════════════════════════════════════════
//  ISSUE CERTIFICATE
// ═══════════════════════════════════════════════
function setDefaultDate() {
  const el = document.getElementById('f-issue');
  if (el) el.value = new Date().toISOString().split('T')[0];
}

function initIssuePreview() {
  ['f-name','f-course','f-org','f-grade','f-issue'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', livePreview);
  });
  livePreview();
}

function livePreview() {
  setText('pv-name',   val('f-name')   || 'Recipient Name');
  setText('pv-course', val('f-course') || 'Course / Program');
  setText('pv-org',    val('f-org')    || 'Your Organization');
  setText('pv-grade',  val('f-grade')  || '—');
  const d = val('f-issue');
  setText('pv-date', d ? fmt(d) : '—');
}

async function issueCert() {
  const name      = val('f-name').trim();
  const email     = val('f-email').trim();
  const org       = val('f-org').trim();
  const course    = val('f-course').trim();
  const type      = val('f-type');
  const grade     = val('f-grade').trim();
  const issueDate = val('f-issue');
  const expiryDate= val('f-expiry');
  const notes     = val('f-notes').trim();

  if (!name || !email || !org || !course || !issueDate) {
    showToast('Fill in all required fields.', 'error'); return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showToast('Invalid email address.', 'error'); return;
  }

  const btn = document.getElementById('issue-btn');
  setLoading(btn, true, 'Issuing…');

  try {
    const res = await POST('/api/certificates', { name, email, org, course, type, grade, issueDate, expiryDate, notes });
    const cert = res.data;

    setText('pv-id', cert.id);
    showToast(`Certificate issued! ID: ${cert.id}`, 'success');

    // Show success card
    const box = document.getElementById('issue-result');
    box.style.display = 'block';
    box.innerHTML = `
      <div class="issue-success">
        <h4>✓ Certificate Issued Successfully</h4>
        <div style="font-size:12px;color:var(--muted)">Save this Certificate ID — it is the unique reference for verification.</div>
        <span class="cert-id-big">${cert.id}</span>
        <div style="margin-top:10px;font-size:12px;color:var(--muted)">
          Recipient: <strong style="color:var(--text)">${esc(cert.name)}</strong> &nbsp;|&nbsp;
          Issued: <strong style="color:var(--text)">${fmt(cert.issueDate)}</strong>
        </div>
      </div>`;

    clearIssueForm();
    refreshDashboard();
  } catch(e) {
    showToast('Failed: ' + e.message, 'error');
  } finally {
    setLoading(btn, false);
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg> Issue Certificate`;
  }
}

function clearIssueForm() {
  ['f-name','f-email','f-org','f-course','f-grade','f-expiry','f-notes'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  document.getElementById('f-type').selectedIndex = 0;
  setDefaultDate();
  livePreview();
  setText('pv-id', 'Pending');
}

// ═══════════════════════════════════════════════
//  VERIFY CERTIFICATE
// ═══════════════════════════════════════════════
function initVerifyTabs() {
  document.querySelectorAll('.vtab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.vtab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.vtc').forEach(c => c.classList.add('hidden'));
      tab.classList.add('active');
      document.getElementById('vt-' + tab.dataset.vt).classList.remove('hidden');
    });
  });
}

async function verifyCert() {
  const activeTab = document.querySelector('.vtab.active')?.dataset.vt;
  let qs = '';

  if (activeTab === 'id') {
    const id = val('v-id').trim();
    if (!id) { showToast('Enter a Certificate ID.', 'error'); return; }
    qs = `?id=${encodeURIComponent(id.toUpperCase())}`;
  } else if (activeTab === 'email') {
    const email = val('v-email').trim();
    if (!email) { showToast('Enter an email.', 'error'); return; }
    qs = `?email=${encodeURIComponent(email)}`;
  } else {
    const name = val('v-name').trim();
    if (!name) { showToast('Enter a name.', 'error'); return; }
    qs = `?name=${encodeURIComponent(name)}`;
  }

  const btn = document.getElementById('verify-btn');
  setLoading(btn, true, 'Verifying…');
  const panel = document.getElementById('verify-panel');
  panel.innerHTML = `<div class="verify-ph"><div class="spinner" style="width:28px;height:28px;border-width:3px"></div><p>Querying database…</p></div>`;

  try {
    const res = await GET('/api/verify' + qs);

    if (!res.found) {
      panel.innerHTML = `
        <div style="width:100%">
          <div class="vr-bar invalid">
            <div class="vr-ico"><svg viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></div>
            <div class="vr-status"><h3>Not Found</h3><p>No certificate matched those details.</p></div>
          </div>
          <p style="color:var(--muted);font-size:13px">Check the information and try again. Certificate IDs are case-sensitive.</p>
        </div>`;
      return;
    }

    panel.innerHTML = `<div style="width:100%">${res.data.map(buildVerifyCard).join('<hr style="border:none;border-top:1px solid var(--border);margin:20px 0"/>')}</div>`;
  } catch(e) {
    panel.innerHTML = `<div class="verify-ph"><p style="color:var(--red)">Error: ${esc(e.message)}</p></div>`;
    showToast('Verification failed: ' + e.message, 'error');
  } finally {
    setLoading(btn, false);
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none"><path d="M21 21l-4.35-4.35M17 11A6 6 0 111 11a6 6 0 0116 0z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg> Verify Now`;
  }
}

function buildVerifyCard(c) {
  const s = c.computedStatus;
  let barCls, icon, title, msg;

  if (s === 'Active') {
    barCls = 'valid';
    icon = `<path d="M9 12l2 2 4-4" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.5"/>`;
    title = '✓ Valid Certificate';
    msg   = 'This certificate is authentic and currently active in the registry.';
  } else if (s === 'Revoked') {
    barCls = 'warn';
    icon = `<path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`;
    title = '⚠ Revoked';
    msg   = `Revoked on ${c.revokedAt ? fmt(c.revokedAt.split('T')[0]) : '?'}. Reason: ${esc(c.revokeReason || 'Not specified')}.`;
  } else {
    barCls = 'invalid';
    icon = `<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.5"/><path d="M15 9l-6 6M9 9l6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`;
    title = '✗ Expired';
    msg   = `This certificate expired on ${fmt(c.expiryDate)}.`;
  }

  return `
    <div class="vr-bar ${barCls}">
      <div class="vr-ico"><svg viewBox="0 0 24 24" fill="none">${icon}</svg></div>
      <div class="vr-status"><h3>${title}</h3><p>${msg}</p></div>
    </div>
    <div class="vr-grid">
      <div class="vr-field"><div class="vr-lbl">Certificate ID</div><div class="vr-val mono">${c.id}</div></div>
      <div class="vr-field"><div class="vr-lbl">Status</div><div class="vr-val">${badge(s)}</div></div>
      <div class="vr-field"><div class="vr-lbl">Recipient</div><div class="vr-val">${esc(c.name)}</div></div>
      <div class="vr-field"><div class="vr-lbl">Email</div><div class="vr-val">${esc(c.email)}</div></div>
      <div class="vr-field full"><div class="vr-lbl">Course / Program</div><div class="vr-val">${esc(c.course)}</div></div>
      <div class="vr-field"><div class="vr-lbl">Organization</div><div class="vr-val">${esc(c.org)}</div></div>
      <div class="vr-field"><div class="vr-lbl">Type</div><div class="vr-val">${esc(c.type)}</div></div>
      <div class="vr-field"><div class="vr-lbl">Grade</div><div class="vr-val">${esc(c.grade || '—')}</div></div>
      <div class="vr-field"><div class="vr-lbl">Issue Date</div><div class="vr-val">${fmt(c.issueDate)}</div></div>
      <div class="vr-field"><div class="vr-lbl">Expiry</div><div class="vr-val">${c.expiryDate ? fmt(c.expiryDate) : 'No Expiry'}</div></div>
      ${c.notes ? `<div class="vr-field full"><div class="vr-lbl">Notes</div><div class="vr-val">${esc(c.notes)}</div></div>` : ''}
    </div>`;
}

// ═══════════════════════════════════════════════
//  RECORDS
// ═══════════════════════════════════════════════
let fetchTimeout;
function fetchRecords() {
  clearTimeout(fetchTimeout);
  fetchTimeout = setTimeout(_fetchRecords, 220);
}

async function _fetchRecords() {
  const search = val('rec-search');
  const status = val('rec-filter');
  let qs = '?';
  if (search) qs += `search=${encodeURIComponent(search)}&`;
  if (status && status !== 'all') qs += `status=${encodeURIComponent(status)}`;

  try {
    const res = await GET('/api/certificates' + qs);
    renderRecords(res.data);
    renderStats(res.stats);
    updateSidebar(res.stats);
  } catch(e) {
    showToast('Failed to load records: ' + e.message, 'error');
  }
}

function renderRecords(certs) {
  const tbody = document.getElementById('rec-tbody');
  if (!certs.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="empty">No certificates found.</td></tr>`;
    return;
  }
  tbody.innerHTML = certs.map(c => `
    <tr>
      <td class="id-cell">${c.id}</td>
      <td style="color:var(--text);font-weight:500">${esc(c.name)}</td>
      <td>${esc(c.email)}</td>
      <td>${esc(c.course)}</td>
      <td>${esc(c.type)}</td>
      <td>${esc(c.grade || '—')}</td>
      <td>${fmt(c.issueDate)}</td>
      <td>${c.expiryDate ? fmt(c.expiryDate) : '—'}</td>
      <td>${badge(c.computedStatus)}</td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="act-btn" title="View" onclick="viewCertModal('${c.id}')">
            <svg viewBox="0 0 24 24" fill="none"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.5"/></svg>
          </button>
          ${c.computedStatus === 'Active' ? `<button class="act-btn danger" title="Revoke" onclick="quickRevoke('${c.id}')">
            <svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.5"/><path d="M15 9l-6 6M9 9l6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          </button>` : ''}
          <button class="act-btn danger" title="Delete" onclick="deleteCert('${c.id}','${esc(c.name)}')">
            <svg viewBox="0 0 24 24" fill="none"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join('');
}

async function deleteCert(id, name) {
  if (!confirm(`Delete certificate ${id} for ${name}? This cannot be undone.`)) return;
  try {
    await DELETE(`/api/certificates/${id}`);
    showToast('Certificate deleted.', 'info');
    fetchRecords();
    refreshDashboard();
  } catch(e) {
    showToast('Delete failed: ' + e.message, 'error');
  }
}

async function exportCSV() {
  try {
    window.location.href = '/api/export';
    showToast('Downloading CSV…', 'info');
  } catch(e) {
    showToast('Export failed: ' + e.message, 'error');
  }
}

// ═══════════════════════════════════════════════
//  REVOKE
// ═══════════════════════════════════════════════
let lookupTimer;
function debounceLookup() {
  clearTimeout(lookupTimer);
  lookupTimer = setTimeout(lookupCert, 450);
}

async function lookupCert() {
  const id  = val('rv-id').trim().toUpperCase();
  const el  = document.getElementById('rv-preview');
  if (!id) {
    el.innerHTML = `<div class="verify-ph small"><svg viewBox="0 0 60 60" fill="none"><circle cx="30" cy="30" r="28" stroke="var(--border)" stroke-width="1.5"/><path d="M21 30l6 6 12-12" stroke="var(--border)" stroke-width="2" stroke-linecap="round"/></svg><p>Enter an ID to preview</p></div>`;
    return;
  }
  try {
    const res = await GET(`/api/certificates/${id}`);
    const c = res.data;
    el.innerHTML = `
      <div>
        ${lkpRow('Certificate ID', c.id, true)}
        ${lkpRow('Recipient', c.name)}
        ${lkpRow('Email', c.email)}
        ${lkpRow('Course', c.course)}
        ${lkpRow('Issue Date', fmt(c.issueDate))}
        ${lkpRow('Status', badge(c.computedStatus))}
        ${c.computedStatus === 'Revoked' ? `<div style="margin-top:10px;padding:10px;background:rgba(239,68,68,.07);border:1px solid rgba(239,68,68,.2);border-radius:8px;font-size:12px;color:#f87171">Already revoked: ${esc(c.revokeReason || '?')}</div>` : ''}
      </div>`;
  } catch(e) {
    el.innerHTML = `<p style="color:var(--red);font-size:13px;padding:12px 0">No certificate found with ID: <strong>${esc(id)}</strong></p>`;
  }
}

function lkpRow(label, value, mono = false) {
  return `<div class="lkp-row"><span class="lkp-l">${label}</span><span class="lkp-v ${mono?'mono':''}">${value}</span></div>`;
}

async function doRevoke() {
  const id      = val('rv-id').trim().toUpperCase();
  const reason  = val('rv-reason');
  const comments= val('rv-comments').trim();

  if (!id)     { showToast('Enter a Certificate ID.', 'error'); return; }
  if (!reason) { showToast('Select a revocation reason.', 'error'); return; }

  const btn = document.getElementById('revoke-btn');
  setLoading(btn, true, 'Revoking…');

  try {
    await PUT(`/api/certificates/${id}/revoke`, { reason, comments });
    showToast(`Certificate ${id} has been revoked.`, 'warning');
    clearRevokeForm();
    refreshDashboard();
  } catch(e) {
    showToast('Revoke failed: ' + e.message, 'error');
  } finally {
    setLoading(btn, false);
    btn.textContent = 'Revoke Certificate';
  }
}

function clearRevokeForm() {
  ['rv-id','rv-comments'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
  document.getElementById('rv-reason').selectedIndex = 0;
  document.getElementById('rv-preview').innerHTML = `<div class="verify-ph small"><svg viewBox="0 0 60 60" fill="none"><circle cx="30" cy="30" r="28" stroke="var(--border)" stroke-width="1.5"/><path d="M21 30l6 6 12-12" stroke="var(--border)" stroke-width="2" stroke-linecap="round"/></svg><p>Enter an ID to preview</p></div>`;
}

function quickRevoke(id) {
  document.getElementById('rv-id').value = id;
  goPage('revoke');
  lookupCert();
}

// ═══════════════════════════════════════════════
//  VIEW MODAL
// ═══════════════════════════════════════════════
async function viewCertModal(id) {
  const modal = document.getElementById('modal');
  const body  = document.getElementById('modal-body');
  body.innerHTML = `<div style="text-align:center;padding:30px"><div class="spinner" style="width:30px;height:30px;border-width:3px;margin:0 auto"></div></div>`;
  modal.classList.remove('hidden');

  try {
    const res = await GET(`/api/certificates/${id}`);
    const c = res.data;
    const s = c.computedStatus;
    body.innerHTML = `
      <h2 style="font-family:var(--serif);font-size:1.35rem;margin-bottom:3px">${esc(c.name)}</h2>
      <p style="color:var(--muted);font-size:12.5px;margin-bottom:20px">${esc(c.course)} · ${esc(c.org)}</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px">
        ${mf('Certificate ID',`<span style="font-family:var(--mono);color:var(--gold);font-size:12px">${c.id}</span>`)}
        ${mf('Status', badge(s))}
        ${mf('Email', esc(c.email))}
        ${mf('Type', esc(c.type))}
        ${mf('Grade', esc(c.grade||'—'))}
        ${mf('Issue Date', fmt(c.issueDate))}
        ${mf('Expiry', c.expiryDate ? fmt(c.expiryDate) : 'No Expiry')}
        ${mf('Issued At', new Date(c.issuedAt).toLocaleString())}
        ${c.notes ? mf('Notes', esc(c.notes), true) : ''}
        ${c.revokeReason ? mf('Revoke Reason', esc(c.revokeReason), true) : ''}
        ${c.revokedAt ? mf('Revoked At', new Date(c.revokedAt).toLocaleString(), true) : ''}
      </div>
      ${s === 'Active' ? `<button class="btn-danger" style="width:100%" onclick="quickRevoke('${c.id}');closeModal()">Revoke This Certificate</button>` : ''}`;
  } catch(e) {
    body.innerHTML = `<p style="color:var(--red)">Failed to load: ${esc(e.message)}</p>`;
  }
}

function mf(label, value, full = false) {
  return `<div style="${full?'grid-column:1/-1;':''}background:var(--surf2);border:1px solid var(--border);border-radius:8px;padding:11px 14px">
    <div style="font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--dim);margin-bottom:3px">${label}</div>
    <div style="font-size:13px;color:var(--text)">${value}</div>
  </div>`;
}

function closeModal() {
  document.getElementById('modal').classList.add('hidden');
}

// ═══════════════════════════════════════════════
//  TOAST
// ═══════════════════════════════════════════════
let toastTimer;
function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.className = `toast ${type}`;
  t.textContent = msg;
  clearTimeout(toastTimer);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show')));
  toastTimer = setTimeout(() => t.classList.remove('show'), 3800);
}

// ═══════════════════════════════════════════════
//  UTILITIES
// ═══════════════════════════════════════════════
function val(id)       { return (document.getElementById(id)||{}).value || ''; }
function setText(id,t) { const e=document.getElementById(id); if(e) e.textContent=t; }
function esc(s)        { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function fmt(d) {
  if (!d) return '—';
  try {
    const dt = d.includes('T') ? new Date(d) : new Date(d + 'T00:00:00');
    return dt.toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });
  } catch { return d; }
}

function badge(s) {
  return `<span class="badge ${s}">${s}</span>`;
}

function timeAgo(iso) {
  try {
    const diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (diff < 60)      return 'just now';
    if (diff < 3600)    return Math.floor(diff/60) + 'm ago';
    if (diff < 86400)   return Math.floor(diff/3600) + 'h ago';
    if (diff < 2592000) return Math.floor(diff/86400) + 'd ago';
    return fmt(iso.split('T')[0]);
  } catch { return ''; }
}

function setLoading(btn, loading, label) {
  if (!btn) return;
  btn.disabled = loading;
  if (loading) btn.innerHTML = `<div class="spinner"></div> ${label}`;
}

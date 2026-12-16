{
/* CPV Intelligence — UI, read-only Google Sheets ingestion, built-in question answering (no AI, no external service).
   Connector manifest allows only get_spreadsheet and get_values: this page cannot write to any sheet. */
const E = window.CPV;
const $ = s => document.querySelector(s);
const main = $('#main');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = v => (v == null || !isFinite(v) ? 0 : v);
const inr = (x, dp = 0) => x == null || !isFinite(x) ? '–' : (x < 0 ? '−' : '') + '₹' + Math.abs(x).toLocaleString('en-IN', { maximumFractionDigits: dp, minimumFractionDigits: dp });
const inrS = x => x == null || !isFinite(x) ? '–' : Math.abs(x) >= 1e5 ? (x < 0 ? '−' : '') + '₹' + (Math.abs(x) / 1e5).toFixed(2) + 'L' : inr(x);
const cpvF = x => x == null || !isFinite(x) ? '–' : '₹' + Math.round(x).toLocaleString('en-IN');
const nF = (x, dp = 0) => x == null || !isFinite(x) ? '–' : x.toLocaleString('en-IN', { maximumFractionDigits: dp });
const pctF = (x, dp = 1) => x == null || !isFinite(x) ? '–' : (x > 0 ? '+' : '') + (x * 100).toFixed(dp) + '%';
const sgn = (x, f = cpvF) => x == null || !isFinite(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + f(Math.abs(x));
const DEFAULT_URL = 'https://docs.google.com/spreadsheets/d/1aJhhWWC-t0gM0emGeALIYdVAqu1tyn-WIgls6RUCeVg/edit';

const S = { months: [], cur: null, base: null, chat: [], sort: {}, ui: { metric: 'headline', target: 200, basis: { toolkit: 'fullMonth', incentive: 'fullMonth' }, owner: '', empCluster: '', flagged: false, sev: '' } };
const PAGES = [['overview', 'Overview'], ['connect', 'Connect sheets'], ['explorer', 'Data explorer'], ['cpv', 'CPV · B2C'], ['b2b', 'B2B'], ['clusters', 'Clusters & manpower'], ['employees', 'Employees'], ['costs', 'Costs'], ['root-cause', 'Root cause · MoM'], ['audit', 'Data quality audit'], ['forecast', 'Forecast & what-if'], ['analyst', 'Ask the data'], ['reports', 'Reports & export']];
// sidebar: groups and line icons (presentation only)
const NAV_GROUPS = [['Insights', ['overview', 'analyst', 'root-cause', 'forecast']], ['CPV analysis', ['cpv', 'b2b', 'clusters', 'employees', 'costs']], ['Data', ['audit', 'explorer', 'connect', 'reports']]];
const ICON = { overview: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  analyst: '<path d="M12 3l2.3 5.2L20 10.5l-5.7 2.3L12 18l-2.3-5.2L4 10.5l5.7-2.3z"/><path d="M19 17l.8 1.7 1.7.8-1.7.8L19 22l-.8-1.7-1.7-.8 1.7-.8z"/>', 'root-cause': '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/><path d="M8 13l2-2 2 2 3-3"/>',
  forecast: '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>', cpv: '<path d="M7 4h10M7 9h10M7 4c5 0 7 2 7 5s-3 5-7 5l7 6"/>', b2b: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1"/>',
  clusters: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', employees: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',
  costs: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/>', audit: '<path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/><path d="m9 12 2 2 4-4"/>',
  explorer: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>', connect: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  reports: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>' };
const svgI = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || ''}</svg>`;

/* ---------------- settings (config.js defaults, overridable on the Connect page; kept in this browser only) ---------------- */
const CFG = () => { let o = {}; try { o = JSON.parse(localStorage.getItem('cpv.cfg') || '{}'); } catch (_) {} return { ...(window.CPV_CONFIG || {}), ...o }; };
const saveCfg = o => { try { localStorage.setItem('cpv.cfg', JSON.stringify(o)); } catch (_) {} };

/* ---------------- Google sign-in, read-only scope ---------------- */
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly'; // Google itself blocks any write with this scope
let token = null, tokenExp = 0, tokenClient = null, tokenWait = null;
const signedIn = () => token && Date.now() < tokenExp - 60000;
function getToken() {
  if (signedIn()) return Promise.resolve(token);
  const id = CFG().googleClientId;
  if (!id) return Promise.reject({ code: 'no_client' });
  if (!window.google || !google.accounts || !google.accounts.oauth2) return Promise.reject({ code: 'no_gis' });
  if (!tokenClient || tokenClient._id !== id) {
    tokenClient = google.accounts.oauth2.initTokenClient({ client_id: id, scope: SCOPE, callback: r => {
      if (r.error) { tokenWait && tokenWait.rej({ code: 'auth_failed', message: r.error }); }
      else if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) tokenWait && tokenWait.rej({ code: 'auth_failed', message: 'Sheets read access was not granted' });
      else { token = r.access_token; tokenExp = Date.now() + (+r.expires_in || 3600) * 1000; S.ui.everSigned = true; S.ui.authErr = ''; tokenWait && tokenWait.res(token); }
      tokenWait = null; render();
    }, error_callback: e => { tokenWait && tokenWait.rej({ code: 'auth_failed', message: e.type === 'popup_closed' ? 'Sign-in window was closed' : e.type === 'popup_failed_to_open' ? 'Browser blocked the sign-in pop-up — click Sign in with Google' : e.type }); tokenWait = null; } });
    tokenClient._id = id;
  }
  return new Promise((res, rej) => { tokenWait = { res, rej }; tokenClient.requestAccessToken({ prompt: token ? '' : 'consent' }); });
}
function signOut() { if (token && window.google) google.accounts.oauth2.revoke(token, () => {}); token = null; tokenExp = 0; S.ui.everSigned = false; render(); }

const ERRTXT = {
  no_client: 'Add your Google OAuth Client ID under Settings on the Connect page (see README step 2).',
  no_gis: 'Google sign-in script did not load — check your internet / ad-blocker and reload.',
  auth_failed: 'Google sign-in failed.',
  needs_reauth: 'Your Google sign-in expired — click “Sign in with Google”, then Refresh.',
  forbidden: 'This Google account cannot open that sheet (or the Sheets API is not enabled in your Google Cloud project).',
  not_found: 'Sheet not found — check the link.',
};
const errMsg = e => (e && ERRTXT[e.code] ? ERRTXT[e.code] + (e.message && e.code === 'auth_failed' ? ' (' + e.message + ')' : '') : (e && e.message) || String(e));

const CACHE = new Map();
async function gfetch(url, refresh) {
  if (!refresh && CACHE.has(url) && Date.now() - CACHE.get(url).t < 6e5) return CACHE.get(url).v;
  const tok = await getToken();
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + tok } });
    if (r.ok) { const v = await r.json(); CACHE.set(url, { t: Date.now(), v }); return v; }
    if (r.status === 401) { token = null; throw { code: 'needs_reauth' }; }
    if (r.status === 403) throw { code: 'forbidden', message: (await r.text()).slice(0, 200) };
    if (r.status === 404) throw { code: 'not_found' };
    if ((r.status === 429 || r.status >= 500) && attempt < 3) { await new Promise(res => setTimeout(res, 1500 * (attempt + 1) + Math.random() * 800)); continue; }
    throw { code: 'http_' + r.status, message: 'Google Sheets API error ' + r.status + ': ' + (await r.text()).slice(0, 200) };
  }
}
// Same two read operations as before: get_spreadsheet and get_values (GET requests only — nothing can be written)
async function sheets(tool, input, refresh) {
  const base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(input.spreadsheetId);
  if (tool === 'get_values') return gfetch(base + '/values/' + encodeURIComponent(input.range) + '?valueRenderOption=FORMATTED_VALUE', refresh);
  if (tool === 'get_spreadsheet') {
    const p = new URLSearchParams(); if (input.fields) p.set('fields', input.fields.join(','));
    if (input.includeGridData) p.set('includeGridData', 'true'); (input.ranges || []).forEach(r => p.append('ranges', r));
    return gfetch(base + '?' + p.toString(), refresh);
  }
  throw new Error('Unsupported read: ' + tool);
}
const q = t => "'" + String(t).replace(/'/g, "''") + "'";
async function values(sid, range, refresh) { const p = await sheets('get_values', { spreadsheetId: sid, range }, refresh); return p.values || []; }
async function valuesChunked(sid, tab, lastCol, startRow, endRow, refresh, chunk = 0) {
  if (!chunk) {
    try { return await values(sid, `${q(tab)}!A${startRow}:${lastCol}${endRow}`, refresh); }
    catch (e) { if (!e || e.code !== 'response_too_large') throw e; chunk = 4000; }
  }
  const out = [];
  for (let r = startRow; r <= endRow; r += chunk) {
    const part = await values(sid, `${q(tab)}!A${r}:${lastCol}${Math.min(endRow, r + chunk - 1)}`, refresh);
    while (part.length < Math.min(chunk, endRow - r + 1) && r + chunk <= endRow) part.push([]);
    out.push(...part);
  }
  return out;
}
async function pool(tasks, n = 4) { const res = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < tasks.length) { const k = i++; res[k] = await tasks[k](); } })); return res; }

/* ---------------- registry (which monthly workbooks are connected) ---------------- */
const sidOf = url => { const m = String(url).match(/\/d\/([a-zA-Z0-9_-]{20,})/); return m ? m[1] : (/^[a-zA-Z0-9_-]{25,}$/.test(String(url).trim()) ? String(url).trim() : null); };
function lsGet() { try { return JSON.parse(localStorage.getItem('cpv.months') || '[]'); } catch (_) { return []; } }
function lsSet() { try { localStorage.setItem('cpv.months', JSON.stringify(S.months.map(({ id, url, label }) => ({ id, url, label })))); } catch (_) {} }
async function regLoad() { for (const r of lsGet()) if (!S.months.find(m => m.id === r.id)) S.months.push({ id: r.id, url: r.url, label: r.label || '', status: 'idle' }); }
const regSave = () => lsSet(), regDel = () => lsSet();

/* ---------------- load one workbook (read-only) ---------------- */
const TABS = { cpv: /^cpv\s*-\s*b2c\s*actuals/i, b2b: /^cpv\s*-\s*b2b/i, maps: /^_cpv_maps$/i, vav: /^visits analysis view/i, daily: /^sh_daily_view_total/i, master: /^all sh mastersheet$/i,
  transfers: /^_salary_transfer_adj$/i, visitmap: /^_b2b_visitmap$/i, hist: /^historical cpv$/i, dump: /^visits dump$/i };
async function loadMonth(m, refresh) {
  m.status = 'loading'; m.error = ''; m.progress = 'Reading workbook structure…'; render();
  try {
    const meta = await sheets('get_spreadsheet', { spreadsheetId: m.id, fields: ['properties.title', 'sheets.properties.sheetId', 'sheets.properties.title', 'sheets.properties.gridProperties', 'sheets.properties.hidden'] }, refresh);
    const tabs = (meta.sheets || []).map(s => ({ title: s.properties.title, hidden: !!s.properties.hidden, rows: (s.properties.gridProperties || {}).rowCount || 0, cols: (s.properties.gridProperties || {}).columnCount || 0 }));
    const find = re => tabs.find(t => re.test(t.title.trim()));
    const T = {}; for (const k in TABS) T[k] = find(TABS[k]);
    if (!T.cpv) T.cpv = tabs.find(t => /cpv/i.test(t.title) && /b2c/i.test(t.title));
    if (!T.cpv) throw { message: 'No "CPV - B2C Actuals" tab found in "' + (meta.properties || {}).title + '". Tabs: ' + tabs.map(t => t.title).join(', ') };
    const L = t => E.colLetter(Math.max(0, t.cols - 1));
    const jobs = [['cpv', T.cpv, L(T.cpv)], ['transfers', T.transfers, 'H'], ['maps', T.maps, 'P'], ['vav', T.vav, T.vav && L(T.vav)], ['daily', T.daily, T.daily && L(T.daily)],
      ['master', T.master, 'X'], ['visitmap', T.visitmap, 'A'], ['hist', T.hist, 'Z'], ['b2b', T.b2b, T.b2b && L(T.b2b)]].filter(j => j[1]);
    const vals = {}; let done = 0;
    await pool(jobs.map(([k, t, col]) => async () => {
      vals[k] = await valuesChunked(m.id, t.title, col, 1, k === 'maps' ? 150 : t.rows, refresh);
      m.progress = 'Read ' + (++done) + ' of ' + jobs.length + ' tabs (' + t.title + ')'; renderStatusOnly(m);
    }));
    m.progress = 'Scanning other tabs for errors…'; renderStatusOnly(m);
    const used = new Set(jobs.map(j => j[1].title));
    const others = tabs.filter(t => !used.has(t.title));
    const heads = {};
    await pool(others.map(t => async () => { try { heads[t.title] = await values(m.id, `${q(t.title)}!A1:${E.colLetter(Math.min(Math.max(t.cols, 1), 60) - 1)}8`, refresh); } catch (_) { heads[t.title] = []; } }));
    const model = E.buildModel({ title: (meta.properties || {}).title, spreadsheetId: m.id, tabs, values: vals });
    // formulas of the cluster rows (to spot typed-in numbers and hard-coded constants)
    let formulas = null;
    if (model.cpv.headerRow >= 0 && model.clusters.length) {
      try {
        const r0 = model.cpv.headerRow + 2, r1 = r0 + model.clusters.length - 1;
        const g = await sheets('get_spreadsheet', { spreadsheetId: m.id, includeGridData: true, ranges: [`${q(T.cpv.title)}!A${r0}:${L(T.cpv)}${r1}`], fields: ['sheets.data.rowData.values.userEnteredValue'] }, refresh);
        const rd = (((g.sheets || [])[0] || {}).data || [])[0] || {};
        formulas = (rd.rowData || []).map(r => (r.values || []).map(c => { const u = c.userEnteredValue || {}; return u.formulaValue != null ? u.formulaValue : u.numberValue != null ? u.numberValue : u.stringValue != null ? u.stringValue : null; }));
      } catch (_) { model.warnings.push('Could not read formulas of the CPV tab; hard-coded-input checks skipped.'); }
    }
    const placeholderTabs = [];
    for (const [title, rows] of Object.entries({ ...heads, ...(T.b2b ? { [T.b2b.title]: vals.b2b } : {}) })) {
      const cells = (rows || []).flat().filter(x => x !== '' && x != null);
      if (cells.length <= 2 && !/->\s*$/.test(title)) placeholderTabs.push({ title, text: cells.join(' ').slice(0, 160) || '(empty)' });
    }
    m.extras = { allRanges: { ...Object.fromEntries(jobs.map(([k, t]) => [t.title, vals[k]])), ...heads }, formulas, placeholderTabs, T };
    m.model = model; m.label = model.month ? model.month.label : model.title;
    m.audit = E.audit(model, m.extras);
    m.status = 'ready'; m.loadedAt = Date.now(); m.progress = '';
    regSave(m);
  } catch (e) { m.status = 'error'; m.error = errMsg(e); }
  pickDefaults(); render();
}
async function deepDump(m) {
  const t = m.extras && m.extras.T.dump; if (!t) return;
  m.dumpStatus = 'Reading Visits dump (' + nF(t.rows) + ' rows)…'; render();
  try { const rows = await valuesChunked(m.id, t.title, 'O', 1, t.rows, false, 6000); m.extras.dump = E.dumpCheck(rows); m.audit = E.audit(m.model, m.extras); m.dumpStatus = ''; }
  catch (e) { m.dumpStatus = 'Deep check failed: ' + errMsg(e); }
  render();
}
const ordKey = m => m.model && m.model.month ? m.model.month.year * 12 + m.model.month.month : 0;
const ready = () => S.months.filter(m => m.status === 'ready').sort((a, b) => ordKey(a) - ordKey(b));
function pickDefaults() {
  const r = ready();
  if (!r.length) return;
  if (!r.find(m => m.id === S.cur)) S.cur = r[r.length - 1].id;
  const ci = r.findIndex(m => m.id === S.cur);
  if (S.base === S.cur || (S.base && !r.find(m => m.id === S.base))) S.base = null;
  if (!S.base && ci > 0) S.base = r[ci - 1].id;
}
const cur = () => S.months.find(m => m.id === S.cur && m.status === 'ready');
const base = () => S.months.find(m => m.id === S.base && m.status === 'ready');

/* ---------------- small charts ---------------- */
function bars(items, { max, fmt = cpvF, marker, mint } = {}) {
  const mx = max || Math.max(1, ...items.map(i => Math.abs(n0(i.value))), ...items.map(i => n0(i.marker)));
  return '<div class="bars">' + items.map(i => `<div class="b"><span title="${esc(i.label)}">${esc(i.label)}</span><span class="t"><span class="f${mint || i.mint ? ' m' : ''}" style="width:${Math.max(0, Math.min(100, 100 * Math.abs(n0(i.value)) / mx)).toFixed(1)}%"></span>${i.marker != null ? `<span class="mk" title="${esc(i.markerLabel || '')}" style="left:${Math.min(100, 100 * i.marker / mx).toFixed(1)}%"></span>` : ''}</span><span class="v">${fmt(i.value)}</span></div>`).join('') + '</div>';
}
function waterfall(steps) { // steps: [{label, value, total?}]
  let run = 0; const pts = steps.map(s => { if (s.total) { const r = { ...s, from: 0, to: s.value }; run = s.value; return r; } const r = { ...s, from: run, to: run + s.value }; run += s.value; return r; });
  const lo = Math.min(...pts.map(p => Math.min(p.from, p.to))), hi = Math.max(...pts.map(p => Math.max(p.from, p.to)));
  const lo2 = Math.max(0, lo - (hi - lo) * 0.25), span = hi - lo2 || 1, x = v => 100 * (v - lo2) / span;
  return '<div class="bars wf">' + pts.map(p => { const a = x(Math.min(p.from, p.to)), b = x(Math.max(p.from, p.to)); const col = p.total ? 'var(--brand-2)' : p.value > 0 ? 'var(--bad)' : 'var(--good)';
    return `<div class="b"><span>${esc(p.label)}</span><span class="t" style="background:none"><span style="position:absolute;left:${a.toFixed(1)}%;width:${Math.max(0.6, b - a).toFixed(1)}%;top:0;bottom:0;background:${col};border-radius:3px"></span></span><span class="v">${p.total ? cpvF(p.value) : sgn(p.value, v => '₹' + v.toFixed(1))}</span></div>`; }).join('') + '</div>';
}
const charts = [];
function lineChart(id, series, { fmt = cpvF, h = 220 } = {}) { charts.push({ id, series, fmt, h }); return `<svg id="${id}" width="100%" height="${h}" role="img" aria-label="line chart"></svg>`; }
function drawCharts() {
  for (const c of charts.splice(0)) {
    const svg = document.getElementById(c.id); if (!svg) continue;
    const draw = () => {
      const W = svg.clientWidth || 600, H = c.h, P = { l: 44, r: 12, t: 12, b: 26 };
      const all = c.series.flatMap(s => s.points.map(p => p.value)).filter(v => v != null && isFinite(v));
      if (!all.length) { svg.innerHTML = '<text x="10" y="20">No data</text>'; return; }
      const n = Math.max(...c.series.map(s => s.points.length)); let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.12 || hi * 0.1 || 1; lo = Math.max(0, lo - pad); hi += pad;
      const X = i => P.l + (W - P.l - P.r) * (n <= 1 ? 0.5 : i / (n - 1)), Y = v => P.t + (H - P.t - P.b) * (1 - (v - lo) / (hi - lo));
      let g = '';
      for (let k = 0; k <= 3; k++) { const v = lo + (hi - lo) * k / 3; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="4" y="${Y(v) + 4}">${esc(c.fmt(v))}</text>`; }
      const labels = c.series[0].points.map(p => p.label); const every = Math.ceil(labels.length / Math.max(2, Math.floor((W - 60) / 56)));
      labels.forEach((l, i) => { if (i % every === 0 || i === labels.length - 1) g += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>`; });
      for (const s of c.series) {
        const pts = s.points.map((p, i) => p.value == null ? null : [X(i), Y(p.value)]);
        let d = ''; pts.forEach((p, i) => { if (p) d += (d && pts[i - 1] ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); });
        g += `<path d="${d}" fill="none" stroke="${s.color || 'var(--accent)'}" stroke-width="${s.width || 2.4}" ${s.dash ? 'stroke-dasharray="5 4"' : ''}/>`;
        pts.forEach((p, i) => { if (p && (s.dots || i === pts.length - 1)) g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.2" fill="${s.color || 'var(--accent)'}"><title>${esc(s.points[i].label + ': ' + c.fmt(s.points[i].value))}</title></circle>`; });
      }
      svg.innerHTML = g;
    };
    draw(); const ro = new ResizeObserver(draw); ro.observe(svg);
  }
}
function table(id, cols, rows, { stack = true, cls = '' } = {}) {
  const st = S.sort[id];
  if (st) { const c = cols.find(c => c.k === st.k); if (c) rows = rows.slice().sort((a, b) => { const va = c.sv ? c.sv(a) : a[c.k], vb = c.sv ? c.sv(b) : b[c.k]; return (va == null) - (vb == null) || (typeof va === 'string' ? String(va).localeCompare(vb) : (va - vb)) * st.d; }); }
  return `<div class="scroll"><table class="${stack ? 'stack' : ''} ${cls}" data-tbl="${id}"><thead><tr>${cols.map(c => `<th class="${c.l ? 'l' : ''}" data-sort="${c.k}">${esc(c.h)}${st && st.k === c.k ? (st.d > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c.l ? 'l' : ''}">${c.f ? c.f(r) : esc(r[c.k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const csv = (cols, rows) => [cols.map(c => c.h).join(','), ...rows.map(r => cols.map(c => { const v = c.raw ? c.raw(r) : r[c.k]; const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','))].join('\n');
const COPY = {};

/* ---------------- pages ---------------- */
function needData() {
  const loading = S.months.find(m => m.status === 'loading');
  return `<div class="empty"><h2>${loading ? 'Reading ' + esc(loading.label || 'workbook') + '…' : 'Connect a monthly CPV workbook'}</h2><p class="muted">${loading ? esc(loading.progress || '') : 'Sign in with Google and paste the Sheet link on the Connect page. The app only reads.'}</p>${loading ? '' : '<p><a href="#connect"><button class="pri">Connect a sheet</button></a></p>'}</div>`;
}
function monthTag(m) { const md = m.model; return md.closed ? md.month.label + ' (closed)' : md.month.label + ' MTD to day ' + md.daysElapsed + ' of ' + md.daysInMonth; }
function histPoints(md) {
  const pts = [];
  const tot = md.hist && (md.hist.series.Total || md.hist.series.total);
  if (tot) for (const p of tot) if (/^pm/i.test(p.kind) && p.value != null) pts.push({ label: p.month.replace(/\s*\(.*\)/, '').slice(0, 3), value: p.value, src: 'Historical CPV' });
  for (const m of ready()) { const lbl = m.model.month.label.slice(0, 3); const v = m.model.sheetTotal && m.model.sheetTotal.cpvHeadline != null ? m.model.sheetTotal.cpvHeadline : m.model.total.calc.headline; const i = pts.findIndex(p => p.label === lbl); if (i >= 0) pts[i] = { label: lbl, value: v, src: 'workbook' }; else pts.push({ label: lbl, value: v, src: 'workbook' }); }
  return pts;
}

const P = {};
P.overview = () => {
  const m = cur(); if (!m) return needData();
  const md = m.model, T = md.total, B = base();
  const head = md.sheetTotal && md.sheetTotal.cpvHeadline != null ? md.sheetTotal.cpvHeadline : T.calc.headline;
  let delta = '';
  if (B) { const r = E.compare(B.model, md); delta = `${sgn(r.delta)} (${pctF(r.pct)}) vs ${esc(B.label)}: cost effect ${sgn(r.costEffect)}, visit-volume effect ${sgn(r.volumeEffect)}.`; }
  else { const hp = histPoints(md).filter(p => p.src === 'Historical CPV'); if (hp.length) { const last = hp[hp.length - 1]; delta = `${sgn(head - last.value)} vs ${esc(last.label)} (₹${Math.round(last.value)}, Historical CPV tab). Add the previous month’s workbook for a full root-cause breakdown.`; } }
  const cl = md.clusters.filter(c => c.hv > 0 && c.calc.headline != null).sort((a, b) => b.calc.headline - a.calc.headline);
  const high = m.audit.filter(a => a.severity === 'high').length;
  const trend = histPoints(md);
  return `<div class="hero"><div class="field"><div><p class="small">CPV — NHC + PM + Assure · ${esc(monthTag(m))}</p><div class="big">${cpvF(head)}</div></div>
    <p>${delta || 'Recomputed from the sheet: ' + inr(T.costPMA) + ' ÷ ' + nF(T.hv) + ' PM + MAAS visits = ₹' + T.calc.headline.toFixed(1) + '.'}</p>
    <p class="small">Sheet total row ₹${md.sheetTotal && md.sheetTotal.cpvHeadline != null ? md.sheetTotal.cpvHeadline : '–'} · recomputed ₹${T.calc.headline.toFixed(1)} · data through ${md.dataThrough ? md.dataThrough.toDateString().slice(4) : '–'}</p></div>
    <div class="chart"><h3>Cluster CPV, after salary transfers</h3><p class="small muted">Red tick = before transfers. Clusters with no PM/MAAS visits are left out.</p>${bars(cl.slice(0, 14).map(c => ({ label: c.cluster, value: c.calc.headline, marker: c.calc.headlineBefore, markerLabel: 'Before transfer ' + cpvF(c.calc.headlineBefore) })))}${cl.length > 14 ? '<p class="small"><a href="#cpv">All ' + cl.length + ' clusters →</a></p>' : ''}</div></div>
  <div class="kpis">${[['Blended B2C CPV', cpvF(md.sheetTotal && md.sheetTotal.cpvBlended || T.calc.blended), 'All B2C cost ÷ total visits'], ['B2B CPV', cpvF(T.calc.b2b), inrS(T.b2bCost) + ' ÷ ' + nF(T.b2bVisits) + ' visits'], ['PM + Assure cost', inrS(T.costPMA), 'after transfers, MTD'], ['PM + MAAS visits', nF(T.hv), nF(T.totalVisits) + ' total B2C'], ['Active B2C SHs', nF(T.shs), nF(T.training) + ' in training'], ['New-hire CPV', cpvF(T.calc.nhcCPV), inrS(T.nhc) + ' NHC'], ['Audit', high + ' high', m.audit.length + ' findings']].map(k => `<div class="kpi"><small>${k[0]}</small><b>${k[1]}</b><small>${esc(k[2])}</small></div>`).join('')}</div>
  <section class="page"><div class="grid2"><div><h3>Headline CPV by month</h3><p class="small muted">Apr–Oct from the Historical CPV tab (PM / PM + NHC); later months from connected workbooks.</p>${lineChart('trend', [{ points: trend, dots: true }])}</div>
  <div><h3>Top findings</h3>${m.audit.slice(0, 5).map(issueHTML).join('') || '<p class="muted">No issues found.</p>'}<p><a href="#audit">Full audit →</a></p></div></div>
  <h3 style="margin-top:28px">Ask the data</h3><div class="chips">${['Why did CPV change vs last month?', 'Which cluster contributed most to the change?', 'Delhi CPV high kyun hai?', 'What daily visits do we need to finish the month at ₹200?', 'Which SHs have salary but no visits?'].map(s => `<button data-ask="${esc(s)}">${esc(s)}</button>`).join('')}</div></section>`;
};

P.connect = () => {
  const rows = S.months.map(m => `<div class="card" style="margin:10px 0"><div class="row" style="justify-content:space-between;margin:0"><div><b>${esc(m.label || 'Workbook')}</b> <span class="small muted">${esc(m.model ? m.model.title : m.id)}</span><br>
    <span class="small ${m.status === 'error' ? 'bad' : 'muted'}" id="st-${esc(m.id)}">${m.status === 'ready' ? 'Ready · read ' + new Date(m.loadedAt).toLocaleTimeString() + ' · ' + m.model.clusters.length + ' clusters · ' + m.model.tabs.length + ' tabs' : m.status === 'loading' ? esc(m.progress) : m.status === 'error' ? esc(m.error) : 'Not loaded yet'}</span></div>
    <div class="row" style="margin:0"><button class="sm" data-act="load" data-id="${esc(m.id)}" ${m.status === 'loading' ? 'disabled' : ''}>${m.status === 'ready' ? 'Refresh' : 'Load'}</button><a class="small" href="${esc(m.url)}" target="_blank" rel="noopener">Open sheet</a><button class="sm" data-act="remove" data-id="${esc(m.id)}">Remove</button></div></div>
    ${m.model && m.model.warnings.length ? `<div class="note"><b>Structure warnings</b><br>${m.model.warnings.map(esc).join('<br>')}</div>` : ''}${structDiff(m)}</div>`).join('');
  const c = CFG();
  return `<section class="page"><h2>Connect monthly workbooks</h2>
  <div class="row"><button class="${signedIn() ? '' : 'pri'}" data-act="signin">${signedIn() ? 'Signed in with Google ✓ — load all' : 'Sign in with Google (read-only)'}</button>${signedIn() ? '<button class="sm" data-act="signout">Sign out</button>' : ''}</div>
  ${S.ui.authErr ? '<p class="bad">' + esc(S.ui.authErr) + '</p>' : ''}<p class="muted">The app asks Google only for <b>read-only</b> Sheets access (<code>spreadsheets.readonly</code>), so Google itself blocks any edit. It cannot change data, formulas, tabs, Apps Script or triggers. Data stays in your browser; links are saved on this device only.</p>
  <form id="addForm" class="row"><input id="url" style="flex:1;min-width:260px" placeholder="https://docs.google.com/spreadsheets/d/…" value="${S.months.length ? '' : DEFAULT_URL}" aria-label="Google Sheet URL"><button class="pri">Connect read-only</button></form>
  <p class="small muted">Add October and November workbooks too: month-on-month root cause needs at least two months. Columns are matched by header text, so a new month works without code changes; missing or renamed columns are listed below each workbook.</p>
  ${rows || ''}
  <details style="margin-top:28px" ${c.googleClientId ? '' : 'open'}><summary><b>Settings</b> <span class="small muted">(saved in this browser only)</span></summary>
  <form id="cfgForm" style="display:grid;gap:10px;max-width:640px;margin-top:12px">
  <label>Google OAuth Client ID<input name="googleClientId" value="${esc(c.googleClientId || '')}" placeholder="1234…apps.googleusercontent.com" style="width:100%"></label>
  <div><button class="pri">Save settings</button></div></form></details></section>`;
};
function structDiff(m) {
  if (!m.model) return '';
  const others = ready().filter(o => o.id !== m.id); if (!others.length) return '';
  const mine = new Set((m.model.input.values.cpv[m.model.cpv.headerRow] || []).map(E.norm).filter(Boolean));
  const o = others[others.length - 1]; const theirs = new Set((o.model.input.values.cpv[o.model.cpv.headerRow] || []).map(E.norm).filter(Boolean));
  const add = [...mine].filter(x => !theirs.has(x)), rem = [...theirs].filter(x => !mine.has(x));
  if (!add.length && !rem.length) return '';
  return `<div class="note small"><b>CPV tab layout differs from ${esc(o.label)}</b><br>${add.length ? 'Only here: ' + add.map(esc).join(', ') + '<br>' : ''}${rem.length ? 'Only in ' + esc(o.label) + ': ' + rem.map(esc).join(', ') : ''}</div>`;
}

P.explorer = () => {
  const m = cur(); if (!m) return needData();
  const used = Object.fromEntries(Object.entries(m.extras.T).filter(([, t]) => t).map(([k, t]) => [t.title, k]));
  const cols = [{ k: 'title', h: 'Tab', l: 1, f: t => esc(t.title) + (t.hidden ? ' <span class="pill sev-low">hidden</span>' : '') }, { k: 'rows', h: 'Rows', f: t => nF(t.rows) }, { k: 'cols', h: 'Cols', f: t => nF(t.cols) }, { k: 'use', h: 'Used for', l: 1, f: t => esc(used[t.title] || '') }, { k: 'p', h: '', f: t => `<button class="sm" data-act="preview" data-tab="${esc(t.title)}">Preview</button>` }];
  const pv = S.ui.preview && S.ui.preview.id === m.id ? S.ui.preview : null;
  const dict = E.dictionary(m.model);
  return `<section class="page"><h2>Data explorer</h2><p class="muted">${esc(m.model.title)} · ${m.model.tabs.length} tabs</p>${table('tabs', cols, m.model.tabs)}
  ${pv ? `<h3 style="margin-top:24px">${esc(pv.tab)} — first ${pv.rows.length} rows</h3>${pv.err ? '<p class="bad">' + esc(pv.err) + '</p>' : `<div class="scroll" style="max-height:480px;overflow:auto"><table><tbody>${pv.rows.map((r, i) => `<tr><td class="l muted">${i + 1}</td>${r.map(c => `<td class="l">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}` : ''}
  <h3 style="margin-top:28px">Data dictionary — CPV - B2C Actuals</h3><p class="small muted">How each column is used. Meanings come from the formulas read on connection; confirm any marked missing.</p>
  ${table('dict', [{ k: 'label', h: 'Field', l: 1 }, { k: 'column', h: 'Column' }, { k: 'header', h: 'Header in sheet', l: 1 }, { k: 'meaning', h: 'Meaning / formula', l: 1 }], dict)}</section>`;
};

const cpvCols = [{ k: 'owner', h: 'Owner', l: 1 }, { k: 'cluster', h: 'Cluster', l: 1 }, { k: 'hv', h: 'PM+MAAS visits', f: c => nF(c.hv) },
  { k: 'costPMA', h: 'Cost after transfer', f: c => inr(c.costPMA), raw: c => Math.round(n0(c.costPMA)) }, { k: 'h', h: 'CPV after', sv: c => c.calc.headline, f: c => '<b>' + cpvF(c.calc.headline) + '</b>', raw: c => c.calc.headline && c.calc.headline.toFixed(2) },
  { k: 'hb', h: 'CPV before transfer', sv: c => c.calc.headlineBefore, f: c => cpvF(c.calc.headlineBefore), raw: c => c.calc.headlineBefore && c.calc.headlineBefore.toFixed(2) },
  { k: 'transferNet', h: 'Net transfer', f: c => c.transferNet ? sgn(c.transferNet, inr) : '–' }, { k: 'n', h: 'NHC CPV', sv: c => c.calc.nhcCPV, f: c => cpvF(c.calc.nhcCPV) },
  { k: 'bl', h: 'Blended CPV', sv: c => c.calc.blended, f: c => cpvF(c.calc.blended), raw: c => c.calc.blended && c.calc.blended.toFixed(2) }, { k: 'totalVisits', h: 'All B2C visits', f: c => nF(c.totalVisits) },
  { k: 'cpvHeadline', h: 'Sheet CPV', f: c => c.cpvHeadline == null ? '–' : cpvF(c.cpvHeadline) }];
P.cpv = () => {
  const m = cur(); if (!m) return needData();
  const md = m.model, T = md.total;
  const owners = [...new Set(md.clusters.map(c => c.owner).filter(Boolean))];
  const list = md.clusters.filter(c => !S.ui.owner || c.owner === S.ui.owner);
  COPY.cpv = csv(cpvCols, list);
  const comp = E.components(T, 'headline').map(([l, , v]) => ({ label: l, value: n0(v) / T.hv })).filter(x => Math.abs(x.value) > 0.05);
  return `<section class="page"><h2>CPV — B2C</h2>
  <div class="note">Headline = <b>Cost B2C (PM + Assure) after salary transfers ÷ (PM visits + MAAS visits)</b>, the sheet’s “CPV -- NHC + PM + Assure”. Before-transfer CPV removes the amounts in <i>_Salary_Transfer_Adj</i>. Blended = all B2C cost ÷ all B2C visits. Source: CPV - B2C Actuals, ${esc(monthTag(m))}.</div>
  <div class="kpis" style="margin-bottom:18px">${[['Headline (recomputed)', cpvF(T.calc.headline)], ['Before transfers', cpvF(T.calc.headlineBefore)], ['Excl. new-hire cost', cpvF(T.calc.exNHC)], ['Blended B2C', cpvF(T.calc.blended)]].map(k => `<div class="kpi"><small>${k[0]}</small><b>${k[1]}</b></div>`).join('')}</div>
  <div class="row"><label for="owner" class="muted">Cluster owner</label><select id="owner" data-ui="owner"><option value="">All</option>${owners.map(o => `<option ${o === S.ui.owner ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select><button class="sm" data-copy="cpv">Copy CSV</button></div>
  ${table('cpvT', cpvCols, list)}
  <h3 style="margin-top:28px">Where each rupee of headline CPV goes (all clusters)</h3>${bars(comp, { fmt: v => '₹' + v.toFixed(1) })}</section>`;
};

P.b2b = () => {
  const m = cur(); if (!m) return needData();
  const md = m.model, list = md.clusters.filter(c => n0(c.b2bCost) || c.b2bVisits);
  const cols = [{ k: 'cluster', h: 'Cluster', l: 1 }, { k: 'b2bCost', h: 'B2B cost', f: c => inr(c.b2bCost) }, { k: 'b2bVisits', h: 'B2B visits', f: c => nF(c.b2bVisits) }, { k: 'b', h: 'B2B CPV', sv: c => c.calc.b2b, f: c => '<b>' + cpvF(c.calc.b2b) + '</b>' }, { k: 'cpvB2B', h: 'Sheet B2B CPV', f: c => cpvF(c.cpvB2B) }, { k: 'reimbB2B', h: 'of which reimbursement', f: c => inr(c.reimbB2B) }];
  const T = md.total;
  return `<section class="page"><h2>B2B — cost per visit</h2>
  <div class="note">B2B CPV = <b>B2B Cost</b> (CPV - B2C Actuals: salary + toolkit of B2B SHs + B2B reimbursement) ÷ <b>B2B visits</b> counted per cluster in <i>_B2B_VisitMap</i>. ${md.input.values.b2b && md.input.values.b2b.flat().filter(Boolean).length <= 2 ? 'The <i>CPV - B2B Actuals</i> tab is a placeholder this month, so these figures come from the B2C tab.' : ''}</div>
  <div class="kpis" style="margin-bottom:18px"><div class="kpi"><small>B2B CPV</small><b>${cpvF(T.calc.b2b)}</b></div><div class="kpi"><small>B2B cost</small><b>${inrS(T.b2bCost)}</b></div><div class="kpi"><small>B2B visits</small><b>${nF(T.b2bVisits)}</b></div><div class="kpi"><small>Clusters with B2B cost but no B2B visits</small><b>${list.filter(c => n0(c.b2bCost) > 0 && !c.b2bVisits).length}</b></div></div>
  ${table('b2bT', cols, list)}
  ${bars(list.filter(c => c.calc.b2b != null).sort((a, b) => b.calc.b2b - a.calc.b2b).map(c => ({ label: c.cluster, value: c.calc.b2b })))}</section>`;
};

P.clusters = () => {
  const m = cur(); if (!m) return needData();
  const md = m.model;
  const sel = S.ui.cluster && md.clusters.find(c => c.cluster === S.ui.cluster) || md.clusters.filter(c => c.hv).sort((a, b) => b.calc.headline - a.calc.headline)[0];
  S.ui.cluster = sel && sel.cluster;
  const c = sel;
  const comps = E.components(c, 'headline').filter(x => n0(x[2]));
  const emps = E.employeeView(md, c.cluster);
  const series = md.daily ? (() => { const s = md.daily.totals.map((_, i) => emps.reduce((t, e) => t + n0(e.days[i]), 0)); return s.slice(0, md.daysElapsed).map((v, i) => ({ label: String(i + 1), value: v })); })() : [];
  const pr = c.prod || {};
  const tin = md.transfers.filter(t => t.to === c.cluster && t.amount), tout = md.transfers.filter(t => t.from === c.cluster && t.amount);
  const mp = md.clusters.map(x => ({ ...x, ...(x.prod || {}) }));
  const mpCols = [{ k: 'cluster', h: 'Cluster', l: 1 }, { k: 'activeSH', h: 'Active SH', f: x => nF(x.activeSH) }, { k: 'shRequired', h: 'SH required', f: x => nF(x.shRequired) }, { k: 'buffer', h: 'Buffer SH', f: x => x.buffer == null ? '–' : `<span class="${x.buffer > 2 ? 'warn' : x.buffer < 0 ? 'bad' : ''}">${nF(x.buffer)}</span>` },
    { k: 'vdayPM', h: 'Visits / man-day PM', f: x => nF(x.vdayPM, 2) }, { k: 'pmDue', h: 'PM due', f: x => nF(x.pmDue) }, { k: 'pmDone', h: 'PM done', f: x => nF(x.pmDone) }, { k: 'pctPM', h: '% PM done', f: x => x.pctPM == null ? '–' : (x.pctPM * 100).toFixed(1) + '%' }, { k: 'training', h: 'In training', f: x => nF(x.training) }, { k: 'newSH', h: 'New SH', f: x => nF(x.newSH) }];
  return `<section class="page"><h2>Clusters & manpower</h2>
  <div class="row"><label for="clSel" class="muted">Cluster</label><select id="clSel" data-ui="cluster">${md.clusters.map(x => `<option ${x.cluster === c.cluster ? 'selected' : ''}>${esc(x.cluster)}</option>`).join('')}</select><button class="sm" data-ask="Explain ${esc(c.cluster)} CPV: what drives it, how it compares with other clusters${base() ? ' and with ' + esc(base().label) : ''}, and what management should consider.">Explain ${esc(c.cluster)}</button></div>
  <div class="kpis" style="margin-bottom:18px">${[['Headline CPV', cpvF(c.calc.headline), 'before transfer ' + cpvF(c.calc.headlineBefore)], ['PM + MAAS visits', nF(c.hv), nF(c.cmVisits) + ' CM'], ['Cost after transfer', inrS(c.costPMA), 'net transfer ' + sgn(c.transferNet, inr)], ['Active SH', nF(pr.activeSH != null ? pr.activeSH : c.shs), nF(c.training) + ' in training · ' + nF(c.newSH) + ' new'], ['Visits / man-day PM', nF(pr.vdayPM, 2), 'blended ' + nF(pr.vdayBlended, 2)], ['% PM done', pr.pctPM == null ? '–' : (pr.pctPM * 100).toFixed(1) + '%', nF(pr.pmDone) + ' of ' + nF(pr.pmDue) + ' due']].map(k => `<div class="kpi"><small>${k[0]}</small><b>${k[1]}</b><small>${esc(k[2])}</small></div>`).join('')}</div>
  <div class="grid2"><div><h3>Cost per visit by component</h3>${c.hv ? bars(comps.map(([l, , v]) => ({ label: l, value: n0(v) / c.hv })), { fmt: v => '₹' + v.toFixed(1) }) : '<p class="muted">No PM/MAAS visits: ' + inr(c.costPMA) + ' cost carried with no visits.</p>'}
    <p class="small muted">${comps.map(([l, , v]) => esc(l) + ' ' + inr(v)).join(' · ')}</p>
    ${tin.length || tout.length ? `<h3 style="margin-top:18px">Salary transfers</h3><p class="small">${tin.map(t => '+ ' + inr(t.amount) + ' from ' + esc(t.from) + ' (' + esc(t.name) + ')').concat(tout.map(t => '− ' + inr(t.amount) + ' to ' + esc(t.to) + ' (' + esc(t.name) + ')')).join('<br>')}</p>` : ''}</div>
  <div><h3>Daily visits by this cluster’s SHs</h3><p class="small muted">SH_Daily_View_Total(All): all ticket types, primary + secondary, own SHs only.</p>${series.length ? lineChart('clDaily', [{ points: series }], { fmt: v => nF(v) }) : '<p class="muted">No daily view.</p>'}
  <h3 style="margin-top:14px">SHs (${emps.length})</h3>${table('clEmp', [{ k: 'name', h: 'SH', l: 1 }, { k: 'total', h: 'Visits', f: e => nF(e.total) }, { k: 'activeDays', h: 'Active days', f: e => nF(e.activeDays) }, { k: 'perDay', h: 'Per day', f: e => nF(e.perDay, 1) }, { k: 'flags', h: 'Flags', l: 1, sv: e => e.flags.length, f: e => e.flags.map(f => `<span class="small warn">${esc(f)}</span>`).join('<br>') }], emps)}</div></div>
  <h3 style="margin-top:32px">Manpower & target vs achievement — all clusters</h3><p class="small muted">From Visits Analysis View. Buffer = active SH − SH required (sheet logic). Read alongside training, new joiners and days in month before calling a cluster over- or under-staffed.</p>
  ${table('mp', mpCols, mp)}</section>`;
};

P.employees = () => {
  const m = cur(); if (!m) return needData();
  const md = m.model;
  let list = E.employeeView(md, S.ui.empCluster || null);
  if (S.ui.flagged) list = list.filter(e => e.flags.length);
  const cols = [{ k: 'name', h: 'SH', l: 1 }, { k: 'cluster', h: 'Cluster', l: 1 }, { k: 'code', h: 'Code', l: 1 }, { k: 'status', h: 'Status', l: 1 }, { k: 'tenureDays', h: 'Tenure (d)', f: e => nF(e.tenureDays) },
    { k: 'pm', h: 'PM', f: e => nF(e.pm) }, { k: 'cm', h: 'CM', f: e => nF(e.cm) }, { k: 'total', h: 'Total', f: e => nF(e.total) }, { k: 'activeDays', h: 'Active days', f: e => nF(e.activeDays) },
    { k: 'perDay', h: 'Visits / day', f: e => nF(e.perDay, 1), raw: e => e.perDay && e.perDay.toFixed(2) }, { k: 'clusterMedianPerDay', h: 'Cluster median', f: e => nF(e.clusterMedianPerDay, 1) },
    { k: 'salaryMTD', h: 'Salary MTD', f: e => inr(e.salaryMTD) }, { k: 'salaryPerVisit', h: 'Salary / visit', f: e => cpvF(e.salaryPerVisit) },
    { k: 'flags', h: 'Flags', l: 1, sv: e => e.flags.length, f: e => e.flags.map(f => `<span class="small warn">${esc(f)}</span>`).join('<br>'), raw: e => e.flags.join('; ') }];
  COPY.emp = csv(cols, list);
  return `<section class="page"><h2>Employees</h2>
  <div class="note">Visits from SH_Daily_View_Total(All) (all ticket types incl. secondary); salary from All SH Mastersheet “Salary for actual days”, matched by name. Salary / visit covers salary only, not shared costs. A low-productivity flag needs ≥ 5 active days, is skipped for SHs under 15 days or in training, and compares with the cluster median.</div>
  <div class="row"><select data-ui="empCluster" aria-label="Cluster"><option value="">All clusters</option>${md.clusters.map(c => `<option ${c.cluster === S.ui.empCluster ? 'selected' : ''}>${esc(c.cluster)}</option>`).join('')}</select>
  <label class="row" style="margin:0"><input type="checkbox" data-ui="flagged" ${S.ui.flagged ? 'checked' : ''} style="min-height:auto;width:20px;height:20px"> Flagged only</label><span class="muted small">${list.length} SHs</span><button class="sm" data-copy="emp">Copy CSV</button></div>
  ${md.daily ? table('empT', cols, list.slice(0, 600)) : '<p class="muted">SH_Daily_View_Total(All) not found in this workbook.</p>'}${list.length > 600 ? '<p class="small muted">Showing 600; filter by cluster for the rest.</p>' : ''}</section>`;
};

P.costs = () => {
  const m = cur(); if (!m) return needData();
  const md = m.model, T = md.total, scope = S.ui.metric === 'blended' ? 'blended' : 'headline';
  const V = scope === 'blended' ? T.totalVisits : T.hv, C = scope === 'blended' ? T.costB2C : T.costPMA;
  const comps = E.components(T, scope);
  const rows = comps.map(([l, k, v]) => ({ label: l, basis: E.BASIS[k], value: n0(v), perVisit: n0(v) / V, share: n0(v) / C }));
  const resid = C - rows.reduce((s, r) => s + r.value, 0); if (Math.abs(resid) > 1) rows.push({ label: 'Other / unexplained', basis: '', value: resid, perVisit: resid / V, share: resid / C });
  const mat = md.clusters.filter(c => scope === 'blended' ? c.totalVisits : c.hv).map(c => { const vv = scope === 'blended' ? c.totalVisits : c.hv; const o = { cluster: c.cluster, cpv: (scope === 'blended' ? c.calc.blended : c.calc.headline) }; E.components(c, scope).forEach(([l, , v]) => o[l] = n0(v) / vv); return o; });
  const cols = [{ k: 'cluster', h: 'Cluster', l: 1 }, { k: 'cpv', h: 'CPV', f: o => '<b>' + cpvF(o.cpv) + '</b>' }, ...comps.map(([l]) => ({ k: l, h: l.replace(/ \(.*\)/, ''), f: o => o[l] ? '₹' + o[l].toFixed(0) : '–' }))];
  return `<section class="page"><h2>Cost analysis</h2>
  <div class="row"><select data-ui="metric" aria-label="Scope"><option value="headline" ${scope === 'headline' ? 'selected' : ''}>Headline scope: PM + Assure</option><option value="blended" ${scope === 'blended' ? 'selected' : ''}>Blended: all B2C</option></select><span class="muted small">${esc(monthTag(m))} · ${inr(C)} over ${nF(V)} visits</span></div>
  <div class="grid2"><div>${table('costT', [{ k: 'label', h: 'Component', l: 1 }, { k: 'value', h: 'Cost', f: r => inr(r.value) }, { k: 'perVisit', h: '₹ / visit', f: r => '₹' + r.perVisit.toFixed(1) }, { k: 'share', h: 'Share', f: r => (r.share * 100).toFixed(1) + '%' }, { k: 'basis', h: 'Booked as', l: 1, f: r => esc({ prorated: 'pro-rated to days', fullMonth: 'full-month amount', perVisit: 'per visit' }[r.basis] || '') }], rows)}</div>
  <div>${bars(rows.filter(r => r.value > 0).map(r => ({ label: r.label.replace(/ \(.*\)/, ''), value: r.perVisit })), { fmt: v => '₹' + v.toFixed(1) })}</div></div>
  <h3 style="margin-top:28px">₹ per visit by cluster and component</h3>${table('costM', cols, mat, { stack: false })}</section>`;
};

P['root-cause'] = () => {
  const m = cur(); if (!m) return needData();
  const B = base(), md = m.model;
  if (!B) {
    const rows = md.clusters.map(c => { const s = md.hist && md.hist.series[c.cluster]; const last = s && s.filter(p => /^pm/i.test(p.kind) && p.value != null).slice(-1)[0]; return { cluster: c.cluster, histMonth: last && last.month, hist: last && last.value, cur: c.hv ? c.calc.headline : null }; }).filter(r => r.hist != null && r.cur != null).map(r => ({ ...r, d: r.cur - r.hist }));
    return `<section class="page"><h2>Root cause · month on month</h2><div class="note">Only one month is connected. Add the previous month’s workbook on <a href="#connect">Connect</a> to break the change into cost components, visit volume and cluster contributions. Until then, this compares cluster CPV with the latest month in the <i>Historical CPV</i> tab, which can show <b>what</b> moved, not <b>why</b>.</div>
    ${table('histCmp', [{ k: 'cluster', h: 'Cluster', l: 1 }, { k: 'histMonth', h: 'Hist. month', l: 1 }, { k: 'hist', h: 'Hist. CPV', f: r => cpvF(r.hist) }, { k: 'cur', h: 'Current', f: r => cpvF(r.cur) }, { k: 'd', h: 'Change', f: r => `<span class="${r.d > 0 ? 'bad' : 'good'}">${sgn(r.d)}</span>` }], rows)}</section>`;
  }
  const metric = S.ui.metric === 'blended' ? 'blended' : 'headline';
  const r = E.compare(B.model, md, { metric, cluster: S.ui.rcCluster || null });
  if (r.error) return `<section class="page"><h2>Root cause</h2><p class="bad">${esc(r.error)}</p></section>`;
  const top = r.clusterContrib.slice(0, 3).filter(x => Math.abs(x.contribution) > 0.3);
  const topC = r.compEffects.filter(x => Math.abs(x.effect) > 0.3).slice(0, 3);
  const story = `${metric === 'blended' ? 'Blended B2C' : 'Headline'} CPV${S.ui.rcCluster ? ' for ' + esc(S.ui.rcCluster) : ''} moved from <b>${cpvF(r.cpv0)}</b> (${esc(r.base)}) to <b>${cpvF(r.cpv1)}</b> (${esc(r.current)}): <b>${sgn(r.delta, v => '₹' + v.toFixed(1))}</b>, ${pctF(r.pct)}. Cost per day changed ${pctF(r.costPerDay1 / r.costPerDay0 - 1)} (${sgn(r.costEffect, v => '₹' + v.toFixed(1))} on CPV) and visits per day ${pctF(r.visitsPerDay1 / r.visitsPerDay0 - 1)} (${sgn(r.volumeEffect, v => '₹' + v.toFixed(1))}). Largest components: ${topC.map(x => esc(x.component) + ' ' + sgn(x.effect, v => '₹' + v.toFixed(1))).join(', ') || 'none material'}. Largest clusters: ${top.map(x => esc(x.cluster) + ' ' + sgn(x.contribution, v => '₹' + v.toFixed(1))).join(', ') || 'none material'}.`;
  const wf = [{ label: r.base, value: r.cpv0, total: 1 }, ...r.compEffects.filter(x => Math.abs(x.effect) > 0.05).map(x => ({ label: x.component, value: x.effect })), { label: 'Visit volume', value: r.volumeEffect }, { label: r.current, value: r.cpv1, total: 1 }];
  const fm = r.compEffects.filter(x => x.basis === 'fullMonth');
  return `<section class="page"><h2>Root cause · ${esc(r.base)} → ${esc(r.current)}</h2>
  <div class="row"><select data-ui="metric" aria-label="Metric"><option value="headline" ${metric === 'headline' ? 'selected' : ''}>Headline: NHC + PM + Assure</option><option value="blended" ${metric === 'blended' ? 'selected' : ''}>Blended B2C</option></select>
  <select data-ui="rcCluster" aria-label="Cluster"><option value="">All clusters</option>${md.clusters.map(c => `<option ${c.cluster === S.ui.rcCluster ? 'selected' : ''}>${esc(c.cluster)}</option>`).join('')}</select>
  <button class="sm pri" data-ask="${esc('Why did ' + (metric === 'blended' ? 'blended' : 'headline') + ' CPV' + (S.ui.rcCluster ? ' for ' + S.ui.rcCluster : '') + ' change from ' + r.base + ' to ' + r.current + '? Investigate the drivers and give the root cause with numbers.')}">Explain why</button></div>
  <p style="font-size:18px">${story}</p>
  <div class="note small">Method: both months put on a per-day basis (${r.daysBase} vs ${r.daysCur} days) so a month-to-date month compares with a closed one; CPV itself is unchanged. Change = cost effect (Δ cost per day ÷ current visits per day) + volume effect. Component and cluster effects add up exactly to the change.${fm.length && !md.closed ? ' <b>Caution:</b> toolkit and incentive are full-month amounts in an open month, so their per-day effect is inflated until month-end.' : ''}</div>
  <div class="grid2"><div><h3>CPV bridge</h3>${waterfall(wf)}<p class="small muted">Red raises CPV, green lowers it.</p></div>
  <div><h3>Components</h3>${table('rcComp', [{ k: 'component', h: 'Component', l: 1 }, { k: 'base', h: esc(r.base), f: x => inr(x.base) }, { k: 'current', h: esc(r.current), f: x => inr(x.current) }, { k: 'pd', h: 'Per day Δ', sv: x => x.perDayCur - x.perDayBase, f: x => sgn(x.perDayCur - x.perDayBase, inr) }, { k: 'effect', h: 'CPV effect', f: x => `<b class="${x.effect > 0 ? 'bad' : 'good'}">${sgn(x.effect, v => '₹' + v.toFixed(1))}</b>` }], r.compEffects)}</div></div>
  ${S.ui.rcCluster ? '' : `<h3 style="margin-top:28px">Cluster contribution</h3><p class="small muted">Contribution = (Δ cluster cost per day − previous CPV × Δ cluster visits per day) ÷ total current visits per day. Positive raises total CPV.</p>
  ${table('rcCl', [{ k: 'cluster', h: 'Cluster', l: 1 }, { k: 'owner', h: 'Owner', l: 1 }, { k: 'cpv0', h: 'CPV ' + r.base, f: x => cpvF(x.cpv0) }, { k: 'cpv1', h: 'CPV ' + r.current, f: x => cpvF(x.cpv1) }, { k: 'costPart', h: 'Cost part', f: x => sgn(x.costPart, v => '₹' + v.toFixed(1)) }, { k: 'volumePart', h: 'Volume part', f: x => sgn(x.volumePart, v => '₹' + v.toFixed(1)) }, { k: 'contribution', h: 'Contribution', f: x => `<b class="${x.contribution > 0 ? 'bad' : 'good'}">${sgn(x.contribution, v => '₹' + v.toFixed(1))}</b>` }, { k: 'status', h: '', l: 1 }], r.clusterContrib)}`}</section>`;
};

function issueHTML(a) {
  return `<div class="issue"><span class="pill sev-${a.severity}">${a.severity}</span> <span class="small muted">${esc(a.sheet || '')}${a.location ? ' · ' + esc(a.location) : ''}</span><h4>${esc(a.title)}${a.count > 1 ? ' ×' + a.count : ''}</h4>${a.detail ? `<div class="small">${esc(a.detail)}</div>` : ''}${a.impact ? `<div class="small"><b>Financial impact:</b> ${inr(a.impact)}</div>` : ''}${a.reason ? `<div class="small muted"><b>Possible reason:</b> ${esc(a.reason)}</div>` : ''}${a.suggestion ? `<div class="small muted"><b>Suggested correction (in your sheet, by you):</b> ${esc(a.suggestion)}</div>` : ''}</div>`;
}
P.audit = () => {
  const m = cur(); if (!m) return needData();
  const list = m.audit.filter(a => !S.ui.sev || a.severity === S.ui.sev);
  const cnt = s => m.audit.filter(a => a.severity === s).length;
  const acols = [{ h: 'Severity', raw: a => a.severity }, { h: 'Title', raw: a => a.title }, { h: 'Sheet', raw: a => a.sheet }, { h: 'Location', raw: a => a.location }, { h: 'Detail', raw: a => a.detail }, { h: 'Impact', raw: a => a.impact ? Math.round(a.impact) : '' }, { h: 'Possible reason', raw: a => a.reason }, { h: 'Suggestion', raw: a => a.suggestion }];
  COPY.audit = csv(acols, list);
  return `<section class="page"><h2>Data quality & formula audit</h2><p class="muted">Report only — nothing in the sheet is changed. ${esc(monthTag(m))}.</p>
  <div class="kpis" style="margin-bottom:16px">${['high', 'medium', 'low', 'info'].map(s => `<div class="kpi"><small>${s}</small><b class="sev-${s}">${cnt(s)}</b></div>`).join('')}</div>
  <div class="row"><select data-ui="sev" aria-label="Severity"><option value="">All severities</option>${['high', 'medium', 'low', 'info'].map(s => `<option ${S.ui.sev === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
  <button class="sm" data-act="dump" ${m.dumpStatus && m.dumpStatus.startsWith('Reading') ? 'disabled' : ''}>Deep check Visits dump</button><button class="sm" data-copy="audit">Copy CSV</button><span class="small muted">${esc(m.dumpStatus || (m.extras.dump ? 'Visits dump checked.' : 'Deep check reads ~40k rows of Visits dump; takes a minute.'))}</span></div>
  ${list.map(issueHTML).join('')}</section>`;
};

P.forecast = () => {
  const m = cur(); if (!m) return needData();
  const md = m.model, sc = S.ui.fcCluster || null;
  const f = E.forecast(md, { cluster: sc, targetCPV: +S.ui.target || null, basis: S.ui.basis });
  if (f.error) return `<section class="page"><p class="bad">${esc(f.error)}</p></section>`;
  const series = E.forecast && md.daily ? (() => { const s = sc ? md.daily.emps.filter(e => e.cluster === sc) : null; const tot = md.daily.totals.map((v, i) => s ? s.reduce((t, e) => t + n0(e.days[i]), 0) : n0(v)); const r = f.dailyRate.ratioToPMplusMAAS || 0; const y = md.month.year, mo = md.month.month;
    const act = [], prj = []; for (let d = 1; d <= md.daysInMonth; d++) { const isSun = new Date(y, mo, d).getDay() === 0; if (d <= md.daysElapsed) { act.push({ label: String(d), value: tot[d - 1] * r }); prj.push({ label: String(d), value: d === md.daysElapsed ? tot[d - 1] * r : null }); } else { act.push({ label: String(d), value: null }); prj.push({ label: String(d), value: (isSun ? f.dailyRate.sunday : f.dailyRate.weekday) * r }); } }
    return [{ points: act }, { points: prj, dash: 1, color: 'var(--mute)' }]; })() : null;
  const w = S.ui.wi ? E.whatIf(md, S.ui.wi) : null;
  return `<section class="page"><h2>Forecast & what-if</h2>
  <div class="row"><select data-ui="fcCluster" aria-label="Scope"><option value="">All clusters</option>${md.clusters.map(c => `<option ${c.cluster === sc ? 'selected' : ''}>${esc(c.cluster)}</option>`).join('')}</select>
  <label class="muted" for="tgt">Target CPV ₹</label><input id="tgt" data-ui="target" type="number" inputmode="numeric" value="${esc(S.ui.target)}" style="width:110px">
  <label class="muted" for="tkb">Toolkit</label><select id="tkb" data-basis="toolkit"><option value="fullMonth" ${S.ui.basis.toolkit === 'fullMonth' ? 'selected' : ''}>full-month (as sheet)</option><option value="prorated" ${S.ui.basis.toolkit === 'prorated' ? 'selected' : ''}>pro-rate</option></select>
  <label class="muted" for="inb">Incentive</label><select id="inb" data-basis="incentive"><option value="fullMonth" ${S.ui.basis.incentive === 'fullMonth' ? 'selected' : ''}>full-month (as sheet)</option><option value="prorated" ${S.ui.basis.incentive === 'prorated' ? 'selected' : ''}>pro-rate</option></select></div>
  ${md.closed ? '<div class="note">This month is closed: figures below are actuals.</div>' : ''}
  <div class="kpis" style="margin-bottom:18px">
   <div class="kpi"><small>Actual MTD CPV</small><b>${cpvF(f.mtd.cpv)}</b><small>${nF(f.mtd.visits)} visits · ${inrS(f.mtd.cost)}</small></div>
   <div class="kpi" style="background:var(--field)"><small>Forecast month-end CPV</small><b>${cpvF(f.monthEnd.cpvEnd)}</b><small>range ${cpvF(f.range.low)}–${cpvF(f.range.high)}</small></div>
   <div class="kpi"><small>Forecast visits</small><b>${nF(f.monthEnd.visitsEnd)}</b><small>+${nF(f.monthEnd.remVisits)} in ${f.remainingDays.weekdays + f.remainingDays.sundays} days</small></div>
   <div class="kpi"><small>Forecast cost</small><b>${inrS(f.monthEnd.costEnd)}</b></div>
   ${f.nextDay ? `<div class="kpi"><small>Next day (${f.nextDay.day}${f.nextDay.sunday ? ', Sunday' : ''})</small><b>${nF(f.nextDay.visits)}</b><small>PM + MAAS visits</small></div>` : ''}
   ${f.target ? `<div class="kpi"><small>Daily visits for ${cpvF(f.target.targetCPV)}</small><b>${nF(f.target.perRemainingDay)}</b><small>${f.target.vsPlanPerDay > 0 ? '+' + nF(f.target.vsPlanPerDay) + '/day above run-rate' : 'run-rate already enough'}</small></div>` : ''}</div>
  <div class="grid2"><div><h3>Daily PM + MAAS visits — actual and projected</h3>${series ? lineChart('fc', series, { fmt: v => nF(v) }) : '<p class="muted">No daily data.</p>'}<ul class="small muted">${f.assumptions.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>
  <div><h3>Cost at month-end by component</h3>${table('fcC', [{ k: 'label', h: 'Component', l: 1 }, { k: 'basis', h: 'Basis', l: 1 }, { k: 'mtd', h: 'MTD actual', f: x => inr(x.mtd) }, { k: 'monthEnd', h: 'Month-end forecast', f: x => inr(x.monthEnd) }], f.monthEnd.comps)}</div></div>
  <h3 style="margin-top:32px">What-if (hypothetical, on MTD actuals)</h3>
  <form id="wiForm" class="row"><select name="cluster" aria-label="Scope"><option value="">All clusters</option>${md.clusters.map(c => `<option>${esc(c.cluster)}</option>`).join('')}</select>
  <input name="visitsPct" type="number" step="any" placeholder="Visits %" aria-label="Visits change %" style="width:110px"><input name="costDelta" type="number" step="any" placeholder="Cost ± ₹" aria-label="Cost change" style="width:130px"><input name="shChange" type="number" step="1" placeholder="SH ±" aria-label="SH change" style="width:90px">
  <label class="small"><input type="checkbox" name="keepVisits" style="min-height:auto;width:18px;height:18px"> SH change keeps visits</label><input name="targetCPV" type="number" placeholder="Target ₹" aria-label="Target CPV" style="width:110px"><button class="pri">Run</button></form>
  ${w ? (w.error ? `<p class="bad">${esc(w.error)}</p>` : `<div class="card"><span class="pill sev-medium">Hypothetical</span> <b>${esc(w.scope)}</b>: ${esc(w.notes.join('; ') || 'no change')}<div class="kpis" style="border:0"><div class="kpi"><small>Actual CPV</small><b>${cpvF(w.actual.cpv)}</b><small>${inr(w.actual.cost)} / ${nF(w.actual.visits)}</small></div><div class="kpi"><small>Scenario CPV</small><b>${cpvF(w.scenario.cpv)}</b><small>${inr(w.scenario.cost)} / ${nF(w.scenario.visits)}</small></div><div class="kpi"><small>Change</small><b>${sgn(w.scenario.cpv - w.actual.cpv)}</b></div>${w.visitsForTarget ? `<div class="kpi"><small>Visits for ${cpvF(w.visitsForTarget.targetCPV)}</small><b>${nF(w.visitsForTarget.visitsNeeded)}</b><small>${sgn(w.visitsForTarget.extraVisits, nF)} vs scenario</small></div>` : ''}</div></div>`) : ''}</section>`;
};

P.reports = () => {
  const m = cur(); if (!m) return needData();
  const md = m.model, T = md.total, B = base();
  const r = B ? E.compare(B.model, md) : null;
  const top = md.clusters.filter(c => c.hv > 50).sort((a, b) => b.calc.headline - a.calc.headline);
  const L = [];
  L.push('# CPV summary — ' + monthTag(m), '', 'Source: ' + md.title + ' (read-only), data through ' + (md.dataThrough ? md.dataThrough.toDateString().slice(4) : '–'), '');
  L.push('| Metric | Value |', '|---|---|', '| Headline CPV (NHC + PM + Assure) | ' + cpvF(T.calc.headline) + ' |', '| Before salary transfers | ' + cpvF(T.calc.headlineBefore) + ' |', '| Blended B2C CPV | ' + cpvF(T.calc.blended) + ' |', '| B2B CPV | ' + cpvF(T.calc.b2b) + ' |', '| PM + Assure cost | ' + inr(T.costPMA) + ' |', '| PM + MAAS visits | ' + nF(T.hv) + ' |', '| Active B2C SHs | ' + nF(T.shs) + ' |', '');
  if (r) { L.push('## vs ' + B.label, '', 'CPV ' + cpvF(r.cpv0) + ' → ' + cpvF(r.cpv1) + ' (' + sgn(r.delta, v => '₹' + v.toFixed(1)) + ', ' + pctF(r.pct) + '). Cost effect ' + sgn(r.costEffect, v => '₹' + v.toFixed(1)) + ', volume effect ' + sgn(r.volumeEffect, v => '₹' + v.toFixed(1)) + '.', '', 'Top components: ' + r.compEffects.slice(0, 4).map(x => x.component + ' ' + sgn(x.effect, v => '₹' + v.toFixed(1))).join('; '), '', 'Top clusters: ' + r.clusterContrib.slice(0, 5).map(x => x.cluster + ' ' + sgn(x.contribution, v => '₹' + v.toFixed(1))).join('; '), ''); }
  L.push('## Highest-CPV clusters (> 50 visits)', '', ...top.slice(0, 5).map(c => '- ' + c.cluster + ': ' + cpvF(c.calc.headline) + ' (' + nF(c.hv) + ' visits, ' + inr(c.costPMA) + ')'), '', '## Lowest-CPV clusters', '', ...top.slice(-5).reverse().map(c => '- ' + c.cluster + ': ' + cpvF(c.calc.headline)), '');
  L.push('## Data quality', '', ...m.audit.filter(a => a.severity === 'high' || a.severity === 'medium').slice(0, 8).map(a => '- [' + a.severity + '] ' + a.title + (a.location ? ' — ' + a.location : '') + (a.impact ? ' (' + inr(a.impact) + ')' : '')));
  COPY.report = L.join('\n'); COPY.cpv = csv(cpvCols, md.clusters);
  return `<section class="page"><h2>Reports & export</h2><div class="row"><button class="pri" data-copy="report">Copy summary (Markdown)</button><button data-copy="cpv">Copy cluster table (CSV)</button><a href="#audit"><button>Audit CSV</button></a><a href="#employees"><button>Employee CSV</button></a></div>
  <p class="small muted">Copied text pastes into Google Sheets, Excel, Slack or a doc. Every figure above is calculated from the connected workbook.</p><pre class="card" style="white-space:pre-wrap;font-size:13px">${esc(COPY.report)}</pre></section>`;
};

/* ---------------- AI analyst ---------------- */
/* ---------------- Ask the data: built-in analyst (no AI, no external service) ----------------
   Recognises common questions (English / Hinglish), runs the same engine calculations as the pages,
   and writes the answer from the numbers. Nothing leaves the browser. */
const r1 = v => sgn(v, x => '₹' + x.toFixed(1));
const pc = (a, b) => b ? pctF(a / b - 1) : '–';
const MONTHN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function monthIn(qs) { const r = ready(); for (const m of r) { const k = m.label.toLowerCase().slice(0, 3); if (new RegExp('\\b' + k).test(qs)) return m; } return null; }
function clusterIn(qs, md) { const hits = md.clusters.filter(c => qs.includes(c.cluster.toLowerCase())).sort((a, b) => b.cluster.length - a.cluster.length); return hits[0] || null; }
const has = (qs, ...w) => w.some(x => qs.includes(x));
const tbl = (head, rows) => '| ' + head.join(' | ') + ' |\n|' + head.map(() => '---').join('|') + '|\n' + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n');
function actionsFor(r, md) {
  const out = [];
  if (r.volumeEffect > 0.5) out.push('Visits per day fell ' + pc(r.visitsPerDay1, r.visitsPerDay0) + ': review PM due vs PM done and attendance in the clusters listed above before adding cost.');
  if (r.volumeEffect < -0.5) out.push('Higher visit volume is lowering CPV: protect it by keeping PM scheduling and attendance at this level.');
  for (const x of r.compEffects.slice(0, 3)) if (x.effect > 0.5 && x.component !== 'Other / unexplained') out.push(x.component + ' adds ' + r1(x.effect) + ' per visit: check what drove the increase in ' + x.component.toLowerCase() + ' per day.');
  const over = md.clusters.filter(c => c.prod && c.prod.buffer > 2).map(c => c.cluster + ' (+' + nF(c.prod.buffer) + ')');
  if (over.length) out.push('Possible excess manpower per Visits Analysis View: ' + over.slice(0, 5).join(', ') + ' — confirm against training and new joiners before acting.');
  if (!md.closed && r.compEffects.some(x => x.basis === 'fullMonth' && x.effect > 0.3)) out.push('Toolkit and incentive are full-month amounts in a month-to-date sheet; re-check this after month-end actualisation.');
  return out.length ? out : ['No single driver stands out; review the cluster table on the Root cause page.'];
}
function ansWhy(qs, m, B, cl, metric) {
  const md = m.model;
  if (!B) return 'I need a second month to explain **why** CPV changed. Connect the previous month’s workbook on **Connect sheets**, then ask again.\n\n' + (cl ? ansCluster(m, cl) : ansSummary(m));
  const r = E.compare(B.model, md, { metric, cluster: cl ? cl.cluster : null });
  if (r.error) return r.error;
  const dir = r.delta > 0 ? 'increased' : 'decreased', name = (metric === 'blended' ? 'Blended B2C CPV' : 'Headline CPV (NHC + PM + Assure)') + (cl ? ' for ' + cl.cluster : '');
  const comps = r.compEffects.filter(x => Math.abs(x.effect) >= 0.1).slice(0, 6);
  const L = [];
  L.push('### What happened', name + ' ' + dir + ' from **' + cpvF(r.cpv0) + '** (' + r.base + ') to **' + cpvF(r.cpv1) + '** (' + r.current + '): **' + r1(r.delta) + '** (' + pctF(r.pct) + ').');
  L.push('', '### What changed vs ' + r.base, tbl(['Measure', r.base, r.current, 'Change'], [
    ['CPV', cpvF(r.cpv0), cpvF(r.cpv1), r1(r.delta)],
    ['Cost per day', inr(r.costPerDay0), inr(r.costPerDay1), pc(r.costPerDay1, r.costPerDay0)],
    ['Visits per day', nF(r.visitsPerDay0, 1), nF(r.visitsPerDay1, 1), pc(r.visitsPerDay1, r.visitsPerDay0)],
    ['Total cost', inr(r.cost0), inr(r.cost1), ''], ['Total visits', nF(r.visits0), nF(r.visits1), '']]));
  L.push('', '### Root cause (confirmed by data)', '- Cost effect: **' + r1(r.costEffect) + '** per visit', '- Visit-volume effect: **' + r1(r.volumeEffect) + '** per visit', '', tbl(['Component', 'CPV effect', r.base + ' cost', r.current + ' cost'], comps.map(x => [x.component, r1(x.effect), inr(x.base), inr(x.current)])));
  if (!cl) { const top = r.clusterContrib.filter(x => Math.abs(x.contribution) >= 0.2).slice(0, 6);
    L.push('', '### Which clusters contributed', tbl(['Cluster', 'Owner', 'CPV ' + r.base, 'CPV ' + r.current, 'Contribution'], top.map(x => [x.cluster, x.owner || '', cpvF(x.cpv0), cpvF(x.cpv1), r1(x.contribution)]))); }
  const big = (r.costEffect >= 0 ? 1 : -1) * Math.max(Math.abs(r.costEffect), Math.abs(r.volumeEffect)) === r.costEffect ? 'cost' : 'visit volume';
  L.push('', '### Financial impact', 'At current volume, ' + r1(r.delta) + ' per visit ≈ **' + inr(Math.abs(r.delta) * r.visits1) + '** ' + (r.delta > 0 ? 'extra' : 'saved') + ' over ' + nF(r.visits1) + ' visits this period. The bigger driver was **' + big + '**.');
  if (!md.closed && comps.some(x => x.basis === 'fullMonth')) L.push('', '**Possible explanation (not proven):** ' + r.current + ' is month-to-date; toolkit and incentive are booked as full-month amounts, so part of their effect may reverse at month-end.');
  L.push('', '### Actions to consider', ...actionsFor(r, md).map(a => '- ' + a));
  L.push('', '*Source: CPV - B2C Actuals (both workbooks), _Salary_Transfer_Adj. Method: both months on a per-day basis; effects add up exactly to the change.*');
  return L.join('\n');
}
function ansCluster(m, c) {
  const md = m.model, T = md.total, pr = c.prod || {};
  const comps = E.components(c, 'headline').filter(x => n0(x[2]));
  const rank = md.clusters.filter(x => x.hv > 0).sort((a, b) => b.calc.headline - a.calc.headline).findIndex(x => x === c) + 1;
  const emps = E.employeeView(md, c.cluster);
  const L = ['### ' + c.cluster + (c.owner ? ' (' + c.owner + ')' : '') + ' — ' + monthTag(m)];
  if (!c.hv) L.push('No PM/MAAS visits this period, against **' + inr(c.costPMA) + '** of cost (' + nF(c.shs) + ' SH). Cost with no visits is the issue here.');
  else L.push('Headline CPV **' + cpvF(c.calc.headline) + '** vs company **' + cpvF(T.calc.headline) + '** (' + sgn(c.calc.headline - T.calc.headline) + '), rank ' + rank + ' highest of ' + md.clusters.filter(x => x.hv > 0).length + '. Before salary transfers: ' + cpvF(c.calc.headlineBefore) + ' (net transfer ' + sgn(c.transferNet, inr) + ').');
  if (c.hv) {
    const cmp = comps.map(([l, k, v]) => { const tv = E.components(T, 'headline').find(x => x[0] === l); return [l, inr(v), '₹' + (n0(v) / c.hv).toFixed(1), '₹' + (n0(tv && tv[2]) / T.hv).toFixed(1)]; });
    L.push('', tbl(['Component', 'Cost', '₹/visit here', '₹/visit company'], cmp));
    const worst = comps.map(([l, , v]) => { const tv = E.components(T, 'headline').find(x => x[0] === l); return { l, d: n0(v) / c.hv - n0(tv && tv[2]) / T.hv }; }).sort((a, b) => b.d - a.d)[0];
    if (worst && worst.d > 1) L.push('', '**Biggest gap vs company:** ' + worst.l + ' at ' + r1(worst.d) + ' per visit above average.');
  }
  L.push('', tbl(['Productivity', 'Value'], [['PM + MAAS visits', nF(c.hv)], ['CM visits', nF(c.cmVisits)], ['Active SH', nF(pr.activeSH != null ? pr.activeSH : c.shs)], ['In training / new', nF(c.training) + ' / ' + nF(c.newSH)], ['Visits per man-day (PM)', nF(pr.vdayPM, 2)], ['SH required / buffer', nF(pr.shRequired) + ' / ' + nF(pr.buffer)], ['% PM done', pr.pctPM == null ? '–' : (pr.pctPM * 100).toFixed(1) + '%']]));
  const fl = emps.filter(e => e.flags.length).slice(0, 6);
  if (fl.length) L.push('', '**SHs to review (with context):**', ...fl.map(e => '- ' + e.name + ': ' + e.flags.join('; ')));
  L.push('', '*Source: CPV - B2C Actuals row ' + c.row + ', Visits Analysis View, SH_Daily_View_Total(All).*');
  return L.join('\n');
}
function ansSummary(m) {
  const md = m.model, T = md.total, cl = md.clusters.filter(c => c.hv > 50).sort((a, b) => b.calc.headline - a.calc.headline);
  return ['### ' + monthTag(m), tbl(['Metric', 'Value'], [['Headline CPV', cpvF(T.calc.headline)], ['Before transfers', cpvF(T.calc.headlineBefore)], ['Blended B2C CPV', cpvF(T.calc.blended)], ['B2B CPV', cpvF(T.calc.b2b)], ['PM + Assure cost', inr(T.costPMA)], ['PM + MAAS visits', nF(T.hv)]]),
    '', '**Highest CPV (>50 visits):** ' + cl.slice(0, 3).map(c => c.cluster + ' ' + cpvF(c.calc.headline)).join(', '), '**Lowest:** ' + cl.slice(-3).reverse().map(c => c.cluster + ' ' + cpvF(c.calc.headline)).join(', ')].join('\n');
}
function ansTarget(m, cl, target) {
  const f = E.forecast(m.model, { cluster: cl ? cl.cluster : null, targetCPV: target, basis: S.ui.basis });
  if (f.error) return f.error;
  if (f.closed) return 'This month is closed: actual CPV ' + cpvF(f.mtd.cpv) + '. Visits needed for ' + cpvF(target) + ' on this cost: ' + nF(f.mtd.cost / target) + ' (actual ' + nF(f.mtd.visits) + ').';
  const t = f.target;
  return ['### Target ' + cpvF(target) + (cl ? ' — ' + cl.cluster : '') + ' (forecast, not actual)', tbl(['', 'Value'], [['Actual MTD CPV', cpvF(f.mtd.cpv) + ' (' + nF(f.mtd.visits) + ' visits)'], ['Forecast month-end CPV at current run-rate', cpvF(f.monthEnd.cpvEnd) + ' (range ' + cpvF(f.range.low) + '–' + cpvF(f.range.high) + ')'], ['Forecast month-end cost', inr(f.monthEnd.costEnd)], ['Visits needed in month', nF(t.visitsNeeded)], ['Still needed', nF(t.remainingNeeded) + ' in ' + (f.remainingDays.weekdays + f.remainingDays.sundays) + ' days'], ['**Daily target**', '**' + nF(t.perRemainingDay) + ' PM + MAAS visits/day**'], ['vs current run-rate', t.vsPlanPerDay > 0 ? '+' + nF(t.vsPlanPerDay) + ' per day more' : 'run-rate is already enough']]),
    '', '**Assumptions:**', ...f.assumptions.map(a => '- ' + a)].join('\n');
}
function ansForecast(m, cl) {
  const f = E.forecast(m.model, { cluster: cl ? cl.cluster : null, basis: S.ui.basis });
  if (f.error) return f.error;
  return ['### Month-end forecast' + (cl ? ' — ' + cl.cluster : '') + ' (forecast, not actual)', tbl(['', 'MTD actual', 'Month-end forecast'], [['CPV', cpvF(f.mtd.cpv), cpvF(f.monthEnd.cpvEnd) + ' (' + cpvF(f.range.low) + '–' + cpvF(f.range.high) + ')'], ['Visits', nF(f.mtd.visits), nF(f.monthEnd.visitsEnd)], ['Cost', inr(f.mtd.cost), inr(f.monthEnd.costEnd)]]),
    f.nextDay ? '\n**Next day (' + f.nextDay.day + (f.nextDay.sunday ? ', Sunday' : '') + '):** about ' + nF(f.nextDay.visits) + ' PM + MAAS visits.' : '', '', '**Assumptions:**', ...f.assumptions.map(a => '- ' + a)].join('\n');
}
function ansWhatIf(qs, m, cl) {
  const pct = (qs.match(/([+-]?\d+(?:\.\d+)?)\s*%/) || [])[1];
  const rs = (qs.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)\s*(l|lakh|lac|k)?/) || qs.match(/([\d,]+)\s*(l|lakh|lac|k)\b/) || []);
  let cost = rs[1] ? +rs[1].replace(/,/g, '') * ({ l: 1e5, lakh: 1e5, lac: 1e5, k: 1e3 }[rs[2]] || 1) : 0;
  const down = has(qs, 'decrease', 'reduce', 'kam', 'less', 'drop', 'cut', 'ghat');
  const sh = (qs.match(/([+-]?\d+)\s*(?:sh|service hero|employee|people|log)/) || [])[1];
  const s = { cluster: cl ? cl.cluster : undefined };
  if (pct) s.visitsPct = (down ? -1 : 1) * Math.abs(+pct);
  if (cost) s.costDelta = (down ? -1 : 1) * cost;
  if (sh) s.shChange = (has(qs, 'reduce', 'remove', 'kam', 'less', 'cut', 'hata') ? -1 : 1) * Math.abs(+sh), s.keepVisits = has(qs, 'same visits', 'keep visits', 'redistribut');
  if (!s.visitsPct && !s.costDelta && !s.shChange) return 'Tell me the change, e.g. “what if visits increase by 10%”, “what if cost increases by ₹50,000”, or “what if we reduce 2 SH in Pune”.';
  const w = E.whatIf(m.model, s);
  return ['### What-if' + (cl ? ' — ' + cl.cluster : '') + ' (hypothetical)', tbl(['', 'Actual MTD', 'Scenario'], [['Cost', inr(w.actual.cost), inr(w.scenario.cost)], ['Visits', nF(w.actual.visits), nF(w.scenario.visits)], ['CPV', cpvF(w.actual.cpv), '**' + cpvF(w.scenario.cpv) + '** (' + sgn(w.scenario.cpv - w.actual.cpv) + ')']]), '', 'Scenario: ' + w.notes.join('; ') + '.'].join('\n');
}
function ansIdle(m, cl) {
  const ev = E.employeeView(m.model, cl ? cl.cluster : null).filter(e => e.flags.some(f => /no visits/.test(f)));
  const idle = (m.model.master || []).filter(x => /^active$/i.test(x.status) && !/b2b/i.test(x.team) && x.salaryMTD > 0 && (!cl || x.cluster === cl.cluster));
  const seen = new Set(m.model.employees.filter(e => e.total > 0).map(e => e.name.toLowerCase().replace(/[^a-z]/g, '')));
  const list = idle.filter(x => !seen.has(x.name.toLowerCase().replace(/[^a-z]/g, '')));
  if (!list.length && !ev.length) return 'No active B2C SH with salary and zero visits' + (cl ? ' in ' + cl.cluster : '') + '.';
  return ['### Salary with no visits' + (cl ? ' — ' + cl.cluster : ''), list.length + ' active B2C SHs have salary booked (total **' + inr(list.reduce((t, x) => t + x.salaryMTD, 0)) + '**) but no visits in SH_Daily_View_Total(All).', '', tbl(['SH', 'Code', 'Cluster', 'DOJ', 'Training', 'Salary MTD'], list.slice(0, 25).map(x => [x.name, x.code, x.cluster, String(x.doj), String(x.training), inr(x.salaryMTD)])),
    list.length > 25 ? '\n…and ' + (list.length - 25) + ' more (see Employees page).' : '', '', '**Possible reasons (not proven):** new joiner or in training, leave, name spelt differently in the visits data, or not working. Check with cluster owners before treating as idle cost.'].join('\n');
}
function ansManpower(m) {
  const rows = m.model.clusters.filter(c => c.prod && c.prod.buffer != null).sort((a, b) => b.prod.buffer - a.prod.buffer);
  const ex = rows.filter(c => c.prod.buffer > 0), sh = rows.filter(c => c.prod.buffer < 0);
  return ['### Manpower vs requirement (Visits Analysis View)', tbl(['Cluster', 'Active SH', 'SH required', 'Buffer', 'Visits/man-day PM', 'In training'], rows.map(c => [c.cluster, nF(c.prod.activeSH), nF(c.prod.shRequired), (c.prod.buffer > 0 ? '+' : '') + nF(c.prod.buffer), nF(c.prod.vdayPM, 2), nF(c.training)])),
    '', '**Excess (buffer > 0):** ' + (ex.map(c => c.cluster).join(', ') || 'none') + '. **Short (buffer < 0):** ' + (sh.map(c => c.cluster).join(', ') || 'none') + '.', '', '*Buffer = active SH − SH required, as calculated in the sheet. Read with training and new joiners before deciding.*'].join('\n');
}
function ansAudit(m) {
  const a = m.audit.filter(x => x.severity === 'high' || x.severity === 'medium').slice(0, 10);
  return ['### Data-quality findings — ' + m.audit.length + ' total', ...a.map(x => '- **[' + x.severity + '] ' + x.title + '** — ' + x.sheet + (x.location ? ' · ' + x.location : '') + (x.impact ? ' · impact ' + inr(x.impact) : '') + (x.detail ? '. ' + x.detail : '')), '', 'Full list with suggested corrections on the **Data quality audit** page. Nothing in the sheet is changed.'].join('\n');
}
function ansRank(qs, m) {
  const low = has(qs, 'lowest', 'best', 'kam', 'least', 'minimum', 'sabse kam'), list = m.model.clusters.filter(c => c.hv > 50).sort((a, b) => low ? a.calc.headline - b.calc.headline : b.calc.headline - a.calc.headline);
  return ['### ' + (low ? 'Lowest' : 'Highest') + ' CPV clusters (> 50 visits)', tbl(['Cluster', 'Owner', 'CPV', 'Before transfer', 'Visits', 'Cost'], list.slice(0, 10).map(c => [c.cluster, c.owner || '', cpvF(c.calc.headline), cpvF(c.calc.headlineBefore), nF(c.hv), inr(c.costPMA)]))].join('\n');
}
function ansRecon(m) {
  const md = m.model, S0 = md.sheetTotal, T = md.total;
  const diffs = md.clusters.filter(c => c.cpvHeadline != null && c.calc.headline != null && Math.abs(c.cpvHeadline - c.calc.headline) > 1.5);
  return ['### Sheet number vs recalculated', tbl(['', 'Sheet', 'Recalculated'], [['Headline CPV (total)', S0 && S0.cpvHeadline != null ? cpvF(S0.cpvHeadline) : '–', '₹' + T.calc.headline.toFixed(2) + ' = ' + inr(T.costPMA) + ' ÷ ' + nF(T.hv)]]),
    '', diffs.length ? 'Clusters where the sheet’s headline column differs by more than ₹1.5: ' + diffs.map(c => c.cluster + ' (sheet ' + cpvF(c.cpvHeadline) + ' vs ' + cpvF(c.calc.headline) + ')').join(', ') + '.' : 'Every cluster’s sheet value matches the recalculation within ₹1.5.',
    '', '**Possible explanation (not proven):** the headline column is pulled from Visits Analysis View, which may use a different visit base (e.g. torque-adjusted visits) or rounding.'].join('\n');
}
function ansB2B(m) { const T = m.model.total, l = m.model.clusters.filter(c => n0(c.b2bCost) || c.b2bVisits).sort((a, b) => n0(b.calc.b2b) - n0(a.calc.b2b));
  return ['### B2B cost per visit', 'B2B CPV **' + cpvF(T.calc.b2b) + '** = ' + inr(T.b2bCost) + ' ÷ ' + nF(T.b2bVisits) + ' visits.', '', tbl(['Cluster', 'B2B cost', 'B2B visits', 'B2B CPV'], l.map(c => [c.cluster, inr(c.b2bCost), nF(c.b2bVisits), cpvF(c.calc.b2b)]))].join('\n'); }
function ansCosts(m, cl) { const c = cl || m.model.total, V = c.hv; return ['### Cost breakdown' + (cl ? ' — ' + cl.cluster : '') + ' (PM + Assure)', tbl(['Component', 'Cost', '₹ per visit'], E.components(c, 'headline').filter(x => n0(x[2])).map(([l, , v]) => [l, inr(v), V ? '₹' + (n0(v) / V).toFixed(1) : '–'])), '', 'Total ' + inr(c.costPMA) + ' over ' + nF(V) + ' PM + MAAS visits = **' + cpvF(c.calc.headline) + '**.'].join('\n'); }
const HELP = 'I answer from your connected sheets only. Try:\n- Why did CPV change vs last month? / CPV kyun badha?\n- Why is Delhi CPV high?\n- Which cluster contributed most?\n- What daily visits do we need for ₹200 CPV?\n- Month-end forecast\n- What if visits increase by 10%? / What if cost increases by ₹50,000?\n- Which SHs have salary but no visits?\n- Excess or short manpower?\n- Highest / lowest CPV clusters\n- Data quality issues\n- Why is the sheet number different from the recalculated CPV?\n- B2B CPV / cost breakdown for Pune';
function localAnswer(question) {
  const m = cur(); if (!m) return 'Connect a workbook first (Connect sheets).';
  const qs = ' ' + question.toLowerCase().replace(/(\d),(?=\d)/g, '$1').replace(/(\d)\.(?=\d)/g, '$1§').replace(/[?!.,]/g, ' ').replace(/§/g, '.').replace(/\s+/g, ' ') + ' ';
  const ctx = S.ctx || (S.ctx = {});
  let cl = clusterIn(qs, m.model);
  if (!cl && ctx.cluster && has(qs, ' that ', ' it ', ' us ', ' iska', ' uska', ' same ', ' this cluster', ' wahi')) cl = m.model.clusters.find(c => c.cluster === ctx.cluster) || null;
  const mm = monthIn(qs); let B = base(), M = m;
  if (mm && mm.id !== m.id) B = mm;
  const metric = has(qs, 'blended') ? 'blended' : 'headline';
  const target = (qs.match(/(?:₹|rs\.?\s*)(\d{2,4})\b/) || qs.match(/\b(\d{3})\s*(?:cpv|ka cpv)?\b.*\b(?:target|achieve|reach|lana|chahiye)/) || qs.match(/(?:target|achieve|reach)\D{0,20}(\d{3})\b/) || [])[1];
  let ans, intent;
  if (has(qs, 'help', 'kya puch', 'what can you')) { ans = HELP; intent = 'help'; }
  else if (has(qs, 'what if', 'agar ', 'scenario', 'suppose')) { ans = ansWhatIf(qs, M, cl); intent = 'whatif'; }
  else if (target && has(qs, 'target', 'achieve', 'reach', 'need', 'chahiye', 'required', 'lana', 'daily')) { ans = ansTarget(M, cl, +target); intent = 'target'; }
  else if (has(qs, 'forecast', 'month end', 'month-end', 'predict', 'expected', 'projection', 'next day', 'kal ', 'tomorrow')) { ans = ansForecast(M, cl); intent = 'forecast'; }
  else if (has(qs, 'no visit', 'without visit', 'idle', 'zero visit', 'salary but', 'visit nahi', 'bina visit')) { ans = ansIdle(M, cl); intent = 'idle'; }
  else if (has(qs, 'manpower', 'excess', 'short', 'staff', 'buffer', 'headcount', 'insufficient', 'zyada log', 'kam log')) { ans = ansManpower(M); intent = 'manpower'; }
  else if (has(qs, 'audit', 'error', '#ref', 'data quality', 'issue', 'galti', 'missing', 'problem')) { ans = ansAudit(M); intent = 'audit'; }
  else if (has(qs, 'different', 'mismatch', 'difference between', 'recalculat', 'dashboard', 'match', 'alag')) { ans = ansRecon(M); intent = 'recon'; }
  else if (has(qs, 'b2b')) { ans = ansB2B(M); intent = 'b2b'; }
  else if (has(qs, 'contribut', 'which cluster', 'kis cluster', 'konsa cluster', 'kaun sa cluster') && B) { const r = E.compare(B.model, M.model, { metric }); const top = r.clusterContrib.slice(0, 8); cl = m.model.clusters.find(c => c.cluster === top[0].cluster) || cl;
    ans = '### Cluster contribution to the CPV change, ' + r.base + ' → ' + r.current + '\nTotal change ' + r1(r.delta) + '. Largest contributor: **' + top[0].cluster + ' ' + r1(top[0].contribution) + '**.\n\n' + tbl(['Cluster', 'CPV ' + r.base, 'CPV ' + r.current, 'Cost part', 'Volume part', 'Contribution'], top.map(x => [x.cluster, cpvF(x.cpv0), cpvF(x.cpv1), r1(x.costPart), r1(x.volumePart), '**' + r1(x.contribution) + '**'])); intent = 'contrib'; }
  else if (has(qs, 'highest', 'lowest', 'top ', 'bottom', 'worst', 'best', 'sabse', 'ranking')) { ans = ansRank(qs, M); intent = 'rank'; }
  else if (has(qs, 'why', 'kyun', 'kyu', 'kyon', 'reason', 'wajah', 'change', 'increase', 'decrease', 'badh', 'gir', 'ghat', 'drop', 'rise', 'compare', 'vs ', 'versus', 'movement')) {
    if (cl && !has(qs, 'change', 'increase', 'decrease', 'badh', 'gir', 'ghat', 'drop', 'rise', 'compare', 'vs ', 'versus') && has(qs, 'high', 'zyada', 'low', 'kam', 'why', 'kyun', 'kyu')) { ans = ansCluster(M, cl) + (B ? '\n\n' + ansWhy(qs, M, B, cl, metric) : ''); }
    else ans = ansWhy(qs, M, B, cl, metric);
    intent = 'why'; }
  else if (has(qs, 'cost', 'salary', 'vendor', 'toolkit', 'reimburse', 'incentive', 'bike', 'scheduler', 'kharcha')) { ans = ansCosts(M, cl); intent = 'costs'; }
  else if (cl) { ans = ansCluster(M, cl); intent = 'cluster'; }
  else if (has(qs, 'cpv', 'summary', 'overview', 'kitna', 'status')) { ans = ansSummary(M); intent = 'summary'; }
  else { ans = 'I couldn’t match that question to the sheet data. ' + HELP; intent = 'none'; }
  if (cl) ctx.cluster = cl.cluster; ctx.intent = intent;
  return ans;
}
function md(text) { // small safe Markdown renderer: escapes first
  const lines = esc(text).split('\n'); let out = '', i = 0, list = null;
  const inl = s => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
  const close = () => { if (list) { out += '</' + list + '>'; list = null; } };
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      close(); const cells = s => s.trim().replace(/^\||\|$/g, '').split('|').map(c => inl(c.trim()));
      out += '<div class="scroll"><table><thead><tr>' + cells(l).map(c => '<th class="l">' + c + '</th>').join('') + '</tr></thead><tbody>'; i += 2;
      while (i < lines.length && /^\s*\|/.test(lines[i])) { out += '<tr>' + cells(lines[i]).map(c => '<td class="l">' + c + '</td>').join('') + '</tr>'; i++; }
      out += '</tbody></table></div>'; continue;
    }
    let mm;
    if ((mm = l.match(/^(#{1,4})\s+(.*)/))) { close(); out += '<h3>' + inl(mm[2]) + '</h3>'; }
    else if ((mm = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); out += '<ul>'; list = 'ul'; } out += '<li>' + inl(mm[1]) + '</li>'; }
    else if ((mm = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); out += '<ol>'; list = 'ol'; } out += '<li>' + inl(mm[1]) + '</li>'; }
    else if (!l.trim()) close();
    else { close(); out += '<p>' + inl(l) + '</p>'; }
    i++;
  }
  close(); return out;
}
try { S.chat = JSON.parse(localStorage.getItem('cpv.chat') || '[]').slice(-30); } catch (_) {}
const saveChat = () => { try { localStorage.setItem('cpv.chat', JSON.stringify(S.chat.slice(-30))); } catch (_) {} };
let chatBusy = null;
P.analyst = () => {
  const has0 = !!cur();
  return `<section class="page" style="padding-bottom:0"><div class="row" style="justify-content:space-between"><div><h2 style="margin:0">Ask the data</h2><p class="small muted" style="margin:4px 0 0">Answers are calculated in your browser from the connected sheets. No AI service; nothing is sent anywhere except read requests to Google Sheets.</p></div><div class="row" style="margin:0"><span class="small muted">${has0 ? 'Using ' + ready().map(m => esc(m.label)).join(', ') : 'Connect a workbook first'}</span><button class="sm" data-act="clearChat">New chat</button></div></div>
  <div class="chat"><div class="msgs" id="msgs">${S.chat.length ? S.chat.map(msgHTML).join('') : `<div class="muted"><p>Ask in English or Hinglish. Every number is calculated from the connected sheets; causes are labelled confirmed or possible.</p><div class="chips">${['Why did CPV change vs last month?', 'Which cluster contributed most?', 'Delhi CPV high kyun hai?', 'What daily visits do we need for ₹200 CPV?', 'Month-end forecast', 'What if visits increase by 10%?', 'Which SHs have salary but no visits?', 'Excess or short manpower?', 'Why is the sheet number different from recalculated CPV?', 'Help'].map(s => `<button data-ask="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`}</div>
  <form class="composer" id="chatForm"><textarea id="chatIn" placeholder="e.g. Why did December CPV decrease?" aria-label="Question" ${has0 ? '' : 'disabled'}></textarea><button class="pri" ${has0 ? '' : 'disabled'} id="sendBtn">Ask</button></form></div></section>`;
};
const msgHTML = m => m.role === 'user' ? `<div class="msg u">${esc(m.content)}</div>` : `<div class="msg a">${md(m.content || '…')}</div>`;
function ask(question) {
  if (location.hash !== '#analyst') location.hash = 'analyst';
  let a; try { a = localAnswer(question); } catch (e) { a = 'Could not work that out: ' + e.message; console.error(e); }
  S.chat.push({ role: 'user', content: question }, { role: 'assistant', content: a });
  saveChat(); render();
}

/* ---------------- shell, routing, events ---------------- */
function renderStatusOnly(m) { const el = document.getElementById('st-' + m.id); if (el) el.textContent = m.progress; else if (location.hash.slice(1) !== 'connect' && !cur()) render(); }
function route() { const h = location.hash.slice(1); return PAGES.find(p => p[0] === h) ? h : 'overview'; }
function render() {
  const r = route();
  const showLogin = !S.ui.everSigned;
  $('#login').hidden = !showLogin; $('#app').hidden = showLogin; $('#side').hidden = showLogin;
  if (showLogin) { const c0 = CFG(); $('#lgSetup').open = !c0.googleClientId; $('#loginErr').textContent = S.ui.authErr || ''; return; }
  const lbl = Object.fromEntries(PAGES);
  $('#nav').innerHTML = NAV_GROUPS.map(([g, ks]) => `<div class="grp">${g}</div>` + ks.map(k => `<a href="#${k}" class="${k === r ? 'on' : ''}" ${k === r ? 'aria-current="page"' : ''}>${svgI(k)}<span>${lbl[k]}</span></a>`).join('')).join('');
  $('#pageTitle').textContent = lbl[r];
  document.body.classList.remove('nav-open');
  const rd = ready();
  $('#curSel').innerHTML = rd.length ? rd.map(m => `<option value="${esc(m.id)}" ${m.id === S.cur ? 'selected' : ''}>${esc(m.label)}</option>`).join('') : '<option>—</option>';
  $('#baseSel').innerHTML = '<option value="">none</option>' + rd.filter(m => m.id !== S.cur).map(m => `<option value="${esc(m.id)}" ${m.id === S.base ? 'selected' : ''}>${esc(m.label)}</option>`).join('');
  const c = cur(); $('#fresh').textContent = c ? 'Live · read ' + new Date(c.loadedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'No data'; $('#fresh').style.display = c ? '' : 'none';
  const keepScroll = r === 'analyst' && document.getElementById('msgs');
  try { main.innerHTML = P[r](); } catch (e) { main.innerHTML = `<section class="page"><p class="bad">Could not render this page: ${esc(e.message)}</p></section>`; console.error(e); }
  drawCharts();
  if (r === 'analyst') { const ms = $('#msgs'); if (ms) ms.scrollTop = ms.scrollHeight; }
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
$('#curSel').addEventListener('change', e => { S.cur = e.target.value; if (S.base === S.cur) S.base = null; pickDefaults(); render(); });
$('#baseSel').addEventListener('change', e => { S.base = e.target.value || null; render(); });
main.addEventListener('click', async e => {
  const t = e.target.closest('[data-act],[data-ask],[data-copy],th[data-sort]'); if (!t) return;
  if (t.dataset.sort) { const id = t.closest('table').dataset.tbl, k = t.dataset.sort; const st = S.sort[id]; S.sort[id] = { k, d: st && st.k === k ? -st.d : -1 }; render(); return; }
  if (t.dataset.ask) { ask(t.dataset.ask); return; }
  if (t.dataset.copy) { try { await navigator.clipboard.writeText(COPY[t.dataset.copy] || ''); t.textContent = 'Copied'; } catch (_) { t.textContent = 'Copy blocked — select the text instead'; } return; }
  const a = t.dataset.act, m = S.months.find(x => x.id === t.dataset.id);
  if (a === 'load' && m) loadMonth(m, m.status === 'ready');
  if (a === 'remove' && m) { S.months = S.months.filter(x => x !== m); regDel(m.id); pickDefaults(); render(); }
  if (a === 'dump') deepDump(cur());
  if (a === 'signin') { getToken().then(() => { S.ui.everSigned = true; }).then(() => S.months.filter(x => x.status !== 'ready' && x.status !== 'loading').forEach(x => loadMonth(x, false))).catch(er => { S.ui.authErr = errMsg(er); render(); }); }
  if (a === 'signout') signOut();
  if (a === 'clearChat') { S.chat = []; saveChat(); render(); }
    if (a === 'preview') { const c = cur(); const tab = t.dataset.tab; const ti = c.model.tabs.find(x => x.title === tab); S.ui.preview = { id: c.id, tab, rows: [], err: '' }; t.textContent = 'Reading…';
    try { S.ui.preview.rows = await values(c.id, `${q(tab)}!A1:${E.colLetter(Math.min(Math.max(ti.cols, 1), 40) - 1)}100`); } catch (er) { S.ui.preview.err = errMsg(er); } render(); }
});
main.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.ui) { S.ui[t.dataset.ui] = t.type === 'checkbox' ? t.checked : t.value; render(); }
  if (t.dataset.basis) { S.ui.basis = { ...S.ui.basis, [t.dataset.basis]: t.value }; render(); }
});
main.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'addForm') {
    const url = $('#url').value.trim(), sid = sidOf(url);
    if (!sid) { $('#url').setCustomValidity('That doesn’t look like a Google Sheets link.'); $('#url').reportValidity(); return; }
    let m = S.months.find(x => x.id === sid);
    if (!m) { m = { id: sid, url: url.startsWith('http') ? url : 'https://docs.google.com/spreadsheets/d/' + sid + '/edit', label: '', status: 'idle' }; S.months.push(m); }
    S.ui.authErr = ''; loadMonth(m, false);
  }
  if (e.target.id === 'cfgForm') { const f = new FormData(e.target); saveCfg({ googleClientId: f.get('googleClientId').trim() }); tokenClient = null; e.target.querySelector('button').textContent = 'Saved'; return; }
  if (e.target.id === 'chatForm') { const v = $('#chatIn').value.trim(); if (v) ask(v); }
  if (e.target.id === 'wiForm') { const f = new FormData(e.target); const g = k => f.get(k) === '' || f.get(k) == null ? undefined : +f.get(k);
    S.ui.wi = { cluster: f.get('cluster') || undefined, visitsPct: g('visitsPct'), costDelta: g('costDelta'), shChange: g('shChange'), keepVisits: !!f.get('keepVisits'), targetCPV: g('targetCPV') }; render(); }
});
main.addEventListener('keydown', e => { if (e.target.id === 'chatIn' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#chatForm').requestSubmit(); } });

// login page, logo fallback, mobile drawer
function startSignIn() {
  $('#loginErr').textContent = '';
  getToken().then(() => { S.ui.everSigned = true; const idle = S.months.filter(x => x.status !== 'ready' && x.status !== 'loading'); idle.forEach(x => loadMonth(x, false)); if (!S.months.length) location.hash = 'connect'; render(); })
    .catch(er => { S.ui.authErr = errMsg(er); render(); });
}
$('#loginBtn').addEventListener('click', startSignIn);
$('#outBtn').addEventListener('click', signOut);
$('#lgCfg').addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.target); const o = { ...(() => { try { return JSON.parse(localStorage.getItem('cpv.cfg') || '{}'); } catch (_) { return {}; } })() };
  for (const k of ['googleClientId']) { const v = String(f.get(k) || '').trim(); if (v) o[k] = v; } saveCfg(o); tokenClient = null; e.target.querySelector('button').textContent = 'Saved'; });
$('#menuBtn').addEventListener('click', () => document.body.classList.toggle('nav-open'));
$('#scrim').addEventListener('click', () => document.body.classList.remove('nav-open'));
document.querySelectorAll('.brandmark img').forEach(i => { const fail = () => i.closest('.brandmark').classList.add('nologo'); i.addEventListener('error', fail); if (i.complete && !i.naturalWidth) fail(); });
regLoad(); render();
}

/* CPV Analyst engine — pure functions, no I/O. Reads values fetched (read-only) from a monthly
   "Cost Per Visit" workbook and reproduces the sheet's own CPV logic. Nothing here writes anywhere. */
(function (root) {
  'use strict';

  const ERR_RE = /^#(REF!|N\/A|VALUE!|DIV\/0!|ERROR!|NAME\?|NUM!|NULL!)/i;
  const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

  const norm = h => String(h == null ? '' : h).toLowerCase().replace(/\s+/g, '');
  const isErr = v => typeof v === 'string' && ERR_RE.test(v.trim());

  function num(v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim();
    if (!s || isErr(s)) return null;
    if (/^(na|n\/a|–|-|—)$/i.test(s)) return null;
    let pct = s.endsWith('%');
    s = s.replace(/[₹,%\s]/g, '');
    if (s === '' || isNaN(+s)) return null;
    return pct ? +s / 100 : +s;
  }
  const n0 = v => num(v) || 0;
  const div = (a, b) => (b ? a / b : null);
  const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x || 0), 0);
  const median = a => { const s = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  function colLetter(i) { let s = ''; i++; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = (i - r - 1) / 26; } return s; }

  /* ---------- field dictionary for "CPV - B2C Actuals" (matched by header text, never by position) ---------- */
  // [key, label, matcher, occurrence, group, meaning]
  const F = [
    ['cluster', 'Cluster', 'sortedcluster', 0, 'id', 'Cluster name (row key)'],
    ['salary', 'Salary cost (all B2C)', 'salarycost', 0, 'cost', 'Salary MTD of active B2C SHs, from Summary of SH Mastersheet'],
    ['shs', '# SHs', '#shs', 0, 'people', 'Active B2C Service Heroes'],
    ['incentive', 'Incentive', 'incentiveamount', 0, 'cost', 'Typed-in incentive amount (sheet note: tentative, basis previous month)'],
    ['salPM', 'Salary – PM', 'salarycost-pm', 0, 'cost', 'Salary of SHs tagged PM'],
    ['salCM', 'Salary – CM', 'salarycost-cm', 0, 'cost', 'Salary of SHs tagged CM'],
    ['salAssure', 'Salary – Assure', 'salarycost-assure', 0, 'cost', 'Salary of SHs tagged Assure'],
    ['newSH', 'New SHs', 'new#sh', 0, 'people', 'Active SHs of type "New SH"'],
    ['training', 'SHs in training', '#shintraining', 0, 'people', 'Active SHs within 15 days of joining or "In Training"'],
    ['pmVisits', 'PM visits', 'preventivemaintenance', 0, 'visits', 'B2C preventive maintenance visits (Visits dump, cluster col M)'],
    ['cmVisits', 'CM visits', 'correctivemaintenance', 0, 'visits', 'B2C corrective maintenance visits (Visits dump, cluster col M)'],
    ['totalVisits', 'Total visits', 'totalvisits', 0, 'visits', 'PM + CM + MAAS visits'],
    ['schedulers', '# Schedulers', '#schedulers', 0, 'people', 'Schedulers allocated to the cluster'],
    ['schedPM', 'Schedulers – PM', 'schedulerspm', 0, 'cost', 'Scheduler cost for PM, pro-rated to days elapsed'],
    ['schedCM', 'Schedulers – CM', 'schedulerscm', 0, 'cost', 'Scheduler cost for CM, pro-rated'],
    ['reimb', 'Reimbursement (total)', 'reimbursement(ciel+sse)', 0, 'cost', 'Reimbursement, pro-rated'],
    ['bikesPM', 'Bikes – PM (#)', 'noofbikesb2cpm', 0, 'people', 'Bikes on PM'],
    ['bikesCM', 'Bikes – CM (#)', 'noofbikesb2ccm', 0, 'people', 'Bikes on CM'],
    ['bikePM', 'Bike leasing – PM', 'bikeleasingpm', 0, 'cost', '# bikes × ₹2,950 × days/31'],
    ['bikeCM', 'Bike leasing – CM', 'bikeleasingcm', 0, 'cost', '# bikes × ₹2,950 × days/31'],
    ['reimbPM', 'Reimbursement – PM', 'reimbursementb2c-pm', 0, 'cost', 'Reimbursement × PM share of visits (SH Analysis)'],
    ['reimbCM', 'Reimbursement – CM', 'reimbursementb2c-cm', 0, 'cost', 'Reimbursement × CM share'],
    ['reimbAssure', 'Reimbursement – Assure', 'reimbursementb2c-assure', 0, 'cost', 'Reimbursement × Assure share'],
    ['reimbB2B', 'Reimbursement – B2B', 'reimbursementb2b', 0, 'cost', 'Remainder of reimbursement'],
    ['shVisits', 'SH visits', 'technician(sse)', 0, 'visits', 'B2C visits by own SHs (cluster col N)'],
    ['vendorVisits', 'Vendor visits', 'vendor', 0, 'visits', 'B2C visits by vendors (EMP code starts "Vendor")'],
    ['vendorCost', 'Vendor cost', 'vendorcost', 0, 'cost', 'Vendor visits × vendor rate'],
    ['vendorRate', 'Vendor rate', 'vendorrates', 0, 'rate', 'Typed-in ₹ per vendor visit'],
    ['maasVisits', 'MAAS visits', 'maasvisits', 0, 'visits', 'MAAS visits (Visits dump, cluster col F)'],
    ['toolkit', 'Toolkit (total)', 'toolkit(**)', 0, 'cost', 'Toolkit amortisation (₹/SH/month)'],
    ['toolkitPM', 'Toolkit – PM', 'toolkit(**)-pm', 0, 'cost', ''],
    ['toolkitCM', 'Toolkit – CM', 'toolkit(**)-cm', 0, 'cost', ''],
    ['toolkitAssure', 'Toolkit – Assure', 'toolkit(**)-assure', 0, 'cost', ''],
    ['costTotalRaw', 'Total cost (before transfers)', 'totalcost', 0, 'cost', 'All components before salary transfers'],
    ['costPM', 'Total cost – PM', 'totalcost-pm', 0, 'cost', 'Salary PM + reimb PM + toolkit PM + vendor + schedulers PM + bike PM + incentive'],
    ['costCM', 'Total cost – CM', 'totalcost-cm', 0, 'cost', ''],
    ['costAssure', 'Total cost – Assure', 'totalcost-assure', 0, 'cost', 'Salary + reimb + toolkit for Assure'],
    ['costPMA', 'Cost B2C (PM+Assure) after transfers', 'totalcost-b2c(pm+assure)', 0, 'cost', 'PM + Assure cost + salary transfers in − out'],
    ['costCMB2C', 'Cost B2C CM', 'totalcost-b2ccm', 0, 'cost', ''],
    ['costB2C', 'Cost B2C (all) after transfers', /^costasof.*forb2c$/, 0, 'cost', 'All B2C cost + salary transfers in − out'],
    ['costWithB2B', 'Cost incl. B2B', /^costasof.*withb2b$/, 0, 'cost', ''],
    ['b2bCost', 'B2B cost', 'b2bcost', 0, 'cost', 'Salary + toolkit of B2B SHs + B2B reimbursement'],
    ['cpvBlended', 'CPV blended B2C (sheet)', 'costpervisitb2c(pm+cm+assure)', 0, 'cpv', 'Cost B2C ÷ total visits'],
    ['cpvVendor', 'CPV vendor (sheet)', 'costpervisit(vendor)', 0, 'cpv', ''],
    ['cpvInclB2B', 'CPV incl. B2B (sheet)', 'costpervisit(includingb2b)', 0, 'cpv', ''],
    ['cpvB2B', 'B2B CPV (sheet)', 'onlyb2bcostpervisit', 0, 'cpv', 'B2B cost ÷ B2B visits (_B2B_VisitMap)'],
    ['cpvPMAexNHC', 'CPV PM+Assure excl. NHC (sheet)', 'costpervisitb2c(pm+assure)', 0, 'cpv', 'Cost PM+Assure ÷ (PM + MAAS visits) − NHC CPV'],
    ['nhc', 'New hiring cost', 'newhiringcost', 0, 'cost', 'From Summary of SH Mastersheet (DOJ..DOJ+13 window)'],
    ['nhcCPV', 'New-hire CPV', 'newhirecpv', 0, 'cpv', 'NHC ÷ (PM + MAAS visits)'],
    ['cpvHeadline', 'CPV — NHC + PM + Assure (sheet)', 'cpv--nhc+pm+assure', 0, 'cpv', 'Headline KPI, pulled from Visits Analysis View'],
  ];

  function mapHeaders(headerRow, defs) {
    const h = headerRow.map(norm);
    const map = {}, missing = [];
    for (const [key, label, m, occ] of defs) {
      let seen = 0, idx = -1;
      for (let i = 0; i < h.length; i++) {
        const ok = m instanceof RegExp ? m.test(h[i]) : h[i] === m;
        if (ok) { if (seen === occ) { idx = i; break; } seen++; }
      }
      if (idx >= 0) map[key] = idx; else missing.push(label);
    }
    return { map, missing };
  }

  function findRow(rows, pred, max = 40) {
    for (let i = 0; i < Math.min(rows.length, max); i++) if ((rows[i] || []).some(pred)) return i;
    return -1;
  }

  /* ---------- tab parsers ---------- */
  function parseCPV(rows) {
    const out = { clusters: [], total: null, warnings: [], headerRow: -1, map: {}, missing: [], textCells: [] };
    const hi = findRow(rows, c => norm(c) === 'sortedcluster');
    if (hi < 0) { out.warnings.push('Could not find the "Sorted Cluster" header row in the CPV tab.'); return out; }
    out.headerRow = hi;
    const { map, missing } = mapHeaders(rows[hi], F);
    out.map = map; out.missing = missing;
    if (missing.length) out.warnings.push('CPV tab columns not found (renamed or removed): ' + missing.join(', '));
    const cc = map.cluster;
    let owner = '';
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const name = String(row[cc] || '').trim();
      if (cc > 0 && String(row[0] || '').trim()) owner = String(row[0]).trim();
      if (!name) continue;
      const rec = { owner, cluster: name, row: r + 1 };
      for (const k in map) if (k !== 'cluster') {
        const raw = row[map[k]];
        rec[k] = num(raw);
        if (raw != null && raw !== '' && rec[k] == null && !isErr(raw) && F.find(f => f[0] === k)[4] !== 'id')
          out.textCells.push({ cluster: name, field: k, value: String(raw), cell: colLetter(map[k]) + (r + 1) });
      }
      if (norm(name) === 'total') { out.total = rec; break; }
      out.clusters.push(rec);
    }
    return out;
  }

  function parseTransfers(rows) {
    const hi = findRow(rows, c => norm(c) === 'homecluster');
    if (hi < 0) return null;
    const h = rows[hi].map(norm);
    const ci = k => h.findIndex(x => x.startsWith(k));
    const iHome = ci('homecluster'), iTo = ci('movedto'), iAmt = ci('amount'), iBooked = ci('bookedsalary'), iEff = ci('effectivetransfer'), iName = ci('name'), iCode = ci('empcode');
    const list = [];
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || []; if (!row[iHome]) continue;
      list.push({ from: String(row[iHome]).trim(), to: String(row[iTo] || '').trim(), code: String(row[iCode] || ''), name: String(row[iName] || ''),
        scriptAmt: n0(row[iAmt]), booked: n0(row[iBooked]), amount: n0(row[iEff]) });
    }
    return list;
  }

  function parseMaps(rows) {
    const m = {};
    for (const row of rows || []) { const k = norm(row && row[0]); if (k) m[k] = row[1]; }
    const d = s => { if (!s) return null; const t = Date.parse(String(s).replace(/-/g, ' ')); return isNaN(t) ? null : new Date(t); };
    return {
      monthStart: d(m['monthstart']), dataThrough: d(m['datathrough']), daysInMonth: num(m['daysinmonth']), daysElapsed: num(m['dayselapsed']),
      monthClosed: String(m['monthclosed?'] || '').toUpperCase() === 'TRUE', otherCostPct: num(m['othercost%(onsalary+toolkit)']),
      clusterList: (rows || []).slice(1).map(r => r && r[3]).filter(Boolean).map(s => String(s).trim()),
    };
  }

  function parseVAV(rows) {
    const hi = findRow(rows, c => norm(c) === 'cluster' , 15);
    if (hi < 0) return {};
    const h = rows[hi].map(norm), ci = (k, o = 0) => { let s = 0; for (let i = 0; i < h.length; i++) if (h[i] === k) { if (s === o) return i; s++; } return -1; };
    const cols = { activeSH: ci('active#shb2c'), pmDue: ci('#pmdue↗'), pmDone: ci('#pmdone↗'), pctPM: ci('%pmdone'), manDays: ci('mandays'), pmManDays: ci('pmmandays'),
      vdayPM: ci('v/daypm'), vdayBlended: ci('v/dayblended'), shRequired: ci('shrequried') >= 0 ? ci('shrequried') : ci('shrequired'), buffer: ci('buffersh'), load: ci('load/sh'),
      cpvPMNHC: ci('cpv--pm+nhc'), torquePM: ci('torque-pm'), visitsAdj: ci('totalvisits(adj)pm+tm') };
    const out = {};
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || []; const name = String(row[h.indexOf('cluster')] || '').trim(); if (!name) continue;
      const o = {}; for (const k in cols) o[k] = cols[k] >= 0 ? num(row[cols[k]]) : null;
      out[name] = o;
    }
    return out;
  }

  function parseDaily(rows) {
    const hi = findRow(rows, c => norm(c) === 'technicianname', 20);
    if (hi < 0) return null;
    const h = rows[hi].map(norm);
    const dayCols = []; for (let i = 0; i < h.length; i++) if (/^\d{1,2}$/.test(h[i])) dayCols.push([+h[i], i]);
    const iName = h.indexOf('technicianname'), iType = h.indexOf('type'), iCl = h.indexOf('cluster');
    const iPM = h.indexOf('pm'), iCM = h.indexOf('cm'), iTot = h.indexOf('total'), iDays = h.findIndex(x => x.startsWith('days>0')), iSec = h.findIndex(x => x.startsWith('secondary'));
    let totals = null; const emps = [];
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || []; const name = String(row[iName] || '').trim(); if (!name) continue;
      const days = dayCols.map(([d, i]) => num(row[i]));
      if (/daily total/i.test(name)) { totals = days; continue; }
      emps.push({ name, type: String(row[iType] || ''), cluster: String(row[iCl] || '').trim(), days, pm: n0(row[iPM]), cm: n0(row[iCM]), total: n0(row[iTot]), activeDays: n0(row[iDays]), secondary: n0(row[iSec]) });
    }
    return { totals, emps, nDays: dayCols.length };
  }

  function parseMaster(rows) {
    const hi = findRow(rows, c => norm(c) === 'employeename', 10);
    if (hi < 0) return null;
    const h = rows[hi].map(norm), ci = k => h.indexOf(k);
    const c = { code: ci('code'), name: ci('employeename'), cluster: ci('locationname'), doj: ci('finaldoj'), doe: ci('finaldoe'), typeSH: ci('typeofsh'), training: ci('trainingstatus'),
      status: ci('status'), salaryMTD: ci('salaryforactualdays'), toolkit: ci('toolkit'), team: ci('team'), ctc: ci('totalctc'), lop: ci('lop') };
    const list = [];
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || []; if (!row[c.name] && !row[c.code]) continue;
      list.push({ row: r + 1, code: String(row[c.code] || '').trim(), name: String(row[c.name] || '').trim(), cluster: String(row[c.cluster] || '').trim(),
        doj: row[c.doj] || '', doe: row[c.doe] || '', typeSH: row[c.typeSH] || '', training: row[c.training] || '', status: String(row[c.status] || '').trim(),
        salaryMTD: n0(row[c.salaryMTD]), toolkit: n0(row[c.toolkit]), team: String(row[c.team] || '').trim(), ctc: n0(row[c.ctc]) });
    }
    return list;
  }

  function parseHistorical(rows) {
    if (!rows || !rows.length) return null;
    const mi = findRow(rows, c => MONTHS.some(m => norm(c).startsWith(m)), 6); if (mi < 0) return null;
    const months = []; let cur = null;
    rows[mi].forEach((c, i) => { const s = String(c || '').trim(); if (s) cur = s; if (i > 0 && cur) months[i] = cur; });
    const sub = rows[mi + 1] || [];
    const series = {};
    for (let r = mi + 2; r < rows.length; r++) {
      const row = rows[r] || []; const cl = String(row[0] || '').trim(); if (!cl || /^notes/i.test(cl) || cl.startsWith('•')) continue;
      series[cl] = [];
      for (let i = 1; i < row.length; i++) if (months[i]) series[cl].push({ month: months[i], kind: String(sub[i] || ''), value: num(row[i]) });
    }
    return { series, months: [...new Set(months.filter(Boolean))] };
  }

  /* ---------- model ---------- */
  function monthFromTitle(t) {
    const m = String(t || '').toLowerCase().match(new RegExp('(' + MONTHS.join('|') + ')\\s*[-\']?\\s*(\\d{4})'));
    return m ? { month: MONTHS.indexOf(m[1]), year: +m[2], label: m[1][0].toUpperCase() + m[1].slice(1) + ' ' + m[2] } : null;
  }

  // Which components the sheet books for elapsed days only vs as a full-month amount (observed in formulas; editable in the app)
  const BASIS = { salary: 'prorated', schedulers: 'prorated', bike: 'prorated', reimbursement: 'prorated', toolkit: 'fullMonth', incentive: 'fullMonth', vendor: 'perVisit', transfer: 'prorated' };

  function components(c, scope) {
    if (scope === 'blended') return [
      ['Salary', 'salary', c.salary], ['Incentive', 'incentive', c.incentive], ['Reimbursement', 'reimbursement', n0(c.reimbPM) + n0(c.reimbCM) + n0(c.reimbAssure)],
      ['Toolkit', 'toolkit', c.toolkit], ['Vendor', 'vendor', c.vendorCost], ['Schedulers', 'schedulers', n0(c.schedPM) + n0(c.schedCM)],
      ['Bike leasing', 'bike', n0(c.bikePM) + n0(c.bikeCM)], ['Net salary transfer', 'transfer', c.transferNet]];
    return [
      ['Salary (PM + Assure)', 'salary', n0(c.salPM) + n0(c.salAssure)], ['Incentive', 'incentive', c.incentive], ['Reimbursement (PM + Assure)', 'reimbursement', n0(c.reimbPM) + n0(c.reimbAssure)],
      ['Toolkit (PM + Assure)', 'toolkit', n0(c.toolkitPM) + n0(c.toolkitAssure)], ['Vendor', 'vendor', c.vendorCost], ['Schedulers (PM)', 'schedulers', c.schedPM],
      ['Bike leasing (PM)', 'bike', c.bikePM], ['Net salary transfer', 'transfer', c.transferNet]];
  }

  function buildModel(input) {
    // input: {title, spreadsheetId, tabs:[{title,hidden,rows,cols}], values:{cpv, transfers, maps, vav, daily, master, visitmap, hist, b2b}, formulas:{cpv: [[...]]}, headScan:{tab:rows}}
    const v = input.values || {};
    const W = [];
    const cpv = parseCPV(v.cpv || []);
    W.push(...cpv.warnings);
    const transfers = v.transfers ? parseTransfers(v.transfers) : null;
    if (!transfers) W.push('No _Salary_Transfer_Adj tab: "before transfer" view equals "after transfer", and any transfer shows as unexplained cost.');
    const maps = parseMaps(v.maps);
    const vav = v.vav ? parseVAV(v.vav) : {};
    const daily = v.daily ? parseDaily(v.daily) : null;
    const master = v.master ? parseMaster(v.master) : null;
    const hist = v.hist ? parseHistorical(v.hist) : null;
    const b2bVisits = {};
    for (const row of (v.visitmap || []).slice(1)) { const k = String(row && row[0] || '').trim(); if (k) b2bVisits[k] = (b2bVisits[k] || 0) + 1; }

    const mt = monthFromTitle(input.title) || (maps.monthStart ? { month: maps.monthStart.getMonth(), year: maps.monthStart.getFullYear(), label: MONTHS[maps.monthStart.getMonth()].replace(/^./, s => s.toUpperCase()) + ' ' + maps.monthStart.getFullYear() } : null);
    const daysInMonth = maps.daysInMonth || (mt ? new Date(mt.year, mt.month + 1, 0).getDate() : 30);
    let daysElapsed = maps.daysElapsed;
    if (daysElapsed == null && maps.dataThrough) daysElapsed = maps.dataThrough.getDate();
    if (daysElapsed == null) daysElapsed = daysInMonth;
    const closed = maps.monthClosed || daysElapsed >= daysInMonth;

    for (const c of cpv.clusters.concat(cpv.total ? [cpv.total] : [])) {
      const isTot = c === cpv.total;
      const tin = transfers ? sum(transfers.filter(t => isTot || t.to === c.cluster), t => isTot ? 0 : t.amount) : 0;
      const tout = transfers ? sum(transfers.filter(t => isTot || t.from === c.cluster), t => isTot ? 0 : t.amount) : 0;
      c.transferIn = tin; c.transferOut = tout; c.transferNet = tin - tout;
      c.hv = n0(c.pmVisits) + n0(c.maasVisits); // denominator of the headline CPV in the sheet
      c.costPMAbefore = c.costPMA != null ? c.costPMA - c.transferNet : null;
      c.costB2Cbefore = c.costB2C != null ? c.costB2C - c.transferNet : null;
      c.calc = {
        headline: div(n0(c.costPMA), c.hv), headlineBefore: div(n0(c.costPMAbefore), c.hv), nhcCPV: div(n0(c.nhc), c.hv),
        blended: div(n0(c.costB2C), n0(c.totalVisits)), blendedBefore: div(n0(c.costB2Cbefore), n0(c.totalVisits)),
      };
      c.calc.exNHC = c.calc.headline != null ? c.calc.headline - n0(c.calc.nhcCPV) : null;
      c.b2bVisits = isTot ? sum(Object.values(b2bVisits)) : (b2bVisits[c.cluster] || 0);
      c.calc.b2b = div(n0(c.b2bCost), c.b2bVisits);
      c.prod = vav[c.cluster] || null;
      const comp = components(c, 'headline');
      c.compSum = sum(comp, x => n0(x[2]));
      c.residual = n0(c.costPMA) - c.compSum;
    }
    // totals recomputed from clusters (the sheet's total row is kept separately for reconciliation)
    const T = { cluster: 'All clusters', owner: '' };
    const keys = ['salary','incentive','salPM','salCM','salAssure','pmVisits','cmVisits','maasVisits','totalVisits','schedPM','schedCM','reimbPM','reimbCM','reimbAssure','reimbB2B','bikePM','bikeCM','vendorVisits','vendorCost','shVisits','toolkit','toolkitPM','toolkitCM','toolkitAssure','costPM','costCM','costAssure','costPMA','costB2C','b2bCost','nhc','shs','newSH','training','transferIn','transferOut','transferNet','costPMAbefore','costB2Cbefore','hv','b2bVisits','compSum','residual'];
    for (const k of keys) T[k] = sum(cpv.clusters, c => n0(c[k]));
    T.calc = { headline: div(T.costPMA, T.hv), headlineBefore: div(T.costPMAbefore, T.hv), nhcCPV: div(T.nhc, T.hv), blended: div(T.costB2C, T.totalVisits), b2b: div(T.b2bCost, T.b2bVisits) };
    T.calc.exNHC = T.calc.headline - n0(T.calc.nhcCPV);
    T.sheet = cpv.total;

    // employees: daily view joined to mastersheet by normalised name
    const employees = [];
    if (daily) {
      const byName = {}; (master || []).forEach(m => { const k = m.name.toLowerCase().replace(/[^a-z]/g, ''); (byName[k] = byName[k] || []).push(m); });
      for (const e of daily.emps) {
        const k = e.name.toLowerCase().replace(/[^a-z]/g, ''); const cand = byName[k] || [];
        const m = cand.find(x => /^active$/i.test(x.status)) || cand[0] || null;
        employees.push({ ...e, code: m ? m.code : '', salaryMTD: m ? m.salaryMTD : null, status: m ? m.status : 'Not in Mastersheet', doj: m ? m.doj : '', training: m ? m.training : '', team: m ? m.team : '', typeSH: m ? m.typeSH : '',
          perDay: div(e.total, e.activeDays), salaryPerVisit: m && e.total ? m.salaryMTD / e.total : null, matched: !!m, ambiguous: cand.length > 1 });
      }
    }

    return { title: input.title, spreadsheetId: input.spreadsheetId, month: mt, daysInMonth, daysElapsed, closed, dataThrough: maps.dataThrough, maps,
      clusters: cpv.clusters, total: T, sheetTotal: cpv.total, cpv, transfers: transfers || [], vav, daily, master: master || [], employees, hist, b2bVisits, warnings: W, tabs: input.tabs || [], input };
  }

  /* ---------- month-on-month root cause (exact, additive decomposition) ---------- */
  function scopeCV(c, metric) { return metric === 'blended' ? { C: n0(c.costB2C), V: n0(c.totalVisits), comps: components(c, 'blended') } : { C: n0(c.costPMA), V: n0(c.hv), comps: components(c, 'headline') }; }

  function compare(base, cur, opts = {}) {
    const metric = opts.metric || 'headline', only = opts.cluster ? String(opts.cluster).toLowerCase() : null;
    // Costs in an open month cover elapsed days only, so both months are put on a per-day basis.
    // CPV is unchanged by this; it only makes cost and visit movements comparable.
    const d0 = base.closed ? base.daysInMonth : base.daysElapsed, d1 = cur.closed ? cur.daysInMonth : cur.daysElapsed;
    const pick = m => m.clusters.filter(c => !only || c.cluster.toLowerCase() === only);
    const b = pick(base), a = pick(cur);
    const names = [...new Set(b.map(c => c.cluster).concat(a.map(c => c.cluster)))];
    const agg = (list, d) => { const out = { C: 0, V: 0, comps: {} }; for (const c of list) { const s = scopeCV(c, metric); out.C += s.C / d; out.V += s.V / d; for (const [lbl, , val] of s.comps) out.comps[lbl] = (out.comps[lbl] || 0) + n0(val) / d; } out.comps['Other / unexplained'] = out.C - sum(Object.values(out.comps)); return out; };
    const B = agg(b, d0), A = agg(a, d1);
    const cpv0 = div(B.C, B.V), cpv1 = div(A.C, A.V);
    if (cpv0 == null || cpv1 == null) return { error: 'No visits in one of the months for this scope.', cpv0, cpv1 };
    const delta = cpv1 - cpv0;
    const costEffect = (A.C - B.C) / A.V, volumeEffect = B.C / A.V - cpv0;
    const compEffects = Object.keys({ ...B.comps, ...A.comps }).map(k => {
      const basisKey = (components({}, metric).find(x => x[0] === k) || [])[1];
      return { component: k, base: n0(B.comps[k]) * d0, current: n0(A.comps[k]) * d1, perDayBase: n0(B.comps[k]), perDayCur: n0(A.comps[k]), effect: (n0(A.comps[k]) - n0(B.comps[k])) / A.V, basis: BASIS[basisKey] || '' };
    }).filter(x => Math.abs(x.effect) > 0.005 || x.base || x.current).sort((x, y) => Math.abs(y.effect) - Math.abs(x.effect));
    const clusterContrib = names.map(n => {
      const cb = b.find(c => c.cluster === n), ca = a.find(c => c.cluster === n);
      const sb = cb ? scopeCV(cb, metric) : { C: 0, V: 0 }, sa = ca ? scopeCV(ca, metric) : { C: 0, V: 0 };
      const dC = sa.C / d1 - sb.C / d0, dV = sa.V / d1 - sb.V / d0;
      return { cluster: n, owner: (ca || cb).owner, cpv0: div(sb.C, sb.V), cpv1: div(sa.C, sa.V), cost0: sb.C, cost1: sa.C, visits0: sb.V, visits1: sa.V,
        costPart: dC / A.V, volumePart: -cpv0 * dV / A.V, contribution: (dC - cpv0 * dV) / A.V, status: !cb ? 'new in current month' : !ca ? 'missing in current month' : '' };
    }).sort((x, y) => Math.abs(y.contribution) - Math.abs(x.contribution));
    return { metric, cluster: opts.cluster || null, base: base.month && base.month.label, current: cur.month && cur.month.label, daysBase: d0, daysCur: d1,
      cpv0, cpv1, delta, pct: delta / cpv0, cost0: B.C * d0, cost1: A.C * d1, visits0: B.V * d0, visits1: A.V * d1, costPerDay0: B.C, costPerDay1: A.C, visitsPerDay0: B.V, visitsPerDay1: A.V,
      costEffect, volumeEffect, compEffects, clusterContrib, check: costEffect + volumeEffect - delta };
  }

  /* ---------- forecasting ---------- */
  function dailySeries(m, cluster) {
    if (!m.daily) return null;
    if (!cluster) return m.daily.totals;
    const emps = m.daily.emps.filter(e => e.cluster.toLowerCase() === cluster.toLowerCase());
    if (!emps.length) return null;
    return m.daily.totals.map((_, i) => sum(emps, e => n0(e.days[i])));
  }

  function forecast(m, opts = {}) {
    const basis = { ...BASIS, ...(opts.basis || {}) };
    const c = opts.cluster ? m.clusters.find(x => x.cluster.toLowerCase() === String(opts.cluster).toLowerCase()) : m.total;
    if (!c) return { error: 'Cluster not found: ' + opts.cluster };
    const D = m.daysInMonth, d = Math.min(m.daysElapsed, D);
    const series = dailySeries(m, opts.cluster);
    const y = m.month ? m.month.year : new Date().getFullYear(), mo = m.month ? m.month.month : 0;
    const isSun = day => new Date(y, mo, day).getDay() === 0;
    let wk = null, sun = null, wkLow = null, wkHigh = null, ratio = null, remWk = 0, remSun = 0, nextDay = null;
    if (series && !m.closed) {
      const seen = series.slice(0, d).map((x, i) => ({ day: i + 1, v: n0(x) }));
      const wkDays = seen.filter(s => !isSun(s.day) && s.v > 0).slice(-10), sunDays = seen.filter(s => isSun(s.day));
      wk = wkDays.length ? sum(wkDays, s => s.v) / wkDays.length : 0; sun = sunDays.length ? sum(sunDays, s => s.v) / sunDays.length : 0;
      const vals = wkDays.map(s => s.v).sort((a, b) => a - b); wkLow = vals.length ? vals[Math.floor(vals.length * 0.2)] : wk; wkHigh = vals.length ? vals[Math.ceil(vals.length * 0.8) - 1] : wk;
      const seenTot = sum(seen, s => s.v); ratio = seenTot ? c.hv / seenTot : 0; // daily view counts all visit types; scale to PM+MAAS
      for (let day = d + 1; day <= D; day++) isSun(day) ? remSun++ : remWk++;
      nextDay = d < D ? { day: d + 1, sunday: isSun(d + 1), visits: (isSun(d + 1) ? sun : wk) * ratio } : null;
    }
    const scale = { prorated: D / d, fullMonth: 1, perVisit: null };
    const proj = (wkRate) => {
      const remVisits = m.closed || ratio == null ? 0 : (remWk * wkRate + remSun * sun) * ratio;
      const Vend = c.hv + remVisits;
      const comps = components(c, 'headline').map(([label, key, val]) => {
        const b = basis[key]; const f = b === 'perVisit' ? (c.hv ? Vend / c.hv : 1) : (m.closed ? 1 : scale[b] || 1);
        return { label, basis: b, mtd: n0(val), monthEnd: n0(val) * f };
      });
      const resid = n0(c.residual) * (m.closed ? 1 : D / d);
      const Cend = sum(comps, x => x.monthEnd) + resid;
      return { visitsEnd: Vend, costEnd: Cend, cpvEnd: div(Cend, Vend), comps, remVisits };
    };
    const base = proj(wk || 0), low = proj(wkLow || 0), high = proj(wkHigh || 0);
    const target = opts.targetCPV ? (() => { const need = base.costEnd / opts.targetCPV; const rem = need - c.hv; const days = remWk + remSun; return { targetCPV: opts.targetCPV, visitsNeeded: need, remainingNeeded: rem, perRemainingDay: days ? rem / days : null, vsPlanPerDay: days ? (rem - base.remVisits) / days : null }; })() : null;
    return { scope: opts.cluster || 'All clusters', daysElapsed: d, daysInMonth: D, closed: m.closed, mtd: { visits: c.hv, cost: n0(c.costPMA), cpv: c.calc.headline },
      dailyRate: { weekday: wk, sunday: sun, ratioToPMplusMAAS: ratio, weekdayLow: wkLow, weekdayHigh: wkHigh }, remainingDays: { weekdays: remWk, sundays: remSun },
      monthEnd: base, range: { low: high.cpvEnd, high: low.cpvEnd }, nextDay, target, basis,
      assumptions: ['Remaining visits = recent weekday average (last 10 working days) and Sunday average from SH_Daily_View_Total(All), scaled to PM+MAAS visits by the MTD ratio ' + (ratio != null ? ratio.toFixed(3) : 'n/a') + '. No holiday calendar.',
        'Cost basis: ' + Object.entries(basis).map(([k, b]) => k + ' = ' + b).join(', ') + '. Pro-rated items scale by ' + D + '/' + d + '; full-month items stay as booked; vendor scales with visits.',
        'Range uses the 20th–80th percentile of recent weekday volume.'] };
  }

  function whatIf(m, s = {}) {
    const c = s.cluster ? m.clusters.find(x => x.cluster.toLowerCase() === String(s.cluster).toLowerCase()) : m.total;
    if (!c) return { error: 'Cluster not found' };
    const C = n0(c.costPMA), V = c.hv, cpv = div(C, V);
    let C2 = C, V2 = V; const notes = [];
    if (s.visitsPct) { V2 *= 1 + s.visitsPct / 100; notes.push('Visits ' + (s.visitsPct > 0 ? '+' : '') + s.visitsPct + '%'); }
    if (s.costDelta) { C2 += s.costDelta; notes.push('Cost ' + (s.costDelta > 0 ? '+' : '') + '₹' + Math.round(s.costDelta).toLocaleString('en-IN')); }
    if (s.shChange) {
      const perSH = c.shs ? (n0(c.salPM) + n0(c.salAssure) + n0(c.toolkitPM) + n0(c.toolkitAssure)) / c.shs : 0;
      C2 += s.shChange * perSH;
      const vday = c.prod && c.prod.vdayPM ? c.prod.vdayPM : null;
      if (s.keepVisits) notes.push(s.shChange + ' SH, visits redistributed to remaining SHs (no visit loss)');
      else if (vday) { const lost = s.shChange * vday * (m.closed ? m.daysInMonth : m.daysElapsed); V2 += lost; notes.push(s.shChange + ' SH at ' + vday.toFixed(2) + ' visits/man-day × ' + (m.closed ? m.daysInMonth : m.daysElapsed) + ' days'); }
      notes.push('Cost per SH (salary + toolkit, PM+Assure, MTD) ₹' + Math.round(perSH).toLocaleString('en-IN'));
    }
    const out = { scope: s.cluster || 'All clusters', actual: { cost: C, visits: V, cpv }, scenario: { cost: C2, visits: V2, cpv: div(C2, V2) }, notes, label: 'Hypothetical — not a forecast' };
    if (s.targetCPV) out.visitsForTarget = { targetCPV: s.targetCPV, visitsNeeded: C2 / s.targetCPV, extraVisits: C2 / s.targetCPV - V2 };
    return out;
  }

  /* ---------- employee intelligence ---------- */
  function employeeView(m, cluster) {
    const list = m.employees.filter(e => !cluster || e.cluster.toLowerCase() === cluster.toLowerCase());
    const byCl = {};
    for (const e of m.employees) if (e.activeDays >= 3 && e.perDay != null) (byCl[e.cluster] = byCl[e.cluster] || []).push(e.perDay);
    const med = {}; for (const k in byCl) med[k] = median(byCl[k]);
    const asOf = m.dataThrough || new Date();
    return list.map(e => {
      const dojT = Date.parse(String(e.doj).replace(/-/g, ' ')); const tenure = isNaN(dojT) ? null : Math.floor((asOf - dojT) / 864e5);
      const flags = [];
      const isNew = tenure != null && tenure < 15, inTraining = /training/i.test(e.training) && !/completed/i.test(e.training);
      if (!e.matched) flags.push('Not found in All SH Mastersheet (name match)');
      if (e.ambiguous) flags.push('Name matches more than one Mastersheet row');
      const cm = med[e.cluster];
      if (e.activeDays >= 5 && cm && e.perDay < 0.6 * cm && !isNew && !inTraining) flags.push('Visits/active day ' + e.perDay.toFixed(1) + ' vs cluster median ' + cm.toFixed(1));
      if (e.matched && /^active$/i.test(e.status) && e.total === 0 && e.salaryMTD > 0) flags.push('Salary booked with no visits' + (isNew || inTraining ? ' (new / in training)' : ''));
      if (e.matched && !/^active$/i.test(e.status) && e.total > 0) flags.push('Visits logged but Mastersheet status is "' + e.status + '"');
      return { ...e, tenureDays: tenure, isNew, inTraining, clusterMedianPerDay: cm || null, flags };
    });
  }

  /* ---------- data quality audit ---------- */
  function audit(m, extra = {}) {
    const out = []; const add = (sev, title, o) => out.push({ severity: sev, title, ...o });
    const fmt = x => '₹' + Math.round(x).toLocaleString('en-IN');
    // 1. formula errors in every fetched range and header scan
    const scan = (tab, rows, startRow = 1, startCol = 0) => (rows || []).forEach((r, i) => (r || []).forEach((v, j) => { if (isErr(v)) add('high', String(v).trim() + ' error', { sheet: tab, location: colLetter(startCol + j) + (startRow + i), impact: null, reason: 'A formula refers to a deleted range, a missing lookup value or a broken IMPORTRANGE.', suggestion: 'Open the cell, check its references; if the column is unused, clear it.' }); }));
    for (const [tab, rows] of Object.entries(extra.allRanges || {})) scan(tab, rows);
    // collapse duplicate error rows by sheet+type
    const grouped = {}; for (const e of out.splice(0)) { const k = e.sheet + '|' + e.title; (grouped[k] = grouped[k] || { ...e, cells: [] }).cells.push(e.location); }
    for (const g of Object.values(grouped)) { g.location = g.cells.length > 6 ? g.cells.slice(0, 6).join(', ') + ' +' + (g.cells.length - 6) + ' more' : g.cells.join(', '); g.count = g.cells.length; delete g.cells; out.push(g); }

    // 2. recomputation vs sheet
    for (const c of m.clusters) {
      if (c.cpvHeadline != null && c.calc.headline != null && Math.abs(c.cpvHeadline - c.calc.headline) > 1.5)
        add('medium', 'Headline CPV differs from recomputation', { sheet: 'CPV - B2C Actuals', location: c.cluster + ' (row ' + c.row + ')', impact: null, detail: 'Sheet ₹' + c.cpvHeadline.toFixed(0) + ' vs cost ÷ (PM + MAAS visits) = ₹' + c.calc.headline.toFixed(1), reason: 'The headline column is pulled from Visits Analysis View, which may use a different visit base (e.g. torque-adjusted visits).', suggestion: 'Confirm which visit base the KPI should use.' });
      if (Math.abs(c.residual) > 5) add('low', 'Cost components do not add up to PM+Assure cost', { sheet: 'CPV - B2C Actuals', location: c.cluster + ' (row ' + c.row + ')', impact: c.residual, detail: 'Unexplained ' + fmt(c.residual), reason: 'A component outside the standard formula, or a transfer not listed in _Salary_Transfer_Adj.', suggestion: 'Check the Total Cost formula for this row.' });
    }
    if (m.sheetTotal) {
      const T = m.total, S = m.sheetTotal;
      for (const [k, lbl] of [['costPMA', 'Cost PM+Assure'], ['costB2C', 'Cost B2C'], ['totalVisits', 'Total visits'], ['pmVisits', 'PM visits'], ['salary', 'Salary']])
        if (S[k] != null && Math.abs(S[k] - T[k]) > 2) add('medium', 'Total row ≠ sum of clusters: ' + lbl, { sheet: 'CPV - B2C Actuals', location: 'Total row ' + S.row, impact: S[k] - T[k], detail: 'Total row ' + Math.round(S[k]).toLocaleString('en-IN') + ' vs sum ' + Math.round(T[k]).toLocaleString('en-IN'), reason: 'Total row range excludes some clusters, or uses a different formula.', suggestion: 'Check the SUM range on the Total row.' });
      if (S.cpvHeadline != null && Math.abs(S.cpvHeadline - T.calc.headline) > 0.5) add('low', 'Total headline CPV vs recomputation', { sheet: 'CPV - B2C Actuals', location: 'Total row', detail: 'Sheet ₹' + S.cpvHeadline + ' vs ' + fmt(T.costPMA) + ' ÷ ' + T.hv.toLocaleString('en-IN') + ' visits = ₹' + T.calc.headline.toFixed(2), impact: null, reason: 'Sheet takes the figure from Visits Analysis View; small gaps usually come from a different visit base or rounding.', suggestion: 'Agree one definition for the reported KPI.' });
    }
    // 3. cost without visits / visits without cost
    for (const c of m.clusters) {
      if (n0(c.costPMA) > 0 && c.hv === 0) add('high', 'Cost with no PM/MAAS visits', { sheet: 'CPV - B2C Actuals', location: c.cluster, impact: c.costPMA, detail: fmt(c.costPMA) + ' of PM+Assure cost, 0 visits (' + n0(c.shs) + ' SH)', reason: 'New cluster ramping up, SHs mapped to the wrong cluster, or visits logged under another cluster name.', suggestion: 'Check SH location in All SH Mastersheet vs the cluster in Visits dump.' });
      if (c.hv > 0 && !n0(c.costPMA)) add('high', 'Visits with no mapped cost', { sheet: 'CPV - B2C Actuals', location: c.cluster, impact: null, detail: c.hv + ' visits, ₹0 cost', reason: 'Visits by SHs whose salary sits in another cluster, or a cluster missing from Summary of SH Mastersheet.', suggestion: 'Map the SHs doing these visits to this cluster or transfer salary.' });
    }
    for (const t of m.cpv.textCells) add('low', 'Text in a numeric column', { sheet: 'CPV - B2C Actuals', location: t.cell + ' (' + t.cluster + ')', impact: null, detail: '"' + t.value + '" in ' + t.field, reason: 'IFERROR fallback returns text.', suggestion: 'Return 0 or blank so totals and charts stay numeric.' });
    // 4. incentive outliers
    const withV = m.clusters.filter(c => c.hv > 0 && n0(c.incentive) > 0);
    const medInc = median(withV.map(c => c.incentive / c.hv));
    for (const c of withV) if (medInc && c.incentive / c.hv > 4 * medInc && c.incentive > 5000)
      add('medium', 'Incentive unusually high for visit volume', { sheet: 'CPV - B2C Actuals', location: c.cluster + ' · Incentive Amount', impact: c.incentive - medInc * c.hv, detail: fmt(c.incentive) + ' on ' + c.hv + ' visits = ₹' + (c.incentive / c.hv).toFixed(0) + '/visit vs median ₹' + medInc.toFixed(0), reason: 'Incentive is typed in from the previous month; the SH may have moved or the amount belongs to another cluster.', suggestion: 'Confirm the incentive allocation for this cluster.' });
    for (const c of m.clusters) if (c.hv === 0 && n0(c.incentive) > 0) add('medium', 'Incentive booked with no visits', { sheet: 'CPV - B2C Actuals', location: c.cluster, impact: c.incentive, detail: fmt(c.incentive), reason: 'Typed-in incentive from previous month.', suggestion: 'Check whether it should be booked this month.' });
    // 5. timing: full-month items in an open month
    if (!m.closed) {
      const T = m.total, D = m.daysInMonth, d = m.daysElapsed;
      const tk = n0(T.toolkitPM) + n0(T.toolkitAssure), inc = n0(T.incentive);
      const over = (tk + inc) * (1 - d / D);
      add('medium', 'Possible: full-month items in a month-to-date CPV', { sheet: 'CPV - B2C Actuals / All SH Mastersheet', location: 'Toolkit (₹1,129/SH = month amount) and Incentive columns', impact: over, detail: 'Toolkit ' + fmt(tk) + ' + incentive ' + fmt(inc) + ' booked in full after ' + d + ' of ' + D + ' days, while salary, schedulers, bikes and reimbursement are pro-rated. If they should be pro-rated, MTD headline CPV is overstated by about ₹' + (over / T.hv).toFixed(1) + '/visit.', reason: 'Possible explanation, not confirmed: may be deliberate (conservative) or an inconsistency.', suggestion: 'Decide whether toolkit and incentive should be pro-rated during the month.' });
      add('info', 'Cost and visits are on different cut-offs', { sheet: 'CPV - B2C Actuals', location: 'Row 1 labels', impact: null, detail: 'Cost "as on T-2", visits "updated at T-1".', reason: 'Refresh timing of source data.', suggestion: 'Read MTD CPV as indicative until the month is actualised.' });
    }
    // 6. hardcoded inputs & constants in formulas
    const fr = extra.formulas;
    if (fr && m.cpv.headerRow >= 0) {
      const map = m.cpv.map, first = m.cpv.headerRow + 1; // rows of formulas start at the first cluster row
      const rowsF = fr.slice(0, m.clusters.length);
      for (const [key, idx] of Object.entries(map)) {
        if (key === 'cluster') continue;
        const cells = rowsF.map(r => (r || [])[idx]).filter(x => x != null);
        const consts = cells.filter(x => typeof x === 'number'), forms = cells.filter(x => typeof x === 'string' && x.startsWith('='));
        if (consts.length && consts.length >= cells.length * 0.5) add('info', 'Typed-in values (not formulas): ' + (F.find(f => f[0] === key) || [, key])[1], { sheet: 'CPV - B2C Actuals', location: 'Column ' + colLetter(idx), impact: null, detail: consts.length + ' of ' + cells.length + ' cluster rows are hard-coded numbers.', reason: 'Manual input; it will not update with source data.', suggestion: 'Document the source and check it every month.' });
        else if (consts.length && forms.length) add('medium', 'Mix of formulas and typed numbers: ' + (F.find(f => f[0] === key) || [, key])[1], { sheet: 'CPV - B2C Actuals', location: 'Column ' + colLetter(idx), impact: null, detail: consts.length + ' typed vs ' + forms.length + ' formula cells.', reason: 'A formula was overwritten by a value in some rows.', suggestion: 'Restore the formula in the typed cells.' });
      }
      const allF = rowsF.flat().filter(x => typeof x === 'string');
      const div31 = allF.filter(f => /\/\s*31\b/.test(f)).length;
      if (div31 && m.daysInMonth !== 31) add('high', 'Formulas divide by 31 in a ' + m.daysInMonth + '-day month', { sheet: 'CPV - B2C Actuals', location: div31 + ' formulas (schedulers, bikes, reimbursement)', impact: null, detail: 'Pro-rating uses a fixed /31.', reason: 'Constant copied from a 31-day month.', suggestion: 'Use the days-in-month cell instead of 31.' });
      else if (div31) add('info', 'Fixed "/31" in ' + div31 + ' formulas', { sheet: 'CPV - B2C Actuals', location: 'Schedulers, bikes, reimbursement columns', impact: null, detail: 'Correct for this month, wrong in 30-day months.', reason: 'Hard-coded constant.', suggestion: 'Reference _CPV_Maps "Days in month".' });
      if (allF.some(f => /2950/.test(f))) add('info', 'Bike rate ₹2,950 hard-coded in formulas', { sheet: 'CPV - B2C Actuals', location: 'Bike leasing PM/CM', impact: null, detail: '', reason: 'Constant in formula.', suggestion: 'Move the rate to _CPV_Maps.' });
    }
    // 7. salary transfers capped / exits
    for (const t of m.transfers) if (Math.abs(t.scriptAmt - t.amount) > 1) add('low', 'Salary transfer capped', { sheet: '_Salary_Transfer_Adj', location: t.name + ' (' + t.code + ') ' + t.from + ' → ' + t.to, impact: t.scriptAmt - t.amount, detail: 'Requested ' + fmt(t.scriptAmt) + ', moved ' + fmt(t.amount) + (t.booked === 0 ? ' — no salary booked (exited / inactive)' : ''), reason: 'Transfer cannot exceed booked salary.', suggestion: 'Check the SH status and the Salary Transfer sheet.' });
    // 8. structure
    for (const t of m.tabs) {
      if (/^sheet\d+$/i.test(t.title)) add('info', 'Unnamed tab', { sheet: t.title, location: '', impact: null, detail: 'Purpose unclear.', reason: 'Scratch tab.', suggestion: 'Rename or confirm it is not used.' });
    }
    if (extra.placeholderTabs) for (const p of extra.placeholderTabs) add('medium', 'Tab is empty / placeholder', { sheet: p.title, location: 'A1', impact: null, detail: p.text, reason: 'Not built for this month yet.', suggestion: 'Build it or remove it.' });
    if (m.maps.clusterList.length) {
      const inTab = new Set(m.clusters.map(c => c.cluster.toLowerCase()));
      const miss = m.maps.clusterList.filter(c => !inTab.has(c.toLowerCase()));
      if (miss.length) add('medium', 'Clusters in _CPV_Maps but not in the CPV tab', { sheet: '_CPV_Maps', location: miss.join(', '), impact: null, detail: '', reason: 'Cluster added in Visits Analysis View only.', suggestion: 'Add a row in CPV - B2C Actuals.' });
    }
    // 9. employees
    const ev = employeeView(m);
    const notIn = ev.filter(e => !e.matched);
    if (notIn.length) add('medium', notIn.length + ' technicians with visits are not in All SH Mastersheet', { sheet: 'SH_Daily_View_Total(All) vs All SH Mastersheet', location: notIn.slice(0, 8).map(e => e.name + ' (' + e.cluster + ')').join(', ') + (notIn.length > 8 ? ' …' : ''), impact: null, detail: sum(notIn, e => e.total) + ' visits with no salary record by name.', reason: 'Name spelt differently, vendor/contract staff, or a missing joiner.', suggestion: 'Match by employee code; add missing joiners.' });
    const noVis = (m.master || []).filter(x => /^active$/i.test(x.status) && !/b2b/i.test(x.team) && x.salaryMTD > 0);
    const seen = new Set(m.employees.filter(e => e.total > 0).map(e => e.name.toLowerCase().replace(/[^a-z]/g, '')));
    const idle = noVis.filter(x => !seen.has(x.name.toLowerCase().replace(/[^a-z]/g, '')));
    if (idle.length && m.employees.length) add('medium', idle.length + ' active B2C SHs have salary but no visits', { sheet: 'All SH Mastersheet', location: idle.slice(0, 8).map(x => x.name + ' (' + x.cluster + ')').join(', ') + (idle.length > 8 ? ' …' : ''), impact: sum(idle, x => x.salaryMTD), detail: 'Includes new joiners and SHs in training; check before calling it idle cost.', reason: 'Training, leave, name mismatch, or SH not working.', suggestion: 'Review the list with cluster owners.' });
    const codes = {}; for (const x of m.master || []) if (x.code) codes[x.code] = (codes[x.code] || 0) + 1;
    const dup = Object.entries(codes).filter(([, n]) => n > 1);
    if (dup.length) add('low', dup.length + ' duplicate employee codes in All SH Mastersheet', { sheet: 'All SH Mastersheet', location: dup.slice(0, 10).map(d => d[0] + '×' + d[1]).join(', '), impact: null, detail: '', reason: 'Re-joiners or duplicate rows.', suggestion: 'Confirm only one row is Active per code.' });
    // 10. deep visits-dump check
    if (extra.dump) for (const x of extra.dump) out.push(x);
    if (m.hist) { add('info', 'Historical CPV covers: ' + m.hist.months.join(', '), { sheet: 'Historical CPV', location: '', impact: null, detail: 'Cluster-level PM / Blended only.', reason: '', suggestion: 'Register previous monthly workbooks for component-level comparison.' }); }
    const rank = { high: 0, medium: 1, low: 2, info: 3 };
    return out.sort((a, b) => rank[a.severity] - rank[b.severity] || Math.abs(n0(b.impact)) - Math.abs(n0(a.impact)));
  }

  // Visits dump: compare the cluster columns used by different CPV formulas
  function dumpCheck(rows) {
    const hi = findRow(rows, c => norm(c) === 'ticketid', 10); if (hi < 0) return [];
    const h = rows[hi].map(norm), ci = k => h.indexOf(k);
    const iF = ci('sortedcluster'), iM = ci('newcluster'), iN = ci('updatedcluster'), iO = ci('clusterfinal'), iJ = ci('activitytype'), iE = ci('empcode'), iT = ci('tickettype');
    let n = 0, mN = 0, mF = 0, blankAct = 0; const pairs = {};
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || []; if (!row[0]) continue; n++;
      const F_ = String(row[iF] || '').trim(), M = String(row[iM] || '').trim(), N = String(row[iN] || '').trim();
      if (!String(row[iJ] || '').trim()) blankAct++;
      if (M !== N) { mN++; const k = M + ' → ' + N; pairs[k] = (pairs[k] || 0) + 1; }
      if (/maas/i.test(row[iJ]) && F_ !== M) mF++;
    }
    const out = [];
    const top = Object.entries(pairs).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' (' + v + ')').join(', ');
    if (mN) out.push({ severity: 'medium', title: mN + ' visits have different "New Cluster" (M) and "Updated Cluster" (N)', sheet: 'Visits dump', location: 'Columns M vs N', impact: null, detail: 'PM/CM counts use M; SH/vendor split uses N. Top: ' + top, reason: 'Technician-based vs site-based cluster mapping.', suggestion: 'Confirm which column defines the cluster for CPV.' });
    if (mF) out.push({ severity: 'low', title: mF + ' MAAS visits where "Sorted Cluster" (F) ≠ "New Cluster" (M)', sheet: 'Visits dump', location: 'Columns F vs M', impact: null, detail: 'MAAS visits are counted on F, PM on M.', reason: 'Different cluster columns in different formulas.', suggestion: 'Use one cluster column for all visit counts.' });
    if (blankAct) out.push({ severity: 'low', title: blankAct + ' visits with blank Activity Type', sheet: 'Visits dump', location: 'Column J', impact: null, detail: 'Not counted as B2C, B2B or MAAS.', reason: 'Import gap.', suggestion: 'Check the Zeus export.' });
    out.push({ severity: 'info', title: n.toLocaleString('en-IN') + ' rows checked in Visits dump', sheet: 'Visits dump', location: '', impact: null, detail: '', reason: '', suggestion: '' });
    return out;
  }

  /* ---------- data dictionary ---------- */
  function dictionary(m) {
    return F.map(([key, label, , , group, meaning]) => ({ key, label, group, meaning, column: m.cpv.map[key] != null ? colLetter(m.cpv.map[key]) : 'missing', header: m.cpv.map[key] != null ? (m.input.values.cpv[m.cpv.headerRow] || [])[m.cpv.map[key]] : '' }));
  }

  const api = { num, norm, colLetter, parseCPV, parseTransfers, parseMaps, parseVAV, parseDaily, parseMaster, parseHistorical, buildModel, compare, forecast, whatIf, employeeView, audit, dumpCheck, dictionary, components, BASIS, FIELDS: F, monthFromTitle, isErr, median };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CPV = api;
})(typeof window !== 'undefined' ? window : globalThis);

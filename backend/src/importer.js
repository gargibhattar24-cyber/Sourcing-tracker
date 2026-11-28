// Turns a messy Excel/CSV sheet (or rows Claude extracted from a WhatsApp message)
// into a list of PROPOSED changes. Nothing is written until someone approves.
const XLSX = require('xlsx');
const store = require('./store');
const { parseLooseDate } = require('./dates');
const logic = require('./logic');

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Column synonyms seen in real factory/merchandiser sheets.
const FIELD_SYNONYMS = {
  po: ['po', 'po no', 'po number', 'po #', 'order no', 'order number', 'order', 'purchase order', 'buyer po'],
  qty: ['qty', 'quantity', 'order qty', 'order quantity', 'pcs', 'total qty', 'units'],
  exFactory: ['ex fty', 'ex factory', 'exfactory', 'xf', 'xf date', 'ex fty date', 'ex factory date', 'ship date', 'delivery', 'delivery date', 'etd fty', 'revised ex fty'],
  colour: ['colour', 'color', 'shade', 'colourway', 'colorway'],
  fob: ['fob', 'fob price', 'price', 'unit price', 'fob usd', 'fob $'],
  techPackVersion: ['tech pack', 'techpack', 'tp version', 'tech pack version'],
};
const MILESTONE_SYNONYMS = {
  lab_dip: ['lab dip', 'lab dip approval', 'labdip approved'],
  fit_sample: ['fit sample', 'fit approval', 'fit approved'],
  trims: ['trims', 'trims approval', 'trim approval'],
  fabric_inhouse: ['fabric in house', 'fabric inhouse', 'bulk fabric in house', 'fabric receipt', 'fabric ih'],
  pp_sample: ['pp sample', 'pp approval', 'pp approved', 'pps'],
  size_set: ['size set', 'size set approval'],
  cutting: ['cutting', 'cut start', 'cutting start', 'pcd'],
  sewing: ['sewing', 'sewing start', 'stitching', 'line start'],
  inline_insp: ['inline', 'inline inspection', 'dupro'],
  packing: ['packing', 'packing complete', 'finishing'],
  final_insp: ['final', 'final inspection', 'fri', 'final aql'],
  ex_factory: ['ex fty actual', 'shipped', 'actual ex fty', 'actual ex factory'],
};

function matchHeader(h) {
  const n = norm(h);
  if (!n) return null;
  for (const [f, syn] of Object.entries(FIELD_SYNONYMS)) if (syn.includes(n)) return { kind: 'field', key: f, confidence: 'high' };
  for (const [k, syn] of Object.entries(MILESTONE_SYNONYMS)) if (syn.some((s) => n === s || n === s + ' actual' || n === s + ' date')) return { kind: 'milestone', key: k, confidence: 'high' };
  // looser contains-match, flagged for a human to check
  for (const [f, syn] of Object.entries(FIELD_SYNONYMS)) if (syn.some((s) => s.length > 2 && n.includes(s))) return { kind: 'field', key: f, confidence: 'check' };
  for (const [k, syn] of Object.entries(MILESTONE_SYNONYMS)) if (syn.some((s) => s.length > 3 && n.includes(s))) return { kind: 'milestone', key: k, confidence: 'check' };
  return null;
}

function rowsFromWorkbook(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
  // Header row = first row (within the top 15) that has a PO-like column.
  const hi = grid.slice(0, 15).findIndex((r) => r.some((c) => (matchHeader(c) || {}).key === 'po'));
  if (hi < 0) throw logic.httpErr(400, 'Could not find a PO / order number column in the first 15 rows');
  const headers = grid[hi].map(String);
  return grid.slice(hi + 1).filter((r) => r.some((c) => c !== '')).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
}

function preview(rows, sourceName = 'upload') {
  const db = store.get();
  if (!Array.isArray(rows) || !rows.length) throw logic.httpErr(400, 'No rows to import');
  const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const mapping = Object.fromEntries(headers.map((h) => [h, matchHeader(h)]));
  const poCol = headers.find((h) => mapping[h] && mapping[h].key === 'po');
  if (!poCol) throw logic.httpErr(400, 'No PO / order number column found');
  const diffs = [], unknownPOs = [];
  let n = 1;
  rows.forEach((row, ri) => {
    const raw = String(row[poCol] || '').trim();
    if (!raw) return;
    const digits = raw.replace(/\D/g, '');
    const o = db.orders.find((x) => x.po.replace(/\D/g, '') === digits);
    if (!o) { unknownPOs.push(raw); return; }
    const style = db.styles.find((s) => s.id === o.styleId);
    headers.forEach((h) => {
      const m = mapping[h]; const v = row[h];
      if (!m || m.key === 'po' || v === '' || v === null || v === undefined) return;
      if (m.kind === 'field') {
        let to = v, from = m.key === 'techPackVersion' ? style.techPackVersion : o[m.key];
        if (m.key === 'exFactory') { to = parseLooseDate(v); if (!to) return; }
        if (m.key === 'qty') { to = Number(String(v).replace(/[^\d.]/g, '')); if (!to) return; }
        if (m.key === 'fob') { to = Number(String(v).replace(/[^\d.]/g, '')); if (!to) return; }
        if (m.key === 'colour') to = String(v).trim();
        if (String(from).toLowerCase() === String(to).toLowerCase()) return;
        diffs.push({ id: `D${n++}`, row: ri + 1, po: o.po, orderId: o.id, kind: 'field', field: m.key, label: logic.FIELD_LABELS[m.key], column: h, from, to, fromText: logic.fmt(m.key, from), toText: logic.fmt(m.key, to), confidence: m.confidence });
      } else {
        const ms = db.milestones.find((x) => x.orderId === o.id && x.key === m.key);
        const d = parseLooseDate(v);
        if (!ms || !d || ms.actual === d) return;
        diffs.push({ id: `D${n++}`, row: ri + 1, po: o.po, orderId: o.id, kind: 'milestone', milestoneId: ms.id, field: m.key, label: ms.name + ' (actual)', column: h, from: ms.actual, to: d, fromText: ms.actual || 'not done', toText: d, confidence: m.confidence });
      }
    });
  });
  return { source: sourceName, rows: rows.length, mapping: Object.fromEntries(Object.entries(mapping).map(([h, m]) => [h, m ? `${m.kind}:${m.key}${m.confidence === 'check' ? ' (check)' : ''}` : 'ignored'])), diffs, unknownPOs };
}

// Approved field diffs become change requests (the other side must acknowledge);
// approved milestone diffs are progress updates and are recorded directly.
function apply({ diffs, side, by, source }) {
  if (!Array.isArray(diffs) || !diffs.length) throw logic.httpErr(400, 'diffs (the approved lines from preview) are required');
  const results = diffs.map((d) => {
    try {
      if (d.kind === 'milestone') return { id: d.id, ok: true, milestone: logic.updateMilestone(d.milestoneId, { actual: d.to, by: by || side }) };
      return { id: d.id, ok: true, change: logic.createChange({ orderId: d.orderId, field: d.field, to: d.to, reason: `Imported from ${source || 'sheet'} (row ${d.row}, column "${d.column}")`, raisedBy: by, side: side || 'factory', source: 'import:' + (source || 'sheet') }) };
    } catch (e) { return { id: d.id, ok: false, error: e.message }; }
  });
  return { applied: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
}

module.exports = { rowsFromWorkbook, preview, apply, matchHeader };

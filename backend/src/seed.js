// Generates realistic sample data relative to "today", so the demo always shows
// live delays, upcoming milestones and pending changes whenever it is run.
const { today, addDays, nowIso } = require('./dates');

// Deterministic PRNG so every reseed gives the same story.
function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }

// Time-and-action template: days relative to ex-factory, who owns it, and whether it is on the critical path.
const TNA_TEMPLATE = [
  { key: 'order_confirmed', name: 'Order confirmed', offset: -95, owner: 'brand', critical: false },
  { key: 'lab_dip', name: 'Lab dip approved', offset: -75, owner: 'brand', critical: true, approval: 'Lab dip' },
  { key: 'fit_sample', name: 'Fit sample approved', offset: -70, owner: 'brand', critical: true, approval: 'Fit sample' },
  { key: 'fabric_ordered', name: 'Bulk fabric ordered', offset: -66, owner: 'factory', critical: false },
  { key: 'trims', name: 'Trims approved', offset: -55, owner: 'brand', critical: false, approval: 'Trims' },
  { key: 'fabric_inhouse', name: 'Bulk fabric in-house', offset: -42, owner: 'factory', critical: true },
  { key: 'pp_sample', name: 'PP sample approved', offset: -35, owner: 'brand', critical: true, approval: 'PP sample' },
  { key: 'size_set', name: 'Size set approved', offset: -30, owner: 'brand', critical: false, approval: 'Size set' },
  { key: 'cutting', name: 'Cutting start', offset: -26, owner: 'factory', critical: true, production: true },
  { key: 'sewing', name: 'Sewing start', offset: -21, owner: 'factory', critical: true, production: true },
  { key: 'inline_insp', name: 'Inline inspection', offset: -13, owner: 'sourcing', critical: false, inspection: 'Inline' },
  { key: 'packing', name: 'Finishing & packing complete', offset: -4, owner: 'factory', critical: true },
  { key: 'final_insp', name: 'Final inspection (AQL 2.5)', offset: -2, owner: 'sourcing', critical: true, inspection: 'Final AQL' },
  { key: 'ex_factory', name: 'Ex-factory', offset: 0, owner: 'factory', critical: true },
];

const BRANDS = [
  { id: 'B1', name: 'Northline', contact: 'Priya Menon' },
  { id: 'B2', name: 'Aster & Co', contact: 'James Hall' },
  { id: 'B3', name: 'Kova Studio', contact: 'Sara Lind' },
];
const FACTORIES = [
  { id: 'F1', name: 'Tiruppur Knits', city: 'Tiruppur', categories: ['tee', 'polo', 'hoodie'], monthlyCapacity: 180000, certificates: [{ name: 'WRAP', expires: 120 }, { name: 'OEKO-TEX', expires: 25 }] },
  { id: 'F2', name: 'Bengaluru Apparel Works', city: 'Bengaluru', categories: ['denim', 'jacket', 'shirt'], monthlyCapacity: 95000, certificates: [{ name: 'BSCI', expires: 200 }] },
  { id: 'F3', name: 'Noida Garments', city: 'Noida', categories: ['dress', 'shirt', 'tee'], monthlyCapacity: 70000, certificates: [{ name: 'SEDEX', expires: 60 }] },
  { id: 'F4', name: 'Ludhiana Woollens', city: 'Ludhiana', categories: ['sweater', 'jacket'], monthlyCapacity: 40000, certificates: [{ name: 'RWS', expires: 300 }] },
];
const STYLE_POOL = {
  tee: ['Crew tee', 'Boxy pocket tee', 'Longline tee'],
  polo: ['Pique polo', 'Knit polo'],
  hoodie: ['Fleece hoodie', 'Zip hoodie'],
  denim: ['Straight denim', 'Wide-leg denim', 'Slim denim'],
  jacket: ['Chore jacket', 'Quilted jacket', 'Wool overshirt'],
  shirt: ['Oxford shirt', 'Linen shirt', 'Poplin shirt'],
  dress: ['Tiered midi dress', 'Slip dress', 'Shirt dress'],
  sweater: ['Merino crew sweater', 'Cable knit cardigan'],
};
const COLOURS = ['Navy', 'White', 'Ecru', 'Black', 'Olive', 'Indigo', 'Sage', 'Rust', 'Grey marl', 'Dusty rose'];
const FOB = { tee: 3.8, polo: 6.2, hoodie: 11.5, denim: 13.9, jacket: 21.0, shirt: 9.4, dress: 14.8, sweater: 18.5 };
const MERCH = ['Ananya R.', 'Karthik S.', 'Meera J.'];
const DEST = ['Rotterdam', 'Felixstowe', 'Los Angeles', 'Hamburg'];

function sizeSplit(qty) {
  const pct = { XS: 0.08, S: 0.22, M: 0.32, L: 0.25, XL: 0.13 };
  const out = {}; let left = qty;
  Object.entries(pct).forEach(([k, p], i, arr) => { out[k] = i === arr.length - 1 ? left : Math.round(qty * p); left -= out[k]; });
  return out;
}

// Scenarios: what is wrong with an order today (null = healthy).
// The first six reproduce the orders shown on the dashboard design.
const HERO = [
  { po: 'PO-4512', brand: 'B1', factory: 'F1', cat: 'tee', style: 'Crew tee', colour: 'Navy', qty: 12000, slip: { key: 'fabric_inhouse', days: 6 }, note: 'Bulk fabric not in-house; mill delayed dyeing' },
  { po: 'PO-4498', brand: 'B2', factory: 'F3', cat: 'dress', style: 'Tiered midi dress', colour: 'Dusty rose', qty: 3400, slip: { key: 'pp_sample', days: 4 }, round: 2, note: 'PP sample round 2 awaiting brand comments' },
  { po: 'PO-4471', brand: 'B1', factory: 'F2', cat: 'denim', style: 'Straight denim', colour: 'Indigo', qty: 8600, slip: { key: 'lab_dip', days: 2 }, round: 2, note: 'Wash shade off standard; lab dip re-submitted' },
  { po: 'PO-4530', brand: 'B2', factory: 'F3', cat: 'shirt', style: 'Oxford shirt', colour: 'White', qty: 4200, offsetToCutting: 10, pendingChange: { field: 'qty', to: 5000, hoursAgo: 31, side: 'brand', reason: 'Extra allocation for EU wholesale' } },
  { po: 'PO-4519', brand: 'B1', factory: 'F1', cat: 'hoodie', style: 'Fleece hoodie', colour: 'Ecru', qty: 6000, failedInline: true },
  { po: 'PO-4502', brand: 'B2', factory: 'F2', cat: 'jacket', style: 'Chore jacket', colour: 'Olive', qty: 2200, pendingApprovalKey: 'trims', note: 'Trim swap: horn to corozo buttons' },
];

function seed() {
  const r = rng(20261128);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const T = today();
  const db = { meta: { seededAt: nowIso(), seededFor: T }, brands: BRANDS, factories: [], styles: [], orders: [], milestones: [], approvals: [], inspections: [], changes: [], shipments: [], activity: [] };
  db.factories = FACTORIES.map((f) => ({ ...f, certificates: f.certificates.map((c) => ({ name: c.name, expires: addDays(T, c.expires) })) }));
  let mid = 1, aid = 1, iid = 1, cid = 1, sid = 1, stid = 1;

  const makeOrder = (spec, idx) => {
    const factory = db.factories.find((f) => f.id === spec.factory);
    const styleNo = `ST-${200 + idx}`;
    const style = { id: `S${stid++}`, styleNo, name: spec.style, category: spec.cat, brandId: spec.brand, techPackVersion: 'v' + (1 + Math.floor(r() * 3)), targetFob: FOB[spec.cat] };
    db.styles.push(style);
    // Choose ex-factory so the scenario lands on today's date.
    let exf;
    if (spec.slip) exf = addDays(T, -TNA_TEMPLATE.find((t) => t.key === spec.slip.key).offset - spec.slip.days);
    else if (spec.offsetToCutting !== undefined) exf = addDays(T, 26 + spec.offsetToCutting);
    else if (spec.failedInline) exf = addDays(T, 13 - 2);
    else if (spec.pendingApprovalKey) exf = addDays(T, 55 + 3);
    else exf = addDays(T, spec.exfOffset);
    const order = {
      id: `O${idx + 1}`, po: spec.po, styleId: style.id, brandId: spec.brand, factoryId: factory.id,
      colour: spec.colour, qty: spec.qty, sizes: sizeSplit(spec.qty), fob: +(FOB[spec.cat] * (0.95 + r() * 0.1)).toFixed(2),
      orderDate: addDays(exf, -100), originalExFactory: exf, exFactory: exf, shipMode: r() > 0.85 ? 'Air' : 'Sea',
      destination: pick(DEST), merchandiser: pick(MERCH), notes: spec.note || '',
    };
    db.orders.push(order);

    TNA_TEMPLATE.forEach((t) => {
      const planned = addDays(exf, t.offset);
      const m = { id: `M${mid++}`, orderId: order.id, key: t.key, name: t.name, owner: t.owner, critical: t.critical, planned, revised: null, actual: null };
      const past = planned < T;
      const isSlip = spec.slip && spec.slip.key === t.key;
      const blockedBySlip = spec.slip && TNA_TEMPLATE.findIndex((x) => x.key === t.key) > TNA_TEMPLATE.findIndex((x) => x.key === spec.slip.key);
      const isPendingApproval = spec.pendingApprovalKey === t.key;
      if (past && !isSlip && !blockedBySlip && !isPendingApproval) {
        const jitter = Math.floor(r() * 4) - 1; // -1..+2 days
        let delta = t.critical ? Math.min(jitter, 0) : jitter;
        if (t.key === 'ex_factory') delta = spec.lateShip || Math.min(jitter, 0);
        m.actual = addDays(planned, delta);
        if (m.actual >= T) m.actual = t.key === 'ex_factory' && spec.lateShip ? null : planned;
      }
      if (planned === T && r() > 0.5 && !isSlip) m.actual = null; // due today, still open
      db.milestones.push(m);

      if (t.approval) {
        const decided = !!m.actual;
        const rounds = isSlip || isPendingApproval ? (spec.round || 1) : decided && r() > 0.7 ? 2 : 1;
        db.approvals.push({
          id: `A${aid++}`, orderId: order.id, milestoneId: m.id, type: t.approval, round: rounds,
          submitted: addDays(planned, -6), due: planned, decision: decided ? 'Approved' : (past || isPendingApproval || isSlip ? 'Pending' : 'Not submitted'),
          decidedOn: decided ? m.actual : null, actionBy: t.key === 'lab_dip' && isSlip ? 'factory' : 'brand',
          comments: isSlip && t.key === 'lab_dip' ? 'Round 1 rejected: too green under D65. Round 2 re-submitted.' : isPendingApproval ? spec.note : isSlip && t.key === 'pp_sample' ? 'Round 1: shorten hem 2 cm, soften tier gathers.' : '',
        });
        if (!decided && planned > T && !isPendingApproval) db.approvals[db.approvals.length - 1].submitted = null;
      }
      if (t.inspection && (m.actual || spec.failedInline && t.key === 'inline_insp')) {
        const failed = spec.failedInline && t.key === 'inline_insp';
        db.inspections.push({
          id: `I${iid++}`, orderId: order.id, milestoneId: m.id, type: t.inspection, date: failed ? T : m.actual, inspector: pick(['QC: Ravi', 'QC: Divya', 'Intertek']),
          aql: '2.5', result: failed ? 'Fail' : r() > 0.92 ? 'Fail' : 'Pass', defectRate: failed ? 4.1 : +(r() * 2).toFixed(1),
          topDefect: failed ? 'Open seams at side panel' : pick(['Loose threads', 'Shade variation', 'Measurement out of tolerance', 'Stains']),
          acknowledgedByFactory: !failed,
        });
        if (failed) m.actual = null;
      }
    });

    const exm = db.milestones.find((m) => m.orderId === order.id && m.key === 'ex_factory');
    if (exm.actual) {
      const shipDate = exm.actual;
      const shortPct = spec.short ? spec.short : 1 - r() * 0.02;
      db.shipments.push({ id: `SH${sid++}`, orderId: order.id, exFactoryActual: shipDate, shippedQty: Math.round(order.qty * shortPct), mode: order.shipMode, etd: addDays(shipDate, 3), eta: addDays(shipDate, order.shipMode === 'Air' ? 6 : 28), documents: ['Invoice', 'Packing list', 'BL'] });
    }

    if (spec.pendingChange) {
      const pc = spec.pendingChange;
      db.changes.push({ id: `C${cid++}`, orderId: order.id, field: pc.field, from: order[pc.field], to: pc.to, reason: pc.reason, raisedBy: BRANDS.find((b) => b.id === order.brandId).contact, side: pc.side, raisedAt: new Date(Date.now() - pc.hoursAgo * 36e5).toISOString(), state: 'raised', stage: 'pre-production', impact: null, acknowledgedBy: null, acknowledgedAt: null, decidedAt: null, source: 'manual' });
    }
  };

  HERO.forEach((h, i) => makeOrder(h, i));

  // 34 more orders spread from shipped (past) to 90 days out.
  const cats = Object.keys(STYLE_POOL);
  for (let i = 0; i < 34; i++) {
    const cat = cats[i % cats.length];
    const factory = db.factories.find((f) => f.categories.includes(cat));
    const exfOffset = -40 + Math.floor((i / 34) * 130) + Math.floor(r() * 5);
    const spec = {
      po: `PO-${4400 + i * 3}`, brand: BRANDS[i % 3].id, factory: factory.id, cat, style: pick(STYLE_POOL[cat]), colour: pick(COLOURS),
      qty: Math.round((1500 + r() * 12000) / 100) * 100, exfOffset,
      lateShip: exfOffset < 0 && r() > 0.8 ? 3 + Math.floor(r() * 5) : 0,
      short: exfOffset < 0 && r() > 0.9 ? 0.9 : 0,
    };
    makeOrder(spec, 6 + i);
  }

  // A history of already-handled changes so the feed and scorecards have data.
  const hist = [
    { po: 'PO-4471', field: 'exFactory', days: 7, hoursAgo: 20, side: 'factory', reason: 'Lab dip re-submission pushes bulk dyeing', ackH: 3 },
    { po: 'PO-4498', field: 'colour', to: 'Dusty rose', hoursAgo: 50, side: 'brand', reason: 'Range review: Sage dropped', ackH: 9 },
    { po: 'PO-4421', field: 'qty', pct: 1.1, hoursAgo: 80, side: 'brand', reason: 'Strong sell-through on similar style', ackH: 18 },
    { po: 'PO-4436', field: 'fob', pct: 1.04, hoursAgo: 120, side: 'factory', reason: 'Cotton price increase', ackH: 30 },
  ];
  hist.forEach((h) => {
    const o = db.orders.find((x) => x.po === h.po); if (!o) return;
    let from = o[h.field], to = h.to;
    if (h.field === 'exFactory') { from = addDays(o.exFactory, -h.days); to = o.exFactory; o.originalExFactory = from; }
    else if (h.pct) { to = h.field === 'fob' ? +(from * h.pct).toFixed(2) : Math.round(from * h.pct / 100) * 100; o[h.field] = to; }
    else if (h.field === 'colour') { from = 'Sage'; }
    const raisedAt = new Date(Date.now() - h.hoursAgo * 36e5).toISOString();
    db.changes.push({ id: `C${cid++}`, orderId: o.id, field: h.field, from, to, reason: h.reason, raisedBy: h.side === 'brand' ? BRANDS.find((b) => b.id === o.brandId).contact : 'Factory merchant', side: h.side, raisedAt, state: 'applied', stage: 'pre-production', impact: null, acknowledgedBy: h.side === 'brand' ? 'Factory merchant' : BRANDS.find((b) => b.id === o.brandId).contact, acknowledgedAt: new Date(Date.parse(raisedAt) + h.ackH * 36e5).toISOString(), decidedAt: new Date(Date.parse(raisedAt) + h.ackH * 36e5).toISOString(), source: 'manual' });
  });

  db.activity.push({ at: nowIso(), actor: 'system', text: `Sample data seeded for ${T}` });
  return db;
}

module.exports = { seed, TNA_TEMPLATE };

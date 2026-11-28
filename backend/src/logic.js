// Business rules: order health, dashboard, scorecards and the change workflow.
// Statuses are always CALCULATED from milestone dates; nobody types "delayed".
const { today, addDays, diffDays, nowIso } = require('./dates');
const store = require('./store');

const due = (m) => m.revised || m.planned;
const byId = (list, id) => list.find((x) => x.id === id);
const hoursBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 36e5;
const round1 = (n) => Math.round(n * 10) / 10;
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

const FIELD_LABELS = { qty: 'Quantity', colour: 'Colour', exFactory: 'Ex-factory date', fob: 'FOB price', techPackVersion: 'Tech pack', notes: 'Notes' };
const CHANGEABLE = Object.keys(FIELD_LABELS);

function orderHealth(db, o, T = today()) {
  const ms = db.milestones.filter((m) => m.orderId === o.id);
  const exm = ms.find((m) => m.key === 'ex_factory');
  if (exm && exm.actual) return { status: 'shipped', daysLate: Math.max(0, diffDays(exm.actual, o.exFactory)), reasons: [], next: null };
  const reasons = [];
  const open = ms.filter((m) => !m.actual);
  const lateCritical = open.filter((m) => m.critical && due(m) < T).sort((a, b) => due(a).localeCompare(due(b)));
  let daysLate = 0;
  lateCritical.slice(0, 1).forEach((m) => {
    daysLate = diffDays(T, due(m));
    const ap = db.approvals.find((a) => a.milestoneId === m.id);
    reasons.push({ type: 'delay', severity: 3, milestoneId: m.id, holding: ap ? ap.actionBy : m.owner, text: `${m.name} overdue${ap && ap.round > 1 ? ` (round ${ap.round})` : ''}`, daysLate });
  });
  open.filter((m) => !m.critical && due(m) < T).forEach((m) => reasons.push({ type: 'slip', severity: 2, milestoneId: m.id, holding: m.owner, text: `${m.name} overdue by ${diffDays(T, due(m))}d (has slack)` }));
  db.changes.filter((c) => c.orderId === o.id && c.state === 'raised').forEach((c) => {
    const h = hoursBetween(c.raisedAt, nowIso());
    if (h > 24) reasons.push({ type: 'change', severity: 2, changeId: c.id, holding: c.side === 'brand' ? 'factory' : 'brand', text: `${FIELD_LABELS[c.field]} ${fmt(c.field, c.from)} → ${fmt(c.field, c.to)} not acknowledged (${Math.round(h)} h)` });
  });
  db.inspections.filter((i) => i.orderId === o.id && i.result === 'Fail' && !i.cleared).forEach((i) => reasons.push({ type: 'inspection', severity: 2.5, inspectionId: i.id, holding: 'factory', text: `${i.type} inspection failed: ${i.topDefect.toLowerCase()} ${i.defectRate}%` }));
  db.approvals.filter((a) => a.orderId === o.id && a.decision === 'Pending' && a.submitted && diffDays(a.due, T) <= 7 && a.due >= T).forEach((a) => reasons.push({ type: 'approval', severity: 1, approvalId: a.id, holding: a.actionBy, text: `${a.type} approval due in ${diffDays(a.due, T)}d${a.comments ? ' · ' + a.comments : ''}` }));
  reasons.sort((a, b) => b.severity - a.severity);
  const next = open.sort((a, b) => due(a).localeCompare(due(b)))[0] || null;
  const status = lateCritical.length ? 'delayed' : reasons.length ? 'at_risk' : 'on_track';
  return { status, daysLate, reasons, next: next && { id: next.id, name: next.name, due: due(next) } };
}

function fmt(field, v) {
  if (field === 'qty') return Number(v).toLocaleString('en-IN') + ' pcs';
  if (field === 'fob') return '$' + Number(v).toFixed(2);
  return String(v);
}

function enrich(db, o, T) {
  const style = byId(db.styles, o.styleId);
  return { ...o, style: style && { styleNo: style.styleNo, name: style.name, category: style.category, techPackVersion: style.techPackVersion }, brand: byId(db.brands, o.brandId).name, factory: byId(db.factories, o.factoryId).name, health: orderHealth(db, o, T) };
}

function filterOrders(db, q = {}) {
  return db.orders.filter((o) => (!q.brand || o.brandId === q.brand || byId(db.brands, o.brandId).name.toLowerCase() === String(q.brand).toLowerCase())
    && (!q.factory || o.factoryId === q.factory || byId(db.factories, o.factoryId).name.toLowerCase() === String(q.factory).toLowerCase()));
}

function listOrders(q = {}) {
  const db = store.get(), T = today();
  let list = filterOrders(db, q).map((o) => enrich(db, o, T));
  if (q.status) list = list.filter((o) => o.health.status === q.status);
  if (q.search) { const s = q.search.toLowerCase(); list = list.filter((o) => [o.po, o.style.name, o.style.styleNo, o.colour, o.brand, o.factory].join(' ').toLowerCase().includes(s)); }
  return list.sort((a, b) => a.exFactory.localeCompare(b.exFactory));
}

function getOrder(idOrPo) {
  const db = store.get(), T = today();
  const o = db.orders.find((x) => x.id === idOrPo || x.po.toLowerCase() === String(idOrPo).toLowerCase() || x.po.replace('PO-', '') === String(idOrPo));
  if (!o) return null;
  return {
    ...enrich(db, o, T),
    milestones: db.milestones.filter((m) => m.orderId === o.id).map((m) => ({ ...m, due: due(m), status: m.actual ? (m.actual <= m.planned ? 'done' : 'done_late') : due(m) < T ? 'overdue' : due(m) === T ? 'due_today' : 'upcoming' })),
    changes: db.changes.filter((c) => c.orderId === o.id).sort((a, b) => b.raisedAt.localeCompare(a.raisedAt)).map((c) => ({ ...c, po: o.po, label: FIELD_LABELS[c.field], fromText: fmt(c.field, c.from), toText: fmt(c.field, c.to) })),
    approvals: db.approvals.filter((a) => a.orderId === o.id),
    inspections: db.inspections.filter((i) => i.orderId === o.id),
    shipment: db.shipments.find((s) => s.orderId === o.id) || null,
    activity: db.activity.filter((a) => a.orderId === o.id).slice(0, 30),
  };
}

function otif(db, orders) {
  const ids = new Set(orders.map((o) => o.id));
  const ships = db.shipments.filter((s) => ids.has(s.orderId));
  const ok = ships.filter((s) => { const o = byId(db.orders, s.orderId); return s.exFactoryActual <= o.exFactory && Math.abs(s.shippedQty / o.qty - 1) <= 0.05; });
  return { value: pct(ok.length, ships.length), shipped: ships.length, onTimeInFull: ok.length, target: 95 };
}

function avgAckHours(changes) {
  const acked = changes.filter((c) => c.acknowledgedAt);
  return acked.length ? round1(acked.reduce((s, c) => s + hoursBetween(c.raisedAt, c.acknowledgedAt), 0) / acked.length) : null;
}

function dashboard(q = {}) {
  const db = store.get(), T = today();
  const orders = filterOrders(db, q);
  const ids = new Set(orders.map((o) => o.id));
  const enriched = orders.map((o) => enrich(db, o, T));
  const ms = db.milestones.filter((m) => ids.has(m.orderId));
  const tag = (m) => { const o = enriched.find((x) => x.id === m.orderId); return { milestoneId: m.id, milestone: m.name, orderId: o.id, po: o.po, style: o.style.name, category: o.style.category, factory: o.factory, qty: o.qty, due: due(m), done: !!m.actual }; };
  const todayList = {
    intoProduction: ms.filter((m) => ['cutting', 'sewing'].includes(m.key) && due(m) === T).map(tag),
    exFactory: ms.filter((m) => m.key === 'ex_factory' && due(m) === T).map(tag),
    inspections: ms.filter((m) => ['inline_insp', 'final_insp'].includes(m.key) && due(m) === T).map(tag),
    samplesDue: ms.filter((m) => ['lab_dip', 'fit_sample', 'trims', 'pp_sample', 'size_set'].includes(m.key) && due(m) === T).map(tag),
  };
  const live = enriched.filter((o) => o.health.status !== 'shipped');
  const needsAction = live.filter((o) => o.health.status !== 'on_track')
    .map((o) => ({ orderId: o.id, po: o.po, style: o.style.name, category: o.style.category, colour: o.colour, brand: o.brand, factory: o.factory, qty: o.qty, exFactory: o.exFactory, status: o.health.status, daysLate: o.health.daysLate, issue: o.health.reasons[0].text, holding: o.health.reasons[0].holding, reasonType: o.health.reasons[0].type, otherIssues: o.health.reasons.length - 1 }))
    .sort((a, b) => (a.status === b.status ? (b.daysLate - a.daysLate) || a.exFactory.localeCompare(b.exFactory) : a.status === 'delayed' ? -1 : 1));
  const comingUp = ms.filter((m) => !m.actual && due(m) > T && due(m) <= addDays(T, 14) && (m.critical || m.key.includes('insp')))
    .sort((a, b) => due(a).localeCompare(due(b))).slice(0, 20).map(tag);
  const changes = db.changes.filter((c) => ids.has(c.orderId));
  const recentChanges = [...changes].sort((a, b) => b.raisedAt.localeCompare(a.raisedAt)).slice(0, 8)
    .map((c) => { const o = byId(db.orders, c.orderId); return { ...c, po: o.po, label: FIELD_LABELS[c.field], fromText: fmt(c.field, c.from), toText: fmt(c.field, c.to) }; });
  const count = (s) => live.filter((o) => o.health.status === s).length;
  return {
    today: T,
    summary: { delayed: count('delayed'), atRisk: count('at_risk'), onTrack: count('on_track'), live: live.length, shipped: enriched.length - live.length, needsAction: needsAction.length },
    todayList, needsAction, comingUp, recentChanges,
    kpis: { otif: otif(db, orders), avgAckHours: { value: avgAckHours(changes), target: 24 }, unacknowledgedChanges: changes.filter((c) => c.state === 'raised').length, unitsInProduction: live.filter((o) => db.milestones.some((m) => m.orderId === o.id && m.key === 'cutting' && m.actual)).reduce((s, o) => s + o.qty, 0) },
  };
}

function factoryScorecards() {
  const db = store.get(), T = today();
  return db.factories.map((f) => {
    const orders = db.orders.filter((o) => o.factoryId === f.id);
    const ids = new Set(orders.map((o) => o.id));
    const crit = db.milestones.filter((m) => ids.has(m.orderId) && m.critical && m.actual && m.owner === 'factory');
    const appr = db.approvals.filter((a) => ids.has(a.orderId) && a.decision === 'Approved');
    const insp = db.inspections.filter((i) => ids.has(i.orderId) && i.type === 'Final AQL');
    const ackByFactory = db.changes.filter((c) => ids.has(c.orderId) && c.side === 'brand');
    const lateShips = db.shipments.filter((s) => ids.has(s.orderId)).map((s) => diffDays(s.exFactoryActual, byId(db.orders, s.orderId).exFactory)).filter((d) => d > 0);
    const booked = orders.filter((o) => o.exFactory >= T && o.exFactory <= addDays(T, 90)).reduce((s, o) => s + o.qty, 0);
    return {
      id: f.id, name: f.name, city: f.city, categories: f.categories, liveOrders: orders.filter((o) => orderHealth(db, o, T).status !== 'shipped').length,
      otif: otif(db, orders).value, avgDaysLate: lateShips.length ? round1(lateShips.reduce((a, b) => a + b, 0) / lateShips.length) : 0,
      tnaOnTime: pct(crit.filter((m) => m.actual <= m.planned).length, crit.length), firstTimeRightSamples: pct(appr.filter((a) => a.round === 1).length, appr.length),
      finalInspectionPass: pct(insp.filter((i) => i.result === 'Pass').length, insp.length), avgAckHours: avgAckHours(ackByFactory),
      capacityLoading: pct(booked, f.monthlyCapacity * 3), certificatesExpiringSoon: f.certificates.filter((c) => diffDays(c.expires, T) <= 60),
    };
  });
}

function brandMetrics() {
  const db = store.get(), T = today();
  return db.brands.map((b) => {
    const orders = db.orders.filter((o) => o.brandId === b.id);
    const ids = new Set(orders.map((o) => o.id));
    const ch = db.changes.filter((c) => ids.has(c.orderId) && c.side === 'brand');
    const decided = db.approvals.filter((a) => ids.has(a.orderId) && a.decidedOn && a.submitted);
    const brandDelays = orders.map((o) => orderHealth(db, o, T)).filter((h) => h.status === 'delayed' && h.reasons[0].holding === 'brand').length;
    return { id: b.id, name: b.name, orders: orders.length, changesRaised: ch.length, lateChangesPerOrder: round1(ch.filter((c) => c.stage === 'in-production').length / (orders.length || 1)), avgApprovalTurnaroundDays: decided.length ? round1(decided.reduce((s, a) => s + diffDays(a.decidedOn, a.submitted), 0) / decided.length) : null, delaysCausedByBrand: brandDelays };
  });
}

// ---------- Change workflow ----------
function stageOf(db, orderId) { return db.milestones.some((m) => m.orderId === orderId && m.key === 'cutting' && m.actual) ? 'in-production' : 'pre-production'; }

function createChange({ orderId, po, field, to, reason, raisedBy, side, source }) {
  const db = store.get();
  const o = db.orders.find((x) => x.id === orderId || (po && x.po.toLowerCase() === String(po).toLowerCase()));
  if (!o) throw httpErr(404, 'Order not found');
  if (!CHANGEABLE.includes(field)) throw httpErr(400, `field must be one of ${CHANGEABLE.join(', ')}`);
  if (!['brand', 'factory', 'sourcing'].includes(side)) throw httpErr(400, 'side must be brand, factory or sourcing');
  if (to === undefined || to === null || to === '') throw httpErr(400, 'to (new value) is required');
  if (field === 'qty' || field === 'fob') to = Number(to);
  const from = field === 'techPackVersion' ? byId(db.styles, o.styleId).techPackVersion : o[field];
  if (String(from) === String(to)) throw httpErr(400, 'New value is the same as the current value');
  const c = { id: store.nextId('C', db.changes), orderId: o.id, field, from, to, reason: reason || '', raisedBy: raisedBy || side, side, raisedAt: nowIso(), state: 'raised', stage: stageOf(db, o.id), impact: null, acknowledgedBy: null, acknowledgedAt: null, decidedAt: null, source: source || 'manual' };
  db.changes.push(c);
  store.log(c.raisedBy, `Raised change on ${o.po}: ${FIELD_LABELS[field]} ${fmt(field, from)} → ${fmt(field, to)}`, o.id);
  store.save();
  return c;
}

function actOnChange(id, { action, by, side, impact, note }) {
  const db = store.get();
  const c = byId(db.changes, id);
  if (!c) throw httpErr(404, 'Change not found');
  const o = byId(db.orders, c.orderId);
  if (action === 'acknowledge') {
    if (c.state !== 'raised') throw httpErr(409, `Change is already ${c.state}`);
    if (side && side === c.side) throw httpErr(403, 'The other side must acknowledge a change');
    Object.assign(c, { state: 'acknowledged', acknowledgedBy: by || side || 'unknown', acknowledgedAt: nowIso(), impact: impact || null });
    store.log(c.acknowledgedBy, `Acknowledged change ${c.id} on ${o.po}${impact ? ' · impact: ' + JSON.stringify(impact) : ''}`, o.id);
  } else if (action === 'apply' || action === 'accept') {
    if (!['raised', 'acknowledged'].includes(c.state)) throw httpErr(409, `Change is already ${c.state}`);
    if (c.state === 'raised') { if (side && side === c.side) throw httpErr(403, 'The other side must acknowledge before applying'); c.acknowledgedBy = by || side; c.acknowledgedAt = nowIso(); }
    applyValue(db, o, c);
    Object.assign(c, { state: 'applied', decidedAt: nowIso() });
    store.log(by || side || 'unknown', `Applied change ${c.id} on ${o.po}: ${FIELD_LABELS[c.field]} now ${fmt(c.field, c.to)}`, o.id);
  } else if (action === 'reject') {
    if (!['raised', 'acknowledged'].includes(c.state)) throw httpErr(409, `Change is already ${c.state}`);
    Object.assign(c, { state: 'rejected', decidedAt: nowIso(), rejectNote: note || '' });
    store.log(by || side || 'unknown', `Rejected change ${c.id} on ${o.po}${note ? ': ' + note : ''}`, o.id);
  } else throw httpErr(400, 'action must be acknowledge, apply or reject');
  store.save();
  return c;
}

function applyValue(db, o, c) {
  if (c.field === 'techPackVersion') { byId(db.styles, o.styleId).techPackVersion = c.to; return; }
  if (c.field === 'exFactory') {
    const shift = diffDays(c.to, o.exFactory);
    o.exFactory = c.to;
    db.milestones.filter((m) => m.orderId === o.id && !m.actual).forEach((m) => { m.revised = addDays(due(m), shift); });
    return;
  }
  o[c.field] = c.to;
  if (c.field === 'qty') { const tot = Object.values(o.sizes).reduce((a, b) => a + b, 0); let left = c.to; const ks = Object.keys(o.sizes); ks.forEach((k, i) => { o.sizes[k] = i === ks.length - 1 ? left : Math.round((o.sizes[k] / tot) * c.to); left -= o.sizes[k]; }); }
}

function updateMilestone(id, { actual, revised, by }) {
  const db = store.get();
  const m = byId(db.milestones, id);
  if (!m) throw httpErr(404, 'Milestone not found');
  const o = byId(db.orders, m.orderId);
  if (actual !== undefined) m.actual = actual === 'today' ? today() : actual;
  if (revised !== undefined) m.revised = revised;
  const ap = db.approvals.find((a) => a.milestoneId === m.id);
  if (ap && m.actual) Object.assign(ap, { decision: 'Approved', decidedOn: m.actual });
  store.log(by || 'unknown', `${m.name} on ${o.po}: ${m.actual ? 'done ' + m.actual : 'revised to ' + m.revised}`, o.id);
  store.save();
  return { ...m, due: due(m) };
}

function decideApproval(id, { decision, comments, by }) {
  const db = store.get();
  const a = byId(db.approvals, id);
  if (!a) throw httpErr(404, 'Approval not found');
  const o = byId(db.orders, a.orderId);
  if (decision === 'Approved') { Object.assign(a, { decision, decidedOn: today(), comments: comments || a.comments }); byId(db.milestones, a.milestoneId).actual = today(); }
  else if (decision === 'Rejected') { Object.assign(a, { decision: 'Pending', round: a.round + 1, submitted: null, actionBy: 'factory', comments: comments || 'Rejected, resubmit' }); }
  else throw httpErr(400, 'decision must be Approved or Rejected');
  store.log(by || 'brand', `${a.type} ${decision.toLowerCase()} on ${o.po}${comments ? ': ' + comments : ''}`, o.id);
  store.save();
  return a;
}

function httpErr(status, message) { const e = new Error(message); e.status = status; return e; }

module.exports = { orderHealth, listOrders, getOrder, dashboard, factoryScorecards, brandMetrics, createChange, actOnChange, updateMilestone, decideApproval, FIELD_LABELS, CHANGEABLE, httpErr, fmt };

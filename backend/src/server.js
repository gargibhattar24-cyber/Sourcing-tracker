const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const store = require('./store');
const logic = require('./logic');
const importer = require('./importer');
const { today } = require('./dates');
const { TNA_TEMPLATE } = require('./seed');

store.load();
const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const wrap = (fn) => (req, res) => { try { const out = fn(req, res); if (out !== undefined) res.json(out); } catch (e) { res.status(e.status || 500).json({ error: e.message }); } };

app.get('/api', (req, res) => res.json({
  endpoints: [
    'GET  /api/health', 'GET  /api/dashboard?brand=&factory=', 'GET  /api/orders?status=delayed|at_risk|on_track|shipped&brand=&factory=&search=',
    'GET  /api/orders/:idOrPo', 'GET  /api/changes?state=raised|acknowledged|applied|rejected', 'POST /api/changes {po|orderId, field, to, reason, raisedBy, side}',
    'PATCH /api/changes/:id {action: acknowledge|apply|reject, by, side, impact, note}', 'GET  /api/approvals?pending=true', 'PATCH /api/approvals/:id {decision: Approved|Rejected, comments, by}',
    'PATCH /api/milestones/:id {actual|revised, by}', 'GET  /api/factories', 'GET  /api/brands', 'GET  /api/tna-template', 'GET  /api/activity',
    'POST /api/import/preview (multipart "file") or {rows, source}', 'POST /api/import/apply {diffs, side, by, source}', 'POST /api/reset',
  ],
}));
app.get('/api/health', (req, res) => res.json({ ok: true, today: today(), seededAt: store.get().meta.seededAt }));
app.get('/api/dashboard', wrap((req) => logic.dashboard(req.query)));
app.get('/api/orders', wrap((req) => logic.listOrders(req.query)));
app.get('/api/orders/:id', wrap((req) => { const o = logic.getOrder(req.params.id); if (!o) throw logic.httpErr(404, 'Order not found'); return o; }));
app.get('/api/changes', wrap((req) => {
  const db = store.get();
  return db.changes.filter((c) => !req.query.state || c.state === req.query.state).sort((a, b) => b.raisedAt.localeCompare(a.raisedAt))
    .map((c) => ({ ...c, po: db.orders.find((o) => o.id === c.orderId).po, label: logic.FIELD_LABELS[c.field], fromText: logic.fmt(c.field, c.from), toText: logic.fmt(c.field, c.to) }));
}));
app.post('/api/changes', wrap((req, res) => { res.status(201); return logic.createChange(req.body || {}); }));
app.patch('/api/changes/:id', wrap((req) => logic.actOnChange(req.params.id, req.body || {})));
app.get('/api/approvals', wrap((req) => {
  const db = store.get();
  return db.approvals.filter((a) => (req.query.pending ? a.decision === 'Pending' : true))
    .map((a) => { const o = db.orders.find((x) => x.id === a.orderId); const s = db.styles.find((x) => x.id === o.styleId); return { ...a, po: o.po, style: s.name, category: s.category }; })
    .sort((a, b) => a.due.localeCompare(b.due));
}));
app.patch('/api/approvals/:id', wrap((req) => logic.decideApproval(req.params.id, req.body || {})));
app.patch('/api/milestones/:id', wrap((req) => logic.updateMilestone(req.params.id, req.body || {})));
app.get('/api/factories', wrap(() => logic.factoryScorecards()));
app.get('/api/brands', wrap(() => logic.brandMetrics()));
app.get('/api/tna-template', (req, res) => res.json(TNA_TEMPLATE));
app.get('/api/activity', wrap(() => store.get().activity.slice(0, 50)));
app.post('/api/import/preview', upload.single('file'), wrap((req) => {
  if (req.file) return importer.preview(importer.rowsFromWorkbook(req.file.buffer), req.file.originalname);
  return importer.preview((req.body || {}).rows, (req.body || {}).source || 'pasted rows');
}));
app.post('/api/import/apply', wrap((req) => importer.apply(req.body || {})));
app.post('/api/reset', wrap(() => { store.reset(); return { ok: true, seededAt: store.get().meta.seededAt }; }));

// Public MCP endpoint: https://<this app>/mcp (Streamable HTTP, no login).
// The tools live in ../../mcp/src (ES modules), shared with the local stdio server,
// and call this same API over loopback.
const PORT = process.env.PORT || 4000;
let mcpHandler;
app.all('/mcp', async (req, res) => {
  try {
    if (!mcpHandler) {
      const { createMcpHandler } = await import('../../mcp/src/http.js');
      mcpHandler = createMcpHandler({
        apiUrl: process.env.MCP_API_URL || `http://127.0.0.1:${PORT}`,
        actor: process.env.MCP_ACTOR || 'Claude (Sourcing Desk connector)',
      });
    }
    await mcpHandler(req, res);
  } catch (e) {
    console.error('MCP endpoint unavailable:', e);
    if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'MCP server failed to start: ' + e.message }, id: null });
  }
});

// Serve the built frontend and the sample sheet from the same origin (one deploy, one URL).
app.use('/sample', express.static(path.join(__dirname, '..', '..', 'sample-data')));
app.use(express.static(path.join(__dirname, '..', '..', 'frontend', 'dist')));
app.get('/', (req, res) => res.status(404).send('Frontend not built yet. Run: cd frontend && npm install && npm run build'));

if (require.main === module) app.listen(PORT, () => console.log(`Sourcing Desk API on http://localhost:${PORT} (today = ${today()})`));
module.exports = app;

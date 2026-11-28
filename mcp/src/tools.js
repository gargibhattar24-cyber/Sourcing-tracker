// Shared Sourcing Desk MCP tools. Used by:
//  - mcp/src/index.js        local stdio server (e.g. Claude Desktop)
//  - backend/src/server.js   public Streamable HTTP endpoint at /mcp
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import XLSX from 'xlsx';

// Import previews live here, not per MCP session, because the public endpoint is
// stateless: preview_import and apply_import arrive as separate HTTP requests.
const previews = new Map(); // previewId -> preview
const MAX_PREVIEWS = 50;
function rememberPreview(p) {
  const id = 'P' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  previews.set(id, p);
  while (previews.size > MAX_PREVIEWS) previews.delete(previews.keys().next().value);
  return id;
}
function latestPreviewId() { return [...previews.keys()].pop(); }

/**
 * Build an MCP server exposing the Sourcing Desk tools.
 * @param {object} opts
 * @param {string} opts.apiUrl              Base URL of the Sourcing Desk API
 * @param {string} [opts.actor]             Name recorded on changes made through Claude
 * @param {boolean} [opts.allowLocalFiles]  Register preview_import_file, which reads files on
 *                                          this machine. Off for the public server.
 */
export function buildServer({ apiUrl, actor, allowLocalFiles = false }) {
  const API = String(apiUrl).replace(/\/$/, '');
  const ACTOR = actor || 'Claude (on behalf of sourcing team)';
  const server = new McpServer({ name: 'sourcing-desk', version: '1.1.0' });

  async function api(method, p, body) {
    const res = await fetch(API + p, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `API ${res.status} on ${p}`);
    return data;
  }
  const text = (summary, data) => ({ content: [{ type: 'text', text: summary + (data !== undefined ? '\n\n' + JSON.stringify(data, null, 1) : '') }] });
  const fail = (e) => ({ isError: true, content: [{ type: 'text', text: `Error: ${e.message}. Is the Sourcing Desk API running at ${API}?` }] });
  const safe = (fn) => async (args) => { try { return await fn(args || {}); } catch (e) { return fail(e); } };
  const qs = (o) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')).toString(); return s ? '?' + s : ''; };

  server.registerTool('get_dashboard', {
    title: 'Get dashboard',
    description: "Today's sourcing dashboard: orders going into production, ex-factory and inspections today, the ranked needs-action list (delayed / at-risk orders with who is holding them), next 14 days, recent changes and KPIs (OTIF, acknowledgement time). Use for 'what needs my attention today' or a morning briefing.",
    inputSchema: { brand: z.string().optional().describe('Brand name or id to filter, e.g. Northline'), factory: z.string().optional().describe('Factory name or id to filter') },
  }, safe(async ({ brand, factory }) => {
    const d = await api('GET', '/api/dashboard' + qs({ brand, factory }));
    const s = d.summary;
    return text(`Dashboard for ${d.today}: ${s.live} live orders · ${s.delayed} delayed · ${s.atRisk} at risk · ${s.onTrack} on track. OTIF ${d.kpis.otif.value}% (target ${d.kpis.otif.target}%).`, d);
  }));

  server.registerTool('list_orders', {
    title: 'List orders',
    description: 'List orders with their calculated health (delayed, at_risk, on_track, shipped), filterable by status, brand, factory or free-text search (PO, style, colour).',
    inputSchema: { status: z.enum(['delayed', 'at_risk', 'on_track', 'shipped']).optional(), brand: z.string().optional(), factory: z.string().optional(), search: z.string().optional() },
  }, safe(async (a) => {
    const list = await api('GET', '/api/orders' + qs(a));
    const rows = list.map((o) => ({ po: o.po, style: `${o.style.name} (${o.style.category})`, colour: o.colour, brand: o.brand, factory: o.factory, qty: o.qty, exFactory: o.exFactory, status: o.health.status, daysLate: o.health.daysLate, issue: o.health.reasons[0]?.text, next: o.health.next?.name }));
    return text(`${rows.length} orders found.`, rows);
  }));

  server.registerTool('get_order', {
    title: 'Get order',
    description: 'Full detail for one order by PO number (e.g. PO-4512 or 4512): TNA milestones with planned/revised/actual dates, change history, approvals, inspections, shipment and activity.',
    inputSchema: { po: z.string().describe('PO number, e.g. PO-4512 or 4512') },
  }, safe(async ({ po }) => {
    const o = await api('GET', '/api/orders/' + encodeURIComponent(po));
    return text(`${o.po} · ${o.style.name} ${o.colour} · ${o.brand} / ${o.factory} · ${o.qty} pcs · ex-factory ${o.exFactory} · status ${o.health.status}${o.health.daysLate ? ` (+${o.health.daysLate} days)` : ''}.`, o);
  }));

  server.registerTool('list_changes', {
    title: 'List changes',
    description: 'List change requests (quantity, colour, ex-factory date, FOB, tech pack). Filter by state: raised (waiting for acknowledgement), acknowledged, applied, rejected.',
    inputSchema: { state: z.enum(['raised', 'acknowledged', 'applied', 'rejected']).optional() },
  }, safe(async ({ state }) => {
    const list = await api('GET', '/api/changes' + qs({ state }));
    return text(`${list.length} changes.`, list.map((c) => ({ id: c.id, po: c.po, change: `${c.label}: ${c.fromText} → ${c.toText}`, state: c.state, side: c.side, raisedBy: c.raisedBy, raisedAt: c.raisedAt, reason: c.reason })));
  }));

  server.registerTool('raise_change', {
    title: 'Raise change request',
    description: 'Record a change to an order (replaces "please change X" messages on WhatsApp). It starts as "raised" and the OTHER side must acknowledge it. Confirm the details with the user before calling.',
    inputSchema: {
      po: z.string(), field: z.enum(['qty', 'colour', 'exFactory', 'fob', 'techPackVersion', 'notes']),
      new_value: z.string().describe('New value. Dates as YYYY-MM-DD, quantities as plain numbers.'),
      reason: z.string(), side: z.enum(['brand', 'factory', 'sourcing']).describe('Which side is asking for the change'),
      raised_by: z.string().optional().describe('Person raising it'),
    },
  }, safe(async (a) => {
    const c = await api('POST', '/api/changes', { po: a.po, field: a.field, to: a.new_value, reason: a.reason, side: a.side, raisedBy: a.raised_by || ACTOR, source: 'claude' });
    return text(`Raised change ${c.id} on ${a.po}: ${a.field} ${c.from} → ${c.to}. Waiting for the ${a.side === 'brand' ? 'factory' : 'brand'} to acknowledge.`, c);
  }));

  server.registerTool('respond_to_change', {
    title: 'Acknowledge, apply or reject a change',
    description: 'Act on a change request: acknowledge (other side has seen it, optionally with impact), apply (accept and update the order; an ex-factory change shifts open TNA dates), or reject.',
    inputSchema: {
      change_id: z.string().describe('e.g. C3'), action: z.enum(['acknowledge', 'apply', 'reject']), side: z.enum(['brand', 'factory', 'sourcing']),
      by: z.string().optional(), impact_days: z.number().optional().describe('Days the change moves ex-factory, if known'), impact_cost: z.string().optional(), note: z.string().optional(),
    },
  }, safe(async (a) => {
    const impact = a.impact_days !== undefined || a.impact_cost ? { exFactoryDays: a.impact_days, cost: a.impact_cost } : undefined;
    const c = await api('PATCH', '/api/changes/' + a.change_id, { action: a.action, side: a.side, by: a.by || ACTOR, impact, note: a.note });
    return text(`Change ${c.id} is now ${c.state}.`, c);
  }));

  server.registerTool('update_milestone', {
    title: 'Update TNA milestone',
    description: 'Mark a time-and-action milestone done (actual date) or give it a revised date. Milestone can be a key (fabric_inhouse, pp_sample, cutting, sewing, final_insp, ex_factory…) or part of its name.',
    inputSchema: { po: z.string(), milestone: z.string(), actual_date: z.string().optional().describe("YYYY-MM-DD or 'today'"), revised_date: z.string().optional(), by: z.string().optional() },
  }, safe(async (a) => {
    const o = await api('GET', '/api/orders/' + encodeURIComponent(a.po));
    const q = a.milestone.toLowerCase();
    const qk = q.replace(/[^a-z0-9]+/g, '_');
    const cands = o.milestones.filter((x) => x.key === q || x.key.includes(qk) || x.name.toLowerCase().includes(q));
    // Prefer an exact key, then milestones that are still open (overdue first).
    const m = cands.find((x) => x.key === q) || cands.filter((x) => !x.actual).sort((a, b) => a.due.localeCompare(b.due))[0] || cands[0];
    if (!m) throw new Error(`No milestone matching "${a.milestone}" on ${o.po}. Options: ${o.milestones.map((x) => x.key).join(', ')}`);
    const body = { by: a.by || ACTOR }; if (a.actual_date) body.actual = a.actual_date; if (a.revised_date) body.revised = a.revised_date;
    const r = await api('PATCH', '/api/milestones/' + m.id, body);
    return text(`${o.po} · ${r.name}: ${r.actual ? 'done on ' + r.actual : 'revised to ' + r.revised}.`, r);
  }));

  server.registerTool('decide_approval', {
    title: 'Approve or reject a sample',
    description: 'Approve or reject a pending sample/approval (lab dip, fit, trims, PP sample, size set). Find ids with get_order or list_pending_approvals.',
    inputSchema: { approval_id: z.string(), decision: z.enum(['Approved', 'Rejected']), comments: z.string().optional(), by: z.string().optional() },
  }, safe(async (a) => {
    const r = await api('PATCH', '/api/approvals/' + a.approval_id, { decision: a.decision, comments: a.comments, by: a.by || ACTOR });
    return text(`${r.type} for ${r.orderId}: ${a.decision === 'Approved' ? 'approved' : `rejected, round ${r.round} requested`}.`, r);
  }));

  server.registerTool('list_pending_approvals', {
    title: 'List pending approvals',
    description: 'Samples and approvals waiting for a decision, soonest due first, with who must act.',
    inputSchema: {},
  }, safe(async () => { const l = await api('GET', '/api/approvals?pending=true'); return text(`${l.length} pending approvals.`, l); }));

  server.registerTool('factory_scorecards', {
    title: 'Factory scorecards',
    description: 'Per-factory performance from live data: OTIF %, average days late, TNA on-time %, first-time-right samples, final inspection pass rate, change acknowledgement hours, capacity loading, expiring certificates. Also returns brand-side metrics (late changes, approval turnaround, delays caused by the brand).',
    inputSchema: {},
  }, safe(async () => { const [f, b] = await Promise.all([api('GET', '/api/factories'), api('GET', '/api/brands')]); return text('Factory scorecards and brand metrics.', { factories: f, brands: b }); }));

  server.registerTool('preview_import', {
    title: 'Preview import (rows)',
    description: "Compare rows of order data against the dashboard and get PROPOSED changes, without writing anything. Use when the user pastes a table or a WhatsApp/email message: first extract it into rows (objects whose keys are the column names, e.g. {'PO No': '4498', 'Ex-Fty': '28-Feb-27', 'Qty': 3600}). Show the user the proposed lines and ask which to apply.",
    inputSchema: { rows: z.array(z.record(z.string(), z.any())).describe('Rows keyed by column name'), source: z.string().optional().describe('Where the data came from, e.g. "WhatsApp, Noida Garments group"') },
  }, safe(async ({ rows, source }) => {
    const p = await api('POST', '/api/import/preview', { rows, source: source || 'pasted rows' });
    const previewId = rememberPreview(p);
    return text(`Preview ${previewId}: ${p.diffs.length} proposed changes from ${p.rows} rows${p.unknownPOs.length ? `; unknown POs: ${p.unknownPOs.join(', ')}` : ''}. Nothing has been written yet. Lines marked "check" used a loose column match.`, { preview_id: previewId, mapping: p.mapping, proposed: p.diffs.map((d) => ({ id: d.id, po: d.po, change: `${d.label}: ${d.fromText} → ${d.toText}`, kind: d.kind, confidence: d.confidence, column: d.column })), unknownPOs: p.unknownPOs });
  }));

  if (allowLocalFiles) {
    server.registerTool('preview_import_file', {
      title: 'Preview import (Excel/CSV file)',
      description: 'Read an Excel (.xlsx/.xls) or CSV file from this computer (e.g. a factory TNA or order sheet), map its columns to dashboard fields, and return PROPOSED changes without writing anything.',
      inputSchema: { file_path: z.string().describe('Absolute path, or ~/ path, to the .xlsx/.xls/.csv file'), sheet: z.string().optional() },
    }, safe(async ({ file_path, sheet }) => {
      const fp = file_path.startsWith('~') ? path.join(os.homedir(), file_path.slice(1)) : file_path;
      if (!fs.existsSync(fp)) throw new Error(`File not found: ${fp}`);
      const wb = XLSX.read(fs.readFileSync(fp), { type: 'buffer', cellDates: true });
      const ws = wb.Sheets[sheet || wb.SheetNames[0]];
      if (!ws) throw new Error(`Sheet not found. Sheets: ${wb.SheetNames.join(', ')}`);
      const grid = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
      const hi = grid.slice(0, 15).findIndex((r) => r.some((c) => /^(po|po ?no|po ?number|po ?#|order ?no|order ?number|buyer ?po)\.?$/i.test(String(c).trim())));
      if (hi < 0) throw new Error('No PO / order number column found in the first 15 rows');
      const headers = grid[hi].map(String);
      const rows = grid.slice(hi + 1).filter((r) => r.some((c) => c !== '')).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] instanceof Date ? r[i].toISOString().slice(0, 10) : r[i]])));
      const p = await api('POST', '/api/import/preview', { rows, source: path.basename(fp) });
      const previewId = rememberPreview(p);
      return text(`Preview ${previewId}: read ${rows.length} rows from ${path.basename(fp)}. ${p.diffs.length} proposed changes${p.unknownPOs.length ? `; unknown POs: ${p.unknownPOs.join(', ')}` : ''}. Nothing has been written yet.`, { preview_id: previewId, mapping: p.mapping, proposed: p.diffs.map((d) => ({ id: d.id, po: d.po, change: `${d.label}: ${d.fromText} → ${d.toText}`, kind: d.kind, confidence: d.confidence })), unknownPOs: p.unknownPOs });
    }));
  }

  server.registerTool('apply_import', {
    title: 'Apply approved import lines',
    description: 'Apply the lines the user approved from the most recent preview. Order field lines become change requests the other side must acknowledge; milestone lines are recorded as progress. Only call after the user has explicitly approved the lines.',
    inputSchema: { preview_id: z.string().optional().describe('preview_id returned by preview_import (defaults to the most recent preview)'), diff_ids: z.array(z.string()).describe('Ids from the preview, e.g. ["D1","D3"], or ["all"]'), side: z.enum(['brand', 'factory', 'sourcing']).describe('Whose data this is'), by: z.string().optional() },
  }, safe(async ({ preview_id, diff_ids, side, by }) => {
    const lastPreview = previews.get(preview_id || latestPreviewId());
    if (!lastPreview) throw new Error(preview_id ? `Preview ${preview_id} not found (it may have expired). Run preview_import again` : 'No preview yet. Run preview_import first');
    const diffs = diff_ids.includes('all') ? lastPreview.diffs : lastPreview.diffs.filter((d) => diff_ids.includes(d.id));
    if (!diffs.length) throw new Error('None of those ids are in the last preview');
    const r = await api('POST', '/api/import/apply', { diffs, side, by: by || ACTOR, source: lastPreview.source });
    return text(`Applied ${r.applied} line(s)${r.failed ? `, ${r.failed} failed` : ''}. Field changes are now waiting for acknowledgement.`, r);
  }));

  server.registerPrompt('morning_briefing', {
    title: 'Morning briefing',
    description: 'Summarise what needs attention today across all orders',
    argsSchema: { brand: z.string().optional() },
  }, ({ brand }) => ({ messages: [{ role: 'user', content: { type: 'text', text: `Call get_dashboard${brand ? ` for brand ${brand}` : ''}. Give me a short morning briefing: the 3 most urgent items with who must act and the next step, anything going into production or ex-factory today, changes nobody has acknowledged, and one line on OTIF against target.` } }] }));

  return server;
}

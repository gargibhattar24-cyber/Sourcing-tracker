// Tiny JSON-file store. Good enough for a prototype; swap for Postgres later
// without touching the API layer (all access goes through these functions).
const fs = require('fs');
const path = require('path');
const { seed } = require('./seed');
const { nowIso } = require('./dates');

const FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json');
let db = null;

function load() {
  const reseed = process.env.RESEED_ON_START !== 'false';
  if (!reseed && fs.existsSync(FILE)) db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  else { db = seed(); save(); }
  return db;
}
function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(db, null, 2));
}
function get() { return db || load(); }
function reset() { db = seed(); save(); return db; }
function log(actor, text, orderId) { get().activity.unshift({ at: nowIso(), actor, text, orderId: orderId || null }); }
function nextId(prefix, list) { return prefix + (list.reduce((mx, x) => Math.max(mx, +String(x.id).replace(/\D/g, '') || 0), 0) + 1); }

module.exports = { load, save, get, reset, log, nextId };

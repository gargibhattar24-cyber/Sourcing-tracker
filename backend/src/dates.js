// Date helpers. All dates are stored as 'YYYY-MM-DD' strings.
const TZ = process.env.APP_TZ || 'Asia/Kolkata';

function today() {
  if (process.env.TODAY) return process.env.TODAY; // override for demos/tests
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function toMs(d) { return Date.parse(d + 'T00:00:00Z'); }
function addDays(d, n) { return new Date(toMs(d) + n * 864e5).toISOString().slice(0, 10); }
function diffDays(a, b) { return Math.round((toMs(a) - toMs(b)) / 864e5); } // a - b
function nowIso() { return new Date().toISOString(); }

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');

// Parse the many date shapes found in factory spreadsheets into YYYY-MM-DD (or null).
function parseLooseDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
  if (typeof v === 'number') {
    // Excel serial date (days since 1899-12-30)
    if (v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10);
    return null;
  }
  const s = String(v).trim();
  let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/))) { // DD/MM/YYYY (Indian convention)
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    return `${y}-${pad(m[2])}-${pad(m[1])}`;
  }
  if ((m = s.match(/^(\d{1,2})[\s\-]([A-Za-z]{3,4})[A-Za-z]*[\s\-,]*(\d{2,4})?$/))) { // 19-Jan-2027, 19 Jan
    const mo = MONTHS[m[2].toLowerCase()];
    if (!mo) return null;
    let y = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : today().slice(0, 4);
    return `${y}-${pad(mo)}-${pad(m[1])}`;
  }
  if ((m = s.match(/^([A-Za-z]{3,4})[A-Za-z]*\s+(\d{1,2}),?\s*(\d{4})?$/))) { // Jan 19, 2027
    const mo = MONTHS[m[1].toLowerCase()];
    if (!mo) return null;
    return `${m[3] || today().slice(0, 4)}-${pad(mo)}-${pad(m[2])}`;
  }
  return null;
}

module.exports = { today, addDays, diffDays, nowIso, parseLooseDate };

// All calls go to the same origin (/api) unless VITE_API_URL points elsewhere.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
async function req(method, path, body, isForm) {
  const res = await fetch(BASE + path, { method, headers: body && !isForm ? { 'content-type': 'application/json' } : {}, body: isForm ? body : body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
export const api = {
  dashboard: (q = '') => req('GET', '/api/dashboard' + q),
  orders: (q = '') => req('GET', '/api/orders' + q),
  order: (po) => req('GET', '/api/orders/' + encodeURIComponent(po)),
  changes: (state) => req('GET', '/api/changes' + (state ? '?state=' + state : '')),
  raiseChange: (b) => req('POST', '/api/changes', b),
  actChange: (id, b) => req('PATCH', '/api/changes/' + id, b),
  approvals: () => req('GET', '/api/approvals?pending=true'),
  decide: (id, b) => req('PATCH', '/api/approvals/' + id, b),
  milestone: (id, b) => req('PATCH', '/api/milestones/' + id, b),
  factories: () => req('GET', '/api/factories'),
  brands: () => req('GET', '/api/brands'),
  previewFile: (file) => { const f = new FormData(); f.append('file', file); return req('POST', '/api/import/preview', f, true); },
  previewRows: (rows, source) => req('POST', '/api/import/preview', { rows, source }),
  applyImport: (b) => req('POST', '/api/import/apply', b),
  reset: () => req('POST', '/api/reset'),
};

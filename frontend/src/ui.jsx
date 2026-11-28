import React from 'react';
// Shared bits: photos, status pills, formatting, tiny hash router.
const PHOTO = { tee: 'tee-navy', dress: 'dress-rose', denim: 'denim-indigo', shirt: 'shirt-white', jacket: 'jacket-olive', polo: 'polo-white' };
export function photoFor(category, colour) {
  let k = PHOTO[category];
  if (category === 'hoodie') k = ['Ecru', 'White', 'Grey marl'].includes(colour) ? 'hoodie-ecru' : 'hoodie-indigo';
  return k ? `/garments/${k}.jpg` : null;
}
export function Photo({ category, colour, size = 44, alt }) {
  const src = photoFor(category, colour);
  const st = { width: size, height: size, borderRadius: size > 60 ? 14 : 10, objectFit: 'cover', background: '#EFEFED', flex: 'none' };
  if (src) return <img src={src} alt={alt || category} style={st} />;
  return <span className="tile" style={{ ...st, display: 'flex' }} aria-label={alt || category}><svg width={size / 2} height={size / 2} viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.4" strokeLinejoin="round"><path d="M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3c-.6 1.5-2 2.4-4 2.4S8.6 4.5 8 3z" /></svg></span>;
}
export function Status({ status, daysLate }) {
  if (status === 'delayed') return <span className="pill red">● Delayed +{daysLate}d</span>;
  if (status === 'at_risk') return <span className="pill amber">● At risk</span>;
  if (status === 'on_track') return <span className="pill green">● On track</span>;
  return <span className="pill grey">Shipped</span>;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (d, year) => { if (!d) return '—'; const [y, m, dd] = d.split('-'); return `${+dd} ${MON[+m - 1]}${year ? ' ' + y : ''}`; };
export const ago = (iso) => { const h = (Date.now() - Date.parse(iso)) / 36e5; if (h < 1) return 'just now'; if (h < 24) return Math.round(h) + ' h ago'; if (h < 48) return 'Yesterday'; return fmtDate(iso.slice(0, 10)); };
export const n = (x) => Number(x).toLocaleString('en-IN');
export function useHashRoute() {
  const [hash, setHash] = React.useState(window.location.hash || '#/');
  React.useEffect(() => { const f = () => { setHash(window.location.hash || '#/'); window.scrollTo(0, 0); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return hash.slice(1);
}
export function useLoad(fn, deps) {
  const [state, setState] = React.useState({ data: null, error: null, loading: true });
  const load = React.useCallback(() => { setState((s) => ({ ...s, loading: true })); fn().then((data) => setState({ data, error: null, loading: false })).catch((e) => setState({ data: null, error: e.message, loading: false })); }, deps);
  React.useEffect(load, [load]);
  return { ...state, reload: load };
}
export function Loading({ error }) {
  return <div className="card" style={{ padding: 24, color: error ? '#B42318' : '#6B6A66' }}>{error ? `Couldn't load: ${error}. If the server was asleep, wait a few seconds and refresh.` : 'Loading…'}</div>;
}
export function Toast({ msg }) { return msg ? <div className="toast" role="status">{msg}</div> : null; }

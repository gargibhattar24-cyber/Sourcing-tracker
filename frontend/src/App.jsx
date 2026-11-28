import React from 'react';
import { useHashRoute, Toast } from './ui.jsx';
import { api } from './api.js';
import Home from './pages/Home.jsx';
import Orders from './pages/Orders.jsx';
import Order from './pages/Order.jsx';
import Changes from './pages/Changes.jsx';
import Approvals from './pages/Approvals.jsx';
import Scorecards from './pages/Scorecards.jsx';
import Import from './pages/Import.jsx';

const I = {
  home: 'M3 11 12 4l9 7v9h-6v-6H9v6H3z', orders: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4', changes: 'M4 7h13l-3-3M20 17H7l3 3',
  approvals: 'M20 6 9 17l-5-5', scorecards: 'M4 20V10M10 20V4M16 20v-7M22 20H2', import: 'M12 15V3m0 0L8 7m4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
};
const Icon = ({ d }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={d} /></svg>;

export default function App() {
  const route = useHashRoute();
  const [counts, setCounts] = React.useState({});
  const [toast, setToast] = React.useState('');
  const notify = React.useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 3000); }, []);
  const refreshCounts = React.useCallback(() => {
    Promise.all([api.dashboard(), api.approvals()]).then(([d, a]) => setCounts({ orders: d.summary.live + d.summary.shipped, changes: d.kpis.unacknowledgedChanges, approvals: a.length })).catch(() => {});
  }, []);
  React.useEffect(refreshCounts, [route]);
  const ctx = { notify, refreshCounts };

  const [routePath, query = ''] = route.split('?');
  const [path, ...rest] = routePath.split('/').filter(Boolean);
  let page;
  if (!path) page = <Home {...ctx} />;
  else if (path === 'orders' && rest[0]) page = <Order po={decodeURIComponent(rest[0])} {...ctx} />;
  else if (path === 'orders') page = <Orders query={query} {...ctx} />;
  else if (path === 'changes') page = <Changes {...ctx} />;
  else if (path === 'approvals') page = <Approvals {...ctx} />;
  else if (path === 'scorecards') page = <Scorecards {...ctx} />;
  else if (path === 'import') page = <Import {...ctx} />;
  else page = <div className="card" style={{ padding: 24 }}>Page not found. <a href="#/">Go home</a></div>;

  const nav = [['', 'Home', 'home'], ['orders', 'Orders', 'orders', counts.orders, true], ['changes', 'Changes', 'changes', counts.changes], ['approvals', 'Approvals', 'approvals', counts.approvals], ['scorecards', 'Scorecards', 'scorecards'], ['import', 'Import with Claude', 'import']];
  return (
    <div className="app">
      <aside className="side">
        <a href="#/" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 4px', textDecoration: 'none' }}>
          <span style={{ width: 34, height: 34, borderRadius: 10, background: '#111', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13 }}>SD</span>
          <span style={{ fontWeight: 700, fontSize: 16 }}>Sourcing Desk</span>
        </a>
        <form onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.target).get('q'); window.location.hash = '#/orders?search=' + encodeURIComponent(q); }}>
          <input name="q" type="search" className="field" placeholder="Search PO, style…" aria-label="Search orders" style={{ width: '100%' }} />
        </form>
        <nav aria-label="Main" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {nav.map(([p, label, icon, count, plain]) => (
            <a key={label} href={'#/' + p} className={'nav' + ((path || '') === p ? ' on' : '')}>
              <Icon d={I[icon]} />{label}
              {count ? plain ? <span className="muted small" style={{ marginLeft: 'auto' }}>{count}</span> : <span className="badge">{count}</span> : null}
            </a>
          ))}
        </nav>
        <div className="user" style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 10, padding: 12, border: '1px solid #E7E6E3', borderRadius: 12 }}>
          <span style={{ width: 32, height: 32, borderRadius: 99, background: '#E7E6E3', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 600 }}>AR</span>
          <div style={{ fontSize: 13 }}><div style={{ fontWeight: 600 }}>Ananya R.</div><div className="muted small">Merchandiser</div></div>
        </div>
      </aside>
      <main className="main">{page}</main>
      <Toast msg={toast} />
    </div>
  );
}

import React from 'react';
import { api } from '../api.js';
import { Photo, Status, useLoad, Loading, fmtDate, n } from '../ui.jsx';

export default function Orders({ query }) {
  const init = new URLSearchParams(query);
  const [status, setStatus] = React.useState(init.get('status') || '');
  const [search, setSearch] = React.useState(init.get('search') || '');
  const [brand, setBrand] = React.useState('');
  const [factory, setFactory] = React.useState('');
  const { data, error } = useLoad(() => api.orders('?' + new URLSearchParams({ ...(search && { search }), ...(brand && { brand }), ...(factory && { factory }) })), [search, brand, factory]);
  if (!data) return <Loading error={error} />;
  const rank = { delayed: 0, at_risk: 1, on_track: 2, shipped: 3 };
  const all = [...data].sort((a, b) => rank[a.health.status] - rank[b.health.status] || b.health.daysLate - a.health.daysLate || a.exFactory.localeCompare(b.exFactory));
  const list = all.filter((o) => !status || o.health.status === status);
  const c = (k) => all.filter((o) => o.health.status === k).length;
  return (
    <>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'center' }}>
        <div><h1 className="h1">Orders</h1><div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{all.length} orders</div></div>
        <a className="btn" href="#/import">Import sheet</a>
      </header>
      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="head">
          <div className="tabs" role="tablist">
            {[['', `All ${all.length}`], ['delayed', `Delayed ${c('delayed')}`], ['at_risk', `At risk ${c('at_risk')}`], ['on_track', `On track ${c('on_track')}`], ['shipped', `Shipped ${c('shipped')}`]].map(([k, l]) => <button key={k} role="tab" aria-selected={status === k} className={'tab' + (status === k ? ' on' : '')} onClick={() => setStatus(k)}>{l}</button>)}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input className="field" type="search" placeholder="Search PO, style, colour" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className="field" aria-label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">All brands</option><option>Northline</option><option>Aster &amp; Co</option><option>Kova Studio</option></select>
            <select className="field" aria-label="Factory" value={factory} onChange={(e) => setFactory(e.target.value)}><option value="">All factories</option><option>Tiruppur Knits</option><option>Bengaluru Apparel Works</option><option>Noida Garments</option><option>Ludhiana Woollens</option></select>
          </div>
        </div>
        <div className="scroll"><table style={{ minWidth: 1000 }}>
          <thead><tr><th className="th">Order</th><th className="th">Brand</th><th className="th">Factory</th><th className="th">Qty (pcs)</th><th className="th">Ex-factory</th><th className="th">Next milestone</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>{list.map((o) => (
            <tr key={o.id}>
              <td className="td"><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Photo category={o.style.category} colour={o.colour} alt={o.style.name} /><div><a href={'#/orders/' + o.po} style={{ fontWeight: 600 }}>{o.po}</a><div className="small muted">{o.style.name} · {o.colour}</div></div></div></td>
              <td className="td">{o.brand}</td><td className="td">{o.factory}</td><td className="td">{n(o.qty)}</td><td className="td">{fmtDate(o.exFactory, true)}</td>
              <td className="td">{o.health.next ? <>{o.health.next.name}<div className="small muted">{fmtDate(o.health.next.due)}</div></> : <span className="muted">—</span>}</td>
              <td className="td"><Status status={o.health.status} daysLate={o.health.daysLate} /></td>
              <td className="td" style={{ textAlign: 'right' }}><a className="btn2 sm" href={'#/orders/' + o.po}>Open</a></td>
            </tr>))}
            {!list.length && <tr><td className="td muted" colSpan="8">No orders match.</td></tr>}
          </tbody>
        </table></div>
      </section>
    </>
  );
}

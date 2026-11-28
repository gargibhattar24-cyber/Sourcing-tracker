import React from 'react';
import { api } from '../api.js';
import { useLoad, Loading } from '../ui.jsx';

const pct = (v, good) => v == null ? <span className="muted">—</span> : <span style={{ fontWeight: 600, color: v >= good ? '#067647' : v >= good - 15 ? '#B54708' : '#B42318' }}>{v}%</span>;
export default function Scorecards() {
  const { data, error } = useLoad(() => Promise.all([api.factories(), api.brands()]), []);
  if (!data) return <Loading error={error} />;
  const [f, b] = data;
  return (
    <>
      <header><h1 className="h1">Scorecards</h1><p className="muted" style={{ fontSize: 14, margin: '6px 0 0' }}>Worked out from live order data. Factories are measured on delivery and quality; brands on how their changes and approvals affect the factories.</p></header>
      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="head"><h2 className="h2">Factories</h2></div>
        <div className="scroll"><table style={{ minWidth: 980 }}>
          <thead><tr><th className="th">Factory</th><th className="th">Live orders</th><th className="th">OTIF</th><th className="th">Critical steps on time</th><th className="th">Samples right first time</th><th className="th">Final QC pass</th><th className="th">Capacity booked (90d)</th><th className="th">Certificates</th></tr></thead>
          <tbody>{f.map((x) => <tr key={x.id}><td className="td"><b>{x.name}</b><div className="small muted">{x.city} · {x.categories.join(', ')}</div></td><td className="td">{x.liveOrders}</td><td className="td">{pct(x.otif, 95)}</td><td className="td">{pct(x.tnaOnTime, 90)}</td><td className="td">{pct(x.firstTimeRightSamples, 80)}</td><td className="td">{pct(x.finalInspectionPass, 95)}</td><td className="td">{x.capacityLoading}%</td><td className="td">{x.certificatesExpiringSoon.length ? <span className="pill amber">{x.certificatesExpiringSoon.map((c) => c.name).join(', ')} expiring</span> : <span className="pill green">Valid</span>}</td></tr>)}</tbody>
        </table></div>
      </section>
      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="head"><h2 className="h2">Brands</h2></div>
        <div className="scroll"><table style={{ minWidth: 700 }}>
          <thead><tr><th className="th">Brand</th><th className="th">Orders</th><th className="th">Changes raised</th><th className="th">Late changes per order</th><th className="th">Avg. approval time</th><th className="th">Delays caused by brand</th></tr></thead>
          <tbody>{b.map((x) => <tr key={x.id}><td className="td"><b>{x.name}</b></td><td className="td">{x.orders}</td><td className="td">{x.changesRaised}</td><td className="td">{x.lateChangesPerOrder}</td><td className="td">{x.avgApprovalTurnaroundDays ?? '—'} days</td><td className="td">{x.delaysCausedByBrand ? <span className="pill red">{x.delaysCausedByBrand}</span> : 0}</td></tr>)}</tbody>
        </table></div>
      </section>
    </>
  );
}

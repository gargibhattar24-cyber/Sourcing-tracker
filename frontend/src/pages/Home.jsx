import React from 'react';
import { api } from '../api.js';
import { Photo, Status, useLoad, Loading, fmtDate, ago, n } from '../ui.jsx';

const ACTION = { delay: 'Open timeline', slip: 'Open timeline', change: 'View change', inspection: 'See QC report', approval: 'Review sample' };

export default function Home({ notify, refreshCounts }) {
  const [brand, setBrand] = React.useState('');
  const [factory, setFactory] = React.useState('');
  const [tab, setTab] = React.useState('all');
  const q = '?' + new URLSearchParams({ ...(brand && { brand }), ...(factory && { factory }) });
  const { data: d, error, reload } = useLoad(() => api.dashboard(q), [q]);
  if (!d) return <Loading error={error} />;
  const s = d.summary, t = d.todayList;
  const na = d.needsAction.filter((x) => tab === 'all' || (tab === 'brand' ? x.holding === 'brand' : x.status === tab));
  const ack = async (c) => { try { await api.actChange(c.id, { action: 'acknowledge', side: c.side === 'brand' ? 'factory' : 'brand', by: 'Ananya R. (sourcing)' }); notify(`Change on ${c.po} acknowledged`); reload(); refreshCounts(); } catch (e) { notify(e.message); } };
  const stat = (label, list, emptyText, link, linkText, icon) => (
    <div className="card stat">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span style={{ fontSize: 13, fontWeight: 600, color: '#3F3F3C' }}>{label}</span>{icon}</div>
      <div className="num">{list.length}</div>
      <div className="small muted">{list.length ? list.slice(0, 2).map((x) => `${x.po} ${x.milestone.split(' ')[0].toLowerCase()}`).join(' · ') : emptyText}</div>
      <a href={link} style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{linkText} →</a>
    </div>
  );
  const next = d.comingUp.find((c) => c.milestone === 'Ex-factory');
  const byDay = {}; d.comingUp.forEach((c) => (byDay[c.due] = byDay[c.due] || []).push(c));
  return (
    <>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
        <div><div className="muted" style={{ fontSize: 13 }}>{new Date(d.today + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · 3 brands · 4 factories</div><h1 className="h1" style={{ marginTop: 4 }}>Threadline Sourcing</h1></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <select className="field" aria-label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">All brands</option><option>Northline</option><option>Aster &amp; Co</option><option>Kova Studio</option></select>
          <select className="field" aria-label="Factory" value={factory} onChange={(e) => setFactory(e.target.value)}><option value="">All factories</option><option>Tiruppur Knits</option><option>Bengaluru Apparel Works</option><option>Noida Garments</option><option>Ludhiana Woollens</option></select>
          <a className="btn" href="#/import">Import sheet</a>
        </div>
      </header>

      <section aria-label="Today" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }}>
        {stat('Starting production', t.intoProduction, 'Nothing starts today', '#/orders', 'View orders')}
        {stat('Leaving factory', t.exFactory, next ? `Next: ${next.po}, ${fmtDate(next.due)}` : 'Nothing ships today', '#/orders?status=on_track', 'View orders')}
        {stat('QC checks today', t.inspections, 'No inspections today', '#/orders', 'View orders')}
        {stat('Samples to approve', t.samplesDue, 'None due today', '#/approvals', 'Review samples')}
      </section>

      <section className="card" aria-label="Order health" style={{ padding: '20px 24px', display: 'flex', flexWrap: 'wrap', gap: '24px 40px', alignItems: 'center' }}>
        <div style={{ flex: '999 1 380px', minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><b style={{ fontSize: 15 }}>Order health</b><span className="small muted">{s.live} live orders</span></div>
          <div style={{ display: 'flex', height: 10, borderRadius: 99, overflow: 'hidden', marginTop: 14, gap: 3 }}>
            <div style={{ flex: s.delayed, background: '#D92D20' }} /><div style={{ flex: s.atRisk, background: '#F79009' }} /><div style={{ flex: s.onTrack, background: '#17B26A' }} />
          </div>
          <div style={{ display: 'flex', gap: 20, marginTop: 12, fontSize: 13, flexWrap: 'wrap' }}>
            <span><span style={{ width: 8, height: 8, borderRadius: 99, background: '#D92D20', display: 'inline-block', marginRight: 6 }} /><b>{s.delayed}</b> Delayed</span><span><span style={{ width: 8, height: 8, borderRadius: 99, background: '#F79009', display: 'inline-block', marginRight: 6 }} /><b>{s.atRisk}</b> At risk</span><span><span style={{ width: 8, height: 8, borderRadius: 99, background: '#17B26A', display: 'inline-block', marginRight: 6 }} /><b>{s.onTrack}</b> On track</span>
          </div>
        </div>
        <div style={{ flex: '1 1 160px', borderLeft: '1px solid #EFEEEB', paddingLeft: 24 }}>
          <div className="small muted">On-time in full (OTIF)</div><div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{d.kpis.otif.value ?? '—'}%</div>
          <div className="small" style={{ color: d.kpis.otif.value >= 95 ? '#067647' : '#B42318', marginTop: 2 }}>Target 95% · {d.kpis.otif.shipped - d.kpis.otif.onTimeInFull} of {d.kpis.otif.shipped} late or short</div>
        </div>
        <div style={{ flex: '1 1 160px', borderLeft: '1px solid #EFEEEB', paddingLeft: 24 }}>
          <div className="small muted">Avg. time to acknowledge a change</div><div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{d.kpis.avgAckHours.value ?? '—'} h</div>
          <div className="small" style={{ color: d.kpis.avgAckHours.value <= 24 ? '#067647' : '#B42318', marginTop: 2 }}>{d.kpis.avgAckHours.value <= 24 ? 'Within' : 'Over'} 24 h target</div>
        </div>
      </section>

      <section className="card" aria-labelledby="na" style={{ overflow: 'hidden' }}>
        <div className="head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><h2 id="na" className="h2">Needs action</h2><span className="pill grey">{d.needsAction.length}</span></div>
          <div className="tabs" role="tablist">
            {[['all', `All ${d.needsAction.length}`], ['delayed', `Delayed ${s.delayed}`], ['at_risk', `At risk ${s.atRisk}`], ['brand', `Waiting on brand ${d.needsAction.filter((x) => x.holding === 'brand').length}`]].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
          </div>
        </div>
        <div className="scroll"><table style={{ minWidth: 980 }}>
          <thead><tr><th className="th">Order</th><th className="th">Brand</th><th className="th">Factory</th><th className="th">Issue</th><th className="th">Status</th><th className="th">Waiting on</th><th className="th" style={{ textAlign: 'right' }}>Action</th></tr></thead>
          <tbody>
            {na.map((x) => (
              <tr key={x.orderId}>
                <td className="td"><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Photo category={x.category} colour={x.colour} size={52} alt={x.style} /><div><a href={'#/orders/' + x.po} style={{ fontWeight: 600 }}>{x.po}</a><div className="small muted">{x.style} · {x.colour} · {n(x.qty)} pcs</div></div></div></td>
                <td className="td">{x.brand}</td><td className="td">{x.factory}</td>
                <td className="td" style={{ maxWidth: 260 }}>{x.issue}{x.otherIssues ? <div className="small muted">+{x.otherIssues} more</div> : null}</td>
                <td className="td"><Status status={x.status} daysLate={x.daysLate} /></td>
                <td className="td"><div style={{ fontWeight: 600 }}>{x.holding === 'brand' ? x.brand : x.holding === 'factory' ? x.factory : 'Sourcing team'}</div><div className="small muted" style={{ textTransform: 'capitalize' }}>{x.holding}</div></td>
                <td className="td" style={{ textAlign: 'right' }}><a className="btn sm" href={'#/orders/' + x.po}>{ACTION[x.reasonType] || 'Open'}</a></td>
              </tr>
            ))}
            {!na.length && <tr><td className="td muted" colSpan="7">Nothing needs action right now.</td></tr>}
          </tbody>
        </table></div>
      </section>

      <section className="card" aria-labelledby="ch" style={{ overflow: 'hidden' }}>
        <div className="head"><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><h2 id="ch" className="h2">Changes</h2>{d.kpis.unacknowledgedChanges ? <span className="pill amber">{d.kpis.unacknowledgedChanges} waiting</span> : null}</div><a href="#/changes" style={{ fontSize: 13, fontWeight: 600 }}>See all changes →</a></div>
        <ChangeTable changes={d.recentChanges.slice(0, 5)} onAck={ack} />
      </section>

      <section className="card" style={{ padding: '18px 20px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}><h2 className="h2">Coming up</h2><span className="small muted">Next 14 days</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
          {Object.entries(byDay).slice(0, 5).map(([day, items]) => (
            <div key={day} style={{ background: '#F8F8F7', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700 }}>{new Date(day + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</div>
              <div style={{ fontSize: 13, marginTop: 10, lineHeight: 1.7 }}>
                {items.slice(0, 4).map((c) => <div key={c.milestoneId}>{c.milestone.replace(' approved', '')} · <a href={'#/orders/' + c.po}>{c.po}</a></div>)}
                {items.length > 4 && <span className="muted">+{items.length - 4} more</span>}
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function ChangeTable({ changes, onAck, onApply, onReject }) {
  const st = (c) => c.state === 'raised' ? <span className="pill amber">● Waiting for {c.side === 'brand' ? 'factory' : 'brand'}</span> : c.state === 'acknowledged' ? <span className="pill blue">Acknowledged</span> : c.state === 'applied' ? <span className="pill green">✓ Applied</span> : <span className="pill grey">Rejected</span>;
  return (
    <div className="scroll"><table style={{ minWidth: 860 }}>
      <thead><tr><th className="th">Order</th><th className="th">What changed</th><th className="th">Raised by</th><th className="th">When</th><th className="th">Status</th><th className="th" style={{ textAlign: 'right' }}>Action</th></tr></thead>
      <tbody>{changes.map((c) => (
        <tr key={c.id} style={{ background: c.state === 'raised' ? '#FFFCF5' : undefined }}>
          <td className="td"><a href={'#/orders/' + c.po} style={{ fontWeight: 600 }}>{c.po}</a><div className="small muted">{c.label}</div></td>
          <td className="td"><span className="muted" style={{ textDecoration: 'line-through' }}>{c.fromText}</span> → <b>{c.toText}</b>{c.reason ? <div className="small muted" style={{ maxWidth: 280 }}>{c.reason}</div> : null}</td>
          <td className="td"><span className={'pill ' + (c.side === 'brand' ? 'black' : 'outline')} style={{ textTransform: 'capitalize' }}>{c.side}</span> <span className="small muted">{c.raisedBy}</span></td>
          <td className="td muted">{ago(c.raisedAt)}</td>
          <td className="td">{st(c)}</td>
          <td className="td" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
            {c.state === 'raised' && onAck && <button className="btn sm" onClick={() => onAck(c)}>Acknowledge</button>}
            {c.state === 'acknowledged' && onApply && <><button className="btn2 sm" onClick={() => onReject(c)}>Reject</button> <button className="btn sm" onClick={() => onApply(c)}>Apply</button></>}
            {(c.state === 'applied' || c.state === 'rejected' || (c.state === 'acknowledged' && !onApply)) && <a href={'#/orders/' + c.po} style={{ fontWeight: 600 }}>View</a>}
          </td>
        </tr>))}
      </tbody>
    </table></div>
  );
}

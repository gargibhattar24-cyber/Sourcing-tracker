import React from 'react';
import { api } from '../api.js';
import { Photo, Status, useLoad, Loading, fmtDate, ago, n } from '../ui.jsx';
import { ChangeTable } from './Home.jsx';

const addDays = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const MS = {
  done: [<span className="dot" style={{ background: '#111', color: '#fff' }}>✓</span>, <span className="pill green">Done</span>],
  done_late: [<span className="dot" style={{ background: '#111', color: '#fff' }}>✓</span>, <span className="pill grey">Done late</span>],
  overdue: [<span className="dot" style={{ background: '#D92D20', color: '#fff', fontWeight: 700 }}>!</span>, null],
  due_today: [<span className="dot" style={{ border: '2px solid #111' }} />, <span className="pill outline" style={{ borderColor: '#111' }}>Due today</span>],
  upcoming: [<span className="dot" style={{ border: '2px solid #DAD9D5' }} />, <span className="small muted">Upcoming</span>],
};

export default function Order({ po, notify, refreshCounts }) {
  const { data: o, error, reload } = useLoad(() => api.order(po), [po]);
  const [tab, setTab] = React.useState('timeline');
  const [showChange, setShowChange] = React.useState(false);
  if (!o) return <Loading error={error} />;
  const done = o.milestones.filter((m) => m.actual).length;
  const r = o.health.reasons[0];
  const who = (h) => (h === 'brand' ? o.brand : h === 'factory' ? o.factory : 'the sourcing team');
  const slipMs = r && r.milestoneId && o.milestones.find((m) => m.id === r.milestoneId);
  const riskAfter = slipMs && o.health.status === 'delayed' ? o.milestones.filter((m) => !m.actual && m.critical && m.due > slipMs.due) : [];
  const after = (async (fn, msg) => { try { await fn(); notify(msg); reload(); refreshCounts(); } catch (e) { notify(e.message); } });
  const markDone = (m) => after(() => api.milestone(m.id, { actual: 'today', by: 'Ananya R. (sourcing)' }), `${m.name} marked done`);
  const next = o.milestones.find((m) => !m.actual);
  const chProps = {
    onAck: (c) => after(() => api.actChange(c.id, { action: 'acknowledge', side: c.side === 'brand' ? 'factory' : 'brand', by: 'Ananya R.' }), 'Change acknowledged'),
    onApply: (c) => after(() => api.actChange(c.id, { action: 'apply', side: 'sourcing', by: 'Ananya R.' }), 'Change applied to the order'),
    onReject: (c) => after(() => api.actChange(c.id, { action: 'reject', side: 'sourcing', by: 'Ananya R.' }), 'Change rejected'),
  };
  return (
    <>
      <nav aria-label="Breadcrumb" style={{ fontSize: 13 }} className="muted"><a href="#/orders" className="muted">Orders</a> / <b style={{ color: '#111' }}>{o.po}</b></nav>

      <section className="card" style={{ padding: 24, display: 'flex', flexWrap: 'wrap', gap: 28 }}>
        <Photo category={o.style.category} colour={o.colour} size={168} alt={`${o.colour} ${o.style.name}`} />
        <div style={{ flex: '999 1 420px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}><h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{o.style.name} · {o.colour}</h1><Status status={o.health.status} daysLate={o.health.daysLate} /></div>
              <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>{o.po} · Style {o.style.styleNo} · Tech pack {o.style.techPackVersion}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn2" onClick={() => setShowChange((v) => !v)}>Raise change</button>
              {next && <button className="btn" onClick={() => markDone(next)}>Mark "{next.name}" done</button>}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 16, paddingTop: 16, borderTop: '1px solid #EFEEEB' }}>
            <div className="kv">Brand<b>{o.brand}</b></div><div className="kv">Factory<b>{o.factory}</b></div><div className="kv">Quantity<b>{n(o.qty)} pcs</b></div>
            <div className="kv">FOB price<b>${o.fob.toFixed(2)}</b></div>
            <div className="kv">Ex-factory (agreed)<b>{fmtDate(o.exFactory, true)}</b>{o.originalExFactory !== o.exFactory && <span style={{ textDecoration: 'line-through' }}>{fmtDate(o.originalExFactory, true)}</span>}</div>
            <div className="kv">Shipping<b>{o.shipMode} → {o.destination}</b></div><div className="kv">Merchandiser<b>{o.merchandiser}</b></div>
          </div>
        </div>
      </section>

      {showChange && <RaiseChange o={o} onDone={(msg) => { setShowChange(false); notify(msg); reload(); refreshCounts(); setTab('changes'); }} onCancel={() => setShowChange(false)} />}

      {r && (
        <section style={{ background: o.health.status === 'delayed' ? '#FEF3F2' : '#FFFAEB', border: '1px solid ' + (o.health.status === 'delayed' ? '#FECDCA' : '#FEDF89'), borderRadius: 16, padding: '18px 20px', display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 14, flex: '999 1 420px' }}>
            <span style={{ width: 32, height: 32, borderRadius: 99, background: o.health.status === 'delayed' ? '#D92D20' : '#F79009', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, flex: 'none' }}>!</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{o.health.status === 'delayed' ? "Why it's delayed: " : 'Why it needs attention: '}{r.text}</div>
              <div style={{ fontSize: 13, color: '#3F3F3C', marginTop: 4, lineHeight: 1.55 }}>
                {slipMs && o.health.status === 'delayed' ? <>It was due on {fmtDate(slipMs.due)} and is <b>{r.daysLate} days late</b>, waiting on <b>{who(r.holding)}</b>. It's on the critical path, so {riskAfter.length} later steps slip with it. <b>If it's done today, ex-factory moves to about {fmtDate(addDays(o.exFactory, r.daysLate), true)}.</b></> : <>Waiting on <b>{who(r.holding)}</b>.</>}
                {o.health.reasons.length > 1 && <div className="muted">Also: {o.health.reasons.slice(1).map((x) => x.text).join(' · ')}</div>}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {r.type === 'change' && <button className="btn" onClick={() => setTab('changes')}>Review change</button>}
            {slipMs && <><button className="btn2" style={{ background: '#fff' }} onClick={() => setShowChange(true)}>Agree new ex-factory date</button><button className="btn" onClick={() => markDone(slipMs)}>Mark "{slipMs.name}" done</button></>}
          </div>
        </section>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
        <section className="card" style={{ flex: '999 1 600px', minWidth: 0, overflow: 'hidden' }}>
          <div className="tabs" role="tablist" style={{ margin: 14, display: 'inline-flex' }}>
            {[['timeline', 'Timeline'], ['changes', `Changes ${o.changes.length}`], ['samples', `Samples ${o.approvals.length}`], ['quality', `Quality ${o.inspections.length}`], ['shipment', 'Shipment'], ['activity', 'Activity']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
          </div>
          {tab === 'timeline' && <>
            <div style={{ padding: '0 16px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}><b style={{ fontSize: 14 }}>Time &amp; action plan <span className="muted" style={{ fontWeight: 500 }}>· {done} of {o.milestones.length} done</span></b></div>
            <div style={{ margin: '10px 16px 6px', height: 6, background: '#F1F0ED', borderRadius: 99, overflow: 'hidden' }}><div style={{ width: `${(done / o.milestones.length) * 100}%`, height: '100%', background: '#111' }} /></div>
            <div className="scroll"><div style={{ minWidth: 660 }}>
              <div className="mrow small muted"><span /><span>Milestone</span><span>Owner</span><span>Planned</span><span>Actual</span><span>Status</span></div>
              {o.milestones.map((m) => {
                const atRisk = m.status === 'upcoming' && riskAfter.includes(m);
                const [icon, pill] = MS[m.status];
                return (
                  <div key={m.id} className="mrow" style={{ background: m.status === 'overdue' ? '#FFFBFA' : undefined }}>
                    {atRisk ? <span className="dot" style={{ border: '2px solid #F79009' }} /> : icon}
                    <div style={{ fontWeight: m.status === 'overdue' ? 600 : 500 }}>{m.name}{m.critical && <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.04em', color: '#6B6A66', border: '1px solid #DAD9D5', borderRadius: 4, padding: '1px 5px', marginLeft: 8 }}>CRITICAL</span>}{m.revised && <div className="small muted">Revised from {fmtDate(m.planned)}</div>}</div>
                    <div style={{ textTransform: 'capitalize' }}>{m.owner}</div><div>{fmtDate(m.due)}</div><div className={m.actual ? '' : 'muted'}>{fmtDate(m.actual)}</div>
                    <div>{m.status === 'overdue' ? <button className="btn sm" style={{ background: '#B42318', borderColor: '#B42318' }} onClick={() => markDone(m)} title="Mark done today">Overdue · mark done</button> : atRisk ? <span className="pill amber">At risk</span> : m.status === 'due_today' ? <button className="btn2 sm" onClick={() => markDone(m)}>Mark done</button> : pill}</div>
                  </div>
                );
              })}
            </div></div>
          </>}
          {tab === 'changes' && (o.changes.length ? <ChangeTable changes={o.changes} {...chProps} /> : <p className="muted" style={{ padding: '0 20px 20px' }}>No changes on this order yet. Use "Raise change" to record one.</p>)}
          {tab === 'samples' && <div className="scroll"><table><thead><tr><th className="th">Sample</th><th className="th">Round</th><th className="th">Submitted</th><th className="th">Due</th><th className="th">Decision</th><th className="th">Comments</th></tr></thead><tbody>{o.approvals.map((a) => <tr key={a.id}><td className="td"><b>{a.type}</b></td><td className="td">{a.round}</td><td className="td">{fmtDate(a.submitted)}</td><td className="td">{fmtDate(a.due)}</td><td className="td"><span className={'pill ' + (a.decision === 'Approved' ? 'green' : a.decision === 'Pending' ? 'amber' : 'grey')}>{a.decision}</span></td><td className="td small muted">{a.comments}</td></tr>)}</tbody></table></div>}
          {tab === 'quality' && (o.inspections.length ? <div className="scroll"><table><thead><tr><th className="th">Inspection</th><th className="th">Date</th><th className="th">Inspector</th><th className="th">Result</th><th className="th">Defects</th></tr></thead><tbody>{o.inspections.map((i) => <tr key={i.id}><td className="td"><b>{i.type}</b> <span className="muted">AQL {i.aql}</span></td><td className="td">{fmtDate(i.date)}</td><td className="td">{i.inspector}</td><td className="td"><span className={'pill ' + (i.result === 'Pass' ? 'green' : 'red')}>{i.result}</span></td><td className="td">{i.defectRate}% · {i.topDefect}</td></tr>)}</tbody></table></div> : <p className="muted" style={{ padding: '0 20px 20px' }}>No inspections yet.</p>)}
          {tab === 'shipment' && (o.shipment ? <div style={{ padding: '0 20px 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px,1fr))', gap: 16 }}><div className="kv">Left factory<b>{fmtDate(o.shipment.exFactoryActual, true)}</b></div><div className="kv">Shipped<b>{n(o.shipment.shippedQty)} of {n(o.qty)}</b></div><div className="kv">Mode<b>{o.shipment.mode}</b></div><div className="kv">ETD / ETA<b>{fmtDate(o.shipment.etd)} → {fmtDate(o.shipment.eta)}</b></div><div className="kv">Documents<b>{o.shipment.documents.join(', ')}</b></div></div> : <p className="muted" style={{ padding: '0 20px 20px' }}>Not shipped yet. Planned ex-factory {fmtDate(o.exFactory, true)}.</p>)}
          {tab === 'activity' && <div style={{ padding: '0 20px 20px', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>{o.activity.length ? o.activity.map((a, i) => <div key={i}><span className="small muted">{ago(a.at)} · {a.actor}</span><br />{a.text}</div>) : <span className="muted">No activity logged yet in this session.</span>}</div>}
        </section>

        <div style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <section className="card" style={{ padding: '18px 20px' }}>
            <b style={{ fontSize: 14 }}>Size breakdown</b>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, marginTop: 14 }}>
              {Object.entries(o.sizes).map(([k, v]) => <div key={k} style={{ display: 'grid', gridTemplateColumns: '28px 1fr 56px', gap: 10, alignItems: 'center' }}><span>{k}</span><span style={{ height: 8, background: '#F1F0ED', borderRadius: 99 }}><span style={{ display: 'block', width: `${(v / Math.max(...Object.values(o.sizes))) * 100}%`, height: '100%', background: '#111', borderRadius: 99 }} /></span><span style={{ textAlign: 'right' }}>{n(v)}</span></div>)}
            </div>
          </section>
          <section className="card" style={{ padding: '18px 20px' }}>
            <b style={{ fontSize: 14 }}>Samples</b>
            <div style={{ marginTop: 8, fontSize: 13 }}>{o.approvals.map((a) => <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid #F1F0ED' }}><span>{a.type} <span className="muted">· round {a.round}</span></span><span style={{ fontWeight: 600, color: a.decision === 'Approved' ? '#067647' : a.decision === 'Pending' ? '#B54708' : '#6B6A66' }}>{a.decision === 'Approved' ? 'Approved' : `Due ${fmtDate(a.due)}`}</span></div>)}</div>
          </section>
          <section className="card" style={{ padding: '18px 20px' }}>
            <b style={{ fontSize: 14 }}>Files</b>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, marginTop: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', border: '1px solid #E7E6E3', borderRadius: 10 }}><span><b>Tech pack {o.style.techPackVersion}</b> <span className="muted">· PDF</span></span><span className="muted">Current</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', border: '1px solid #E7E6E3', borderRadius: 10 }}><span><b>Bill of materials</b> <span className="muted">· XLSX</span></span><span className="muted">Current</span></div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function RaiseChange({ o, onDone, onCancel }) {
  const [f, setF] = React.useState({ field: 'exFactory', to: '', reason: '', side: 'factory' });
  const [err, setErr] = React.useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => { e.preventDefault(); try { await api.raiseChange({ po: o.po, ...f, raisedBy: f.side === 'brand' ? o.brand : o.factory }); onDone(`Change raised. Waiting for ${f.side === 'brand' ? o.factory : o.brand} to acknowledge`); } catch (x) { setErr(x.message); } };
  return (
    <form className="card" onSubmit={submit} style={{ padding: 20, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
      <b style={{ width: '100%', fontSize: 15 }}>Raise a change on {o.po}</b>
      <label className="small muted">What<br /><select className="field" value={f.field} onChange={set('field')}><option value="exFactory">Ex-factory date</option><option value="qty">Quantity</option><option value="colour">Colour</option><option value="fob">FOB price</option><option value="techPackVersion">Tech pack version</option></select></label>
      <label className="small muted">New value<br /><input className="field" required type={f.field === 'exFactory' ? 'date' : f.field === 'qty' || f.field === 'fob' ? 'number' : 'text'} step="any" value={f.to} onChange={set('to')} /></label>
      <label className="small muted" style={{ flex: '1 1 220px' }}>Reason<br /><input className="field" style={{ width: '100%' }} value={f.reason} onChange={set('reason')} placeholder="e.g. Fabric delayed at mill" /></label>
      <label className="small muted">Requested by<br /><select className="field" value={f.side} onChange={set('side')}><option value="factory">{o.factory}</option><option value="brand">{o.brand}</option></select></label>
      <button type="button" className="btn2" onClick={onCancel}>Cancel</button><button className="btn">Raise change</button>
      {err && <div style={{ width: '100%', color: '#B42318', fontSize: 13 }}>{err}</div>}
    </form>
  );
}

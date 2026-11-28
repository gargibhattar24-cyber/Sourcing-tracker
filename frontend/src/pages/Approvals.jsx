import React from 'react';
import { api } from '../api.js';
import { Photo, useLoad, Loading, fmtDate } from '../ui.jsx';

export default function Approvals({ notify, refreshCounts }) {
  const { data, error, reload } = useLoad(() => api.approvals(), []);
  if (!data) return <Loading error={error} />;
  const decide = async (a, decision) => { try { await api.decide(a.id, { decision, by: 'Brand reviewer', comments: decision === 'Rejected' ? 'Please revise and resubmit' : '' }); notify(`${a.type} for ${a.po} ${decision.toLowerCase()}`); reload(); refreshCounts(); } catch (e) { notify(e.message); } };
  return (
    <>
      <header><h1 className="h1">Approvals</h1><p className="muted" style={{ fontSize: 14, margin: '6px 0 0' }}>Samples waiting for a decision, soonest due first.</p></header>
      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="scroll"><table style={{ minWidth: 860 }}>
          <thead><tr><th className="th">Order</th><th className="th">Sample</th><th className="th">Round</th><th className="th">Due</th><th className="th">Waiting on</th><th className="th">Notes</th><th className="th" style={{ textAlign: 'right' }}>Decision</th></tr></thead>
          <tbody>{data.map((a) => (
            <tr key={a.id}>
              <td className="td"><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Photo category={a.category} alt={a.style} /><div><a href={'#/orders/' + a.po} style={{ fontWeight: 600 }}>{a.po}</a><div className="small muted">{a.style}</div></div></div></td>
              <td className="td"><b>{a.type}</b></td><td className="td">{a.round}</td><td className="td">{fmtDate(a.due)}</td>
              <td className="td" style={{ textTransform: 'capitalize' }}>{a.actionBy}</td><td className="td small muted" style={{ maxWidth: 260 }}>{a.comments || (a.submitted ? `Submitted ${fmtDate(a.submitted)}` : 'Not submitted yet')}</td>
              <td className="td" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{a.submitted ? <><button className="btn2 sm" onClick={() => decide(a, 'Rejected')}>Reject</button> <button className="btn sm" onClick={() => decide(a, 'Approved')}>Approve</button></> : <span className="small muted">Waiting for factory</span>}</td>
            </tr>))}
            {!data.length && <tr><td className="td muted" colSpan="7">No samples waiting.</td></tr>}
          </tbody>
        </table></div>
      </section>
    </>
  );
}

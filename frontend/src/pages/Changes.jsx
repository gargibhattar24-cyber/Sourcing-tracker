import React from 'react';
import { api } from '../api.js';
import { useLoad, Loading } from '../ui.jsx';
import { ChangeTable } from './Home.jsx';

export default function Changes({ notify, refreshCounts }) {
  const [state, setState] = React.useState('');
  const { data, error, reload } = useLoad(() => api.changes(), []);
  if (!data) return <Loading error={error} />;
  const list = data.filter((c) => !state || c.state === state);
  const run = (fn, msg) => async (c) => { try { await fn(c); notify(msg); reload(); refreshCounts(); } catch (e) { notify(e.message); } };
  const c = (k) => data.filter((x) => x.state === k).length;
  return (
    <>
      <header><h1 className="h1">Changes</h1><p className="muted" style={{ fontSize: 14, margin: '6px 0 0', maxWidth: 640 }}>Every change to an order lives here instead of in WhatsApp. A change counts only once the other side acknowledges it.</p></header>
      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="head"><div className="tabs" role="tablist">{[['', `All ${data.length}`], ['raised', `Waiting ${c('raised')}`], ['acknowledged', `Acknowledged ${c('acknowledged')}`], ['applied', `Applied ${c('applied')}`], ['rejected', `Rejected ${c('rejected')}`]].map(([k, l]) => <button key={k} role="tab" aria-selected={state === k} className={'tab' + (state === k ? ' on' : '')} onClick={() => setState(k)}>{l}</button>)}</div></div>
        <ChangeTable changes={list}
          onAck={run((x) => api.actChange(x.id, { action: 'acknowledge', side: x.side === 'brand' ? 'factory' : 'brand', by: 'Ananya R.' }), 'Change acknowledged')}
          onApply={run((x) => api.actChange(x.id, { action: 'apply', side: 'sourcing', by: 'Ananya R.' }), 'Change applied to the order')}
          onReject={run((x) => api.actChange(x.id, { action: 'reject', side: 'sourcing', by: 'Ananya R.' }), 'Change rejected')} />
      </section>
    </>
  );
}

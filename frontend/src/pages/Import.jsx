import React from 'react';
import { api } from '../api.js';
import { Photo, fmtDate } from '../ui.jsx';

const LABEL = { po: 'PO number', qty: 'Quantity', exFactory: 'Ex-factory date', colour: 'Colour', fob: 'FOB price', techPackVersion: 'Tech pack', lab_dip: 'Lab dip', fit_sample: 'Fit sample', trims: 'Trims', fabric_inhouse: 'Fabric in-house', pp_sample: 'PP sample', size_set: 'Size set', cutting: 'Cutting start', sewing: 'Sewing start', inline_insp: 'Inline inspection', packing: 'Packing', final_insp: 'Final inspection', ex_factory: 'Shipped (actual)' };
const bigJump = (d) => d.field === 'exFactory' && Math.abs((Date.parse(d.to) - Date.parse(d.from)) / 864e5) > 21;

export default function Import({ notify, refreshCounts }) {
  const [preview, setPreview] = React.useState(null);
  const [fileName, setFileName] = React.useState('');
  const [picked, setPicked] = React.useState({});
  const [side, setSide] = React.useState('factory');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [result, setResult] = React.useState(null);
  const [orders, setOrders] = React.useState({});
  React.useEffect(() => { api.orders().then((l) => setOrders(Object.fromEntries(l.map((o) => [o.po, o])))).catch(() => {}); }, []);

  const load = async (file) => {
    setErr(''); setBusy(true); setResult(null);
    try {
      const p = await api.previewFile(file);
      setPreview(p); setFileName(file.name);
      setPicked(Object.fromEntries(p.diffs.map((d) => [d.id, d.confidence === 'high' && !bigJump(d)])));
    } catch (e) { setErr(e.message); setPreview(null); }
    setBusy(false);
  };
  const useSample = async () => { const r = await fetch('/sample/noida-tna-update.xlsx'); const b = await r.blob(); load(new File([b], 'noida-tna-update.xlsx')); };
  const apply = async () => {
    setBusy(true);
    try {
      const diffs = preview.diffs.filter((d) => picked[d.id]);
      const r = await api.applyImport({ diffs, side, by: side === 'factory' ? 'Factory (via import)' : 'Brand (via import)', source: fileName });
      setResult(r); notify(`${r.applied} update${r.applied === 1 ? '' : 's'} applied`); refreshCounts(); setPreview(null);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const n = preview ? preview.diffs.filter((d) => picked[d.id]).length : 0;
  const dayGap = (d) => d.field === 'exFactory' ? Math.round((Date.parse(d.to) - Date.parse(d.from)) / 864e5) : 0;
  const fmtV = (d, v) => (d.field === 'exFactory' || d.kind === 'milestone') && /^\d{4}-/.test(v) ? fmtDate(v, true) : v;

  return (
    <>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div><h1 className="h1">Import with Claude</h1><p className="muted" style={{ margin: '6px 0 0', fontSize: 14, maxWidth: 640, lineHeight: 1.5 }}>Drop a factory or brand sheet. Claude matches each row to your orders and shows what would change. Nothing updates until you approve.</p></div>
        <ol style={{ display: 'flex', gap: 8, listStyle: 'none', margin: 0, padding: 0 }}>
          <li className={'pill ' + (preview || result ? 'black' : 'outline')} style={{ height: 30 }}>1 Upload</li><li className={'pill ' + (preview ? 'outline' : result ? 'black' : 'grey')} style={{ height: 30, borderColor: preview ? '#111' : undefined }}>2 Review</li><li className={'pill ' + (result ? 'outline' : 'grey')} style={{ height: 30 }}>3 Done</li>
        </ol>
      </header>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <section className="card" style={{ padding: '18px 20px' }}>
            <b style={{ fontSize: 14 }}>Source</b>
            <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); e.dataTransfer.files[0] && load(e.dataTransfer.files[0]); }} style={{ display: 'block', marginTop: 12, padding: 20, border: '1.5px dashed #DAD9D5', borderRadius: 12, textAlign: 'center', cursor: 'pointer', fontSize: 13 }}>
              <input type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={(e) => e.target.files[0] && load(e.target.files[0])} />
              {fileName ? <><b>{fileName}</b><div className="muted small">Click to choose a different file</div></> : <><b>Drop an Excel or CSV file</b><div className="muted small">or click to browse</div></>}
            </label>
            <button className="btn2" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }} onClick={useSample} disabled={busy}>Try the sample factory sheet</button>
            {err && <div style={{ color: '#B42318', fontSize: 13, marginTop: 10 }}>{err}</div>}
          </section>
          {preview && <section className="card" style={{ padding: '18px 20px' }}>
            <b style={{ fontSize: 14 }}>Columns Claude understood</b>
            {Object.entries(preview.mapping).map(([col, m]) => <div key={col} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '9px 0', borderBottom: '1px solid #F1F0ED', fontSize: 13 }}><span style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12, background: '#F4F4F3', padding: '2px 6px', borderRadius: 6 }}>{col}</span><span style={{ color: m === 'ignored' ? '#A3A29E' : '#111' }}>{m === 'ignored' ? 'Not used' : '→ ' + (LABEL[m.split(':')[1].replace(' (check)', '')] || m.split(':')[1]) + (m.includes('check') ? ' (check)' : ' ✓')}</span></div>)}
          </section>}
          <section className="card" style={{ padding: '18px 20px', fontSize: 13, lineHeight: 1.5 }}>
            <b style={{ fontSize: 14 }}>Got a WhatsApp message instead?</b>
            <p className="muted" style={{ margin: '6px 0 0' }}>Paste it to Claude in Claude Desktop (with the Sourcing Desk connector). Claude reads it, shows the same review list, and applies only what you approve.</p>
          </section>
        </div>

        <section className="card" style={{ flex: '999 1 560px', minWidth: 0, overflow: 'hidden' }}>
          {!preview && !result && <div style={{ padding: 40, textAlign: 'center' }} className="muted">{busy ? 'Reading the sheet…' : 'Upload a sheet to see proposed changes here.'}</div>}
          {result && <div style={{ padding: 28 }}><b style={{ fontSize: 17 }}>✓ {result.applied} update{result.applied === 1 ? '' : 's'} applied{result.failed ? `, ${result.failed} failed` : ''}</b><p className="muted" style={{ fontSize: 14 }}>Order changes are now waiting for the other side to acknowledge. Progress updates are already on the timeline.</p><div style={{ display: 'flex', gap: 8 }}><a className="btn" href="#/changes">See changes</a><button className="btn2" onClick={() => { setResult(null); setFileName(''); }}>Import another</button></div></div>}
          {preview && <>
            <div className="head" style={{ borderBottom: '1px solid #EFEEEB' }}><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><h2 className="h2">Proposed changes</h2><span className="pill grey">{preview.diffs.length}</span></div><button className="tab" style={{ color: '#111', fontWeight: 600 }} onClick={() => setPicked(Object.fromEntries(preview.diffs.map((d) => [d.id, true])))}>Select all</button></div>
            {preview.unknownPOs.length > 0 && <div style={{ padding: '12px 20px', background: '#FEF3F2', color: '#B42318', fontSize: 13, borderBottom: '1px solid #FECDCA' }}><b>{preview.unknownPOs.length} row{preview.unknownPOs.length > 1 ? 's' : ''} skipped:</b> PO {preview.unknownPOs.join(', ')} doesn't match any order. Check with the factory.</div>}
            {preview.diffs.map((d) => {
              const o = orders[d.po]; const gap = dayGap(d); const warn = Math.abs(gap) > 21 || d.confidence !== 'high';
              return (
                <label key={d.id} style={{ display: 'grid', gridTemplateColumns: '24px 44px minmax(0,1fr) auto', gap: 14, alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid #F1F0ED', cursor: 'pointer', background: warn ? '#FFFCF5' : undefined }}>
                  <input type="checkbox" checked={!!picked[d.id]} onChange={(e) => setPicked({ ...picked, [d.id]: e.target.checked })} style={{ width: 18, height: 18, accentColor: '#111' }} />
                  {o ? <Photo category={o.style.category} colour={o.colour} alt={o.style.name} /> : <span />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13 }}><b>{d.po}</b> · {d.label}</div>
                    <div style={{ fontSize: 15, marginTop: 4 }}><span className="muted" style={{ textDecoration: 'line-through' }}>{fmtV(d, d.fromText)}</span> → <b>{fmtV(d, d.toText)}</b></div>
                    <div className="small" style={{ marginTop: 4, color: warn ? '#B54708' : '#6B6A66' }}>{Math.abs(gap) > 21 ? `Check: moves ex-factory by ${gap} days. Confirm before applying.` : d.confidence !== 'high' ? `Check: column "${d.column}" was a loose match.` : `From column "${d.column}", row ${d.row}`}</div>
                  </div>
                  <span className={'pill ' + (d.kind === 'milestone' ? 'blue' : 'grey')}>{d.kind === 'milestone' ? 'Progress update' : 'Change request'}</span>
                </label>
              );
            })}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', background: '#FAFAF9' }}>
              <div style={{ fontSize: 13 }}><b>{n} of {preview.diffs.length} selected.</b> <label className="muted">Data is from <select className="field" style={{ height: 32 }} value={side} onChange={(e) => setSide(e.target.value)}><option value="factory">the factory</option><option value="brand">the brand</option></select></label></div>
              <div style={{ display: 'flex', gap: 8 }}><button className="btn2" onClick={() => { setPreview(null); setFileName(''); }}>Discard</button><button className="btn" disabled={!n || busy} onClick={apply}>Apply {n} change{n === 1 ? '' : 's'}</button></div>
            </div>
          </>}
        </section>
      </div>
    </>
  );
}

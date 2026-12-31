import { useEffect, useMemo, useRef, useState } from 'react';
import type { BulkResult, BulkRow, Dept, Priority } from './types';
import { CATEGORIES, DEPTS, PRIORITIES, PRIORITY_META, catOf, parseAwbs } from './config';
import { errMsg, escApi, newKey } from './escApi';
import { Field, Modal, Spinner, fieldCls, ghostBtn, primaryBtn, tnum } from './ui';

/* Bulk AWB escalation: paste → validate (server, in batches) → preview & edit → confirm → per-row results → retry failed.
   Existing active escalations are always excluded: bulk never creates duplicates. */

const BATCH = 100;
const STATE_META: Record<BulkRow['state'], { label: string; cls: string }> = {
  ready: { label: 'Ready', cls: 'text-[#047857] bg-[#ECFDF5] border-[#A7F3D0]' },
  within: { label: 'Within EDD / EPD', cls: 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]' },
  existing: { label: 'Existing escalation', cls: 'text-[#1D4ED8] bg-[#EFF6FF] border-[#DBEAFE]' },
  invalid: { label: 'Invalid AWB', cls: 'text-[#475569] bg-[#F1F5F9] border-[#E2E8F0]' },
  denied: { label: 'No access', cls: 'text-[#475569] bg-[#F1F5F9] border-[#E2E8F0]' },
};

export function BulkEscalationModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (msg: string) => void }) {
  const [step, setStep] = useState<'input' | 'preview' | 'confirm' | 'result'>('input');
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [progress, setProgress] = useState('');
  const [rows, setRows] = useState<BulkRow[]>([]); const [dupes, setDupes] = useState(0);
  const [include, setInclude] = useState<Record<string, boolean>>({}); const [rowCat, setRowCat] = useState<Record<string, { c: string; s: string }>>({});
  const [includeWithin, setIncludeWithin] = useState(false);
  const [category, setCategory] = useState('delivery'); const [sub, setSub] = useState(catOf('delivery').subs[0]);
  const [priority, setPriority] = useState<Priority>('medium'); const [dept, setDept] = useState<Dept>('Operations'); const [remarks, setRemarks] = useState('');
  const [results, setResults] = useState<BulkResult[]>([]);
  const key = useRef(newKey());

  useEffect(() => { if (open) { setStep('input'); setText(''); setRows([]); setResults([]); setErr(''); setInclude({}); setRowCat({}); setIncludeWithin(false); setRemarks(''); key.current = newKey(); } }, [open]);
  useEffect(() => { setDept(catOf(category).dept); }, [category]);
  const parsed = useMemo(() => parseAwbs(text), [text]);

  async function validate() {
    if (!parsed.uniq.length) return;
    if (parsed.uniq.length > 1000) { setErr('Up to 1,000 AWBs at a time.'); return; }
    setBusy(true); setErr(''); setDupes(parsed.dupes);
    try {
      const out: BulkRow[] = [];
      for (let i = 0; i < parsed.uniq.length; i += BATCH) {
        setProgress(`Checking ${Math.min(i + BATCH, parsed.uniq.length)} of ${parsed.uniq.length}…`);
        const r = await escApi.bulkValidate(parsed.uniq.slice(i, i + BATCH)); out.push(...r.data);
      }
      setRows(out); setInclude(Object.fromEntries(out.map(r => [r.awb, r.state === 'ready']))); setStep('preview');
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); setProgress(''); }
  }
  useEffect(() => { setInclude(inc => Object.fromEntries(rows.map(r => [r.awb, r.state === 'ready' ? (inc[r.awb] ?? true) : r.state === 'within' ? includeWithin : false]))); }, [includeWithin]); // eslint-disable-line react-hooks/exhaustive-deps

  const summary = useMemo(() => ({ total: rows.length, ready: rows.filter(r => r.state === 'ready').length, existing: rows.filter(r => r.state === 'existing').length, within: rows.filter(r => r.state === 'within').length, invalid: rows.filter(r => r.state === 'invalid' || r.state === 'denied').length }), [rows]);
  const chosen = rows.filter(r => include[r.awb] && (r.state === 'ready' || r.state === 'within'));

  async function submit(only?: string[]) {
    setBusy(true); setErr('');
    try {
      const list = (only ? rows.filter(r => only.includes(r.awb)) : chosen).map(r => ({ awb: r.awb, category: rowCat[r.awb]?.c ?? category, subcategory: rowCat[r.awb]?.s ?? sub, acknowledgedWarning: r.state === 'within' ? `Raised in bulk within the expected timeline (${r.reason}).` : null }));
      const r = await escApi.bulkCreate(list, { priority, description: remarks.trim() || `${sub} — raised in bulk`, assignedDept: dept, internalRemarks: undefined }, only ? newKey() : key.current);
      setResults(prev => only ? [...prev.filter(x => !only.includes(x.code)), ...r.data] : r.data); setStep('result');
      const ok = r.data.filter(x => x.ok).length; if (ok) onDone(`${ok} escalation${ok === 1 ? '' : 's'} raised`);
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  const failed = results.filter(r => !r.ok);

  const footer = step === 'input' ? <><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={!parsed.uniq.length || busy} onClick={validate}>{busy && <Spinner />}Validate {parsed.uniq.length || ''} AWB{parsed.uniq.length === 1 ? '' : 's'}</button></>
    : step === 'preview' ? <><button className={ghostBtn} onClick={() => setStep('input')}>Back</button><button className={primaryBtn} disabled={!chosen.length || remarks.trim().length < 5} onClick={() => setStep('confirm')}>Review {chosen.length}</button></>
      : step === 'confirm' ? <><button className={ghostBtn} onClick={() => setStep('preview')} disabled={busy}>Back</button><button className={primaryBtn} disabled={busy} onClick={() => submit()}>{busy && <Spinner />}Raise {chosen.length} escalation{chosen.length === 1 ? '' : 's'}</button></>
        : <>{failed.length > 0 && <button className={ghostBtn} disabled={busy} onClick={() => submit(failed.map(f => f.code))}>{busy && <Spinner />}Retry {failed.length} failed</button>}<button className={primaryBtn} onClick={onClose}>Done</button></>;

  return (
    <Modal open={open} onClose={busy ? () => undefined : onClose} title="Bulk AWB escalation" wide footer={footer}>
      {step === 'input' && (
        <div className="space-y-3">
          <Field label="AWB numbers"><textarea autoFocus value={text} onChange={e => setText(e.target.value)} className={`${fieldCls} !h-44 py-2 font-mono !text-[12.5px]`} placeholder={'Paste AWBs separated by new lines, commas or spaces'} /></Field>
          <p className="text-[12px] text-[#64748B]" style={tnum}>{parsed.uniq.length} unique AWB{parsed.uniq.length === 1 ? '' : 's'}{parsed.dupes ? ` · ${parsed.dupes} duplicate${parsed.dupes === 1 ? '' : 's'} removed` : ''} · up to 1,000 per batch</p>
          {progress && <p className="text-[12px] text-[#475569] inline-flex items-center gap-1.5"><Spinner />{progress}</p>}
        </div>
      )}

      {(step === 'preview' || step === 'confirm') && (
        <div className="space-y-4">
          <div className="grid grid-cols-5 rounded-xl border border-[#E2E8F0] divide-x divide-[#EEF2F6] text-center">
            {[['Total AWBs', summary.total], ['Ready', summary.ready], ['Existing', summary.existing], ['Within EDD/EPD', summary.within], ['Invalid', summary.invalid]].map(([k, v]) => (
              <div key={k as string} className="py-2.5"><div className="text-[18px] font-semibold text-[#0F172A]" style={tnum}>{v}</div><div className="text-[11px] text-[#64748B]">{k}</div></div>
            ))}
          </div>
          {dupes > 0 && <p className="text-[12px] text-[#64748B]">{dupes} duplicate AWB{dupes === 1 ? ' was' : 's were'} removed from the input.</p>}
          {step === 'preview' && (
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Common category" required><select className={fieldCls} value={category} onChange={e => { setCategory(e.target.value); setSub(catOf(e.target.value).subs[0]); }}>{CATEGORIES.filter(c => !c.noAwb || c.key === 'other').map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
              <Field label="Common subcategory" required><select className={fieldCls} value={sub} onChange={e => setSub(e.target.value)}>{catOf(category).subs.map(s => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Priority"><select className={fieldCls} value={priority} onChange={e => setPriority(e.target.value as Priority)}>{PRIORITIES.map(p => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}</select></Field>
              <Field label="Department"><select className={fieldCls} value={dept} onChange={e => setDept(e.target.value as Dept)}>{DEPTS.map(d => <option key={d}>{d}</option>)}</select></Field>
              <div className="sm:col-span-2"><Field label="Common remarks" required error={remarks && remarks.trim().length < 5 ? 'Add a short description' : undefined}><input className={fieldCls} value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Used as the description of every escalation" maxLength={500} /></Field></div>
              <label className="sm:col-span-2 inline-flex items-center gap-2 text-[12.5px] text-[#334155]"><input type="checkbox" className="accent-[#00A86B]" checked={includeWithin} onChange={e => setIncludeWithin(e.target.checked)} />Include shipments still within EDD / EPD (warning is recorded on each)</label>
            </div>
          )}
          {step === 'confirm' && <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] text-[#78350F]">You are about to raise <b>{chosen.length}</b> escalations to <b>{dept}</b> as <b>{PRIORITY_META[priority].label}</b>. {summary.existing} AWBs with active escalations are excluded.</div>}
          <div className="rounded-xl border border-[#E2E8F0] max-h-[300px] overflow-auto">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 bg-[#F8FAFC] z-10"><tr className="text-left text-[11px] uppercase tracking-[0.04em] text-[#64748B]"><th className="px-3 py-2 w-8" /><th className="px-3 py-2">AWB</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">Issue</th></tr></thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {rows.map(r => {
                  const can = r.state === 'ready' || r.state === 'within';
                  const rc = rowCat[r.awb];
                  return (
                    <tr key={r.awb} className={can ? '' : 'text-[#94A3B8]'}>
                      <td className="px-3 py-2"><input type="checkbox" aria-label={`Include ${r.awb}`} className="accent-[#00A86B]" disabled={!can || step === 'confirm'} checked={!!include[r.awb] && can} onChange={e => setInclude(x => ({ ...x, [r.awb]: e.target.checked }))} /></td>
                      <td className="px-3 py-2 font-medium text-[#0F172A]" style={tnum}>{r.awb}<div className="text-[11px] text-[#64748B] font-normal">{r.shipment ? `${r.shipment.courier} · ${r.shipment.statusLabel}` : '—'}</div></td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center h-5 px-1.5 rounded border text-[11px] font-semibold ${STATE_META[r.state].cls}`}>{STATE_META[r.state].label}</span><div className="text-[11px] text-[#64748B] mt-0.5">{r.reason}</div></td>
                      <td className="px-3 py-2">{can && step === 'preview' ? (
                        <select aria-label={`Issue for ${r.awb}`} className="h-8 px-2 rounded-lg border border-[#E2E8F0] text-[12px] max-w-[200px]" value={rc ? `${rc.c}|${rc.s}` : ''} onChange={e => { const [c, s] = e.target.value.split('|'); setRowCat(x => { const n = { ...x }; if (!c) delete n[r.awb]; else n[r.awb] = { c, s }; return n; }); }}>
                          <option value="">Common ({sub})</option>
                          {CATEGORIES.filter(c => !c.noAwb).map(c => <optgroup key={c.key} label={c.label}>{c.subs.map(s => <option key={s} value={`${c.key}|${s}`}>{s}</option>)}</optgroup>)}
                        </select>) : can ? <span className="text-[#334155]">{rc?.s ?? sub}</span> : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {step === 'result' && (
        <div className="space-y-3">
          <p className="text-[13px] text-[#0F172A]"><b>{results.filter(r => r.ok).length}</b> raised · <b>{failed.length}</b> failed</p>
          <div className="rounded-xl border border-[#E2E8F0] max-h-[320px] overflow-auto divide-y divide-[#EEF2F6]">
            {results.map(r => (
              <div key={r.id + r.code} className="px-3 py-2 flex items-center justify-between gap-3 text-[12.5px]">
                <span className="font-medium text-[#0F172A]" style={tnum}>{r.code}</span>
                <span className={r.ok ? 'text-[#047857]' : 'text-[#B91C1C]'}>{r.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {err && <p role="alert" className="mt-3 text-[12.5px] text-[#B91C1C]">{err}</p>}
    </Modal>
  );
}

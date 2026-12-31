import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileDown } from 'lucide-react';
import type { DailyScope, ExportKind, ListParams } from './types';
import { courierFile, errMsg, escApi, fileDate } from './escApi';
import { rangeFor } from '../kam/ui';
import { COURIERS } from './config';
import { safeName } from './csv';
import { Spinner, ghostBtn, tnum } from './ui';

/* Export controls. Files are built by the server from ALL matching authorized rows (never the visible page).
   Courier files carry only the external-facing columns (see csv.ts COURIER_HEADER). */

function usePopover() {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  return { open, setOpen, ref };
}
const panel = 'absolute right-0 mt-1.5 z-40 bg-white rounded-xl border border-[#EEF2F6] shadow-[0_12px_32px_rgba(15,23,42,0.14)]';
const SCOPES: [DailyScope, string][] = [['pending', 'All pending'], ['new_today', 'Newly raised today'], ['follow_up_today', 'Follow-up due today'], ['overdue', 'Overdue only']];

/** One click = today's configured courier report (all pending, all couriers). The arrow opens per-courier files. */
export function DailyCsvButton({ onMsg }: { onMsg: (type: 'success' | 'error', text: string) => void }) {
  const pop = usePopover();
  const [scope, setScope] = useState<DailyScope>('pending');
  const [counts, setCounts] = useState<{ courier: string; count: number }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (!pop.open) return; setCounts(null); escApi.courierCounts(scope).then(r => setCounts(r.data)).catch(() => setCounts([])); }, [pop.open, scope]);

  async function dl(courier: string | null, s: DailyScope = scope) {
    const id = courier ?? '__all'; if (busy) return; setBusy(id);
    try { const r = await escApi.exportCsv({ kind: 'courier', scope: s, courier: courier ?? undefined, fileName: courierFile(courier, s) }); onMsg('success', `Downloaded${r.rows ? ` ${r.rows} escalation${r.rows === 1 ? '' : 's'}` : ''}`); }
    catch (e) { onMsg('error', errMsg(e)); } finally { setBusy(null); }
  }
  async function zip() {
    if (busy) return; setBusy('__zip');
    try {
      const r = await escApi.courierZip(scope); const blob = r.data as Blob;
      if (blob.type.includes('html')) throw Object.assign(new Error('The ZIP export is not available yet — download couriers one by one.'), { response: { status: 404 } });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Quickpost_Courier_Escalations_${fileDate()}.zip`; a.click(); URL.revokeObjectURL(a.href);
    } catch (e) { const st = (e as { response?: { status?: number } }).response?.status; onMsg('error', st === 404 || !st ? 'The ZIP export is not available yet — download couriers one by one.' : errMsg(e)); }
    finally { setBusy(null); }
  }
  const total = counts?.reduce((s, c) => s + c.count, 0) ?? 0;
  return (
    <div ref={pop.ref} className="relative inline-flex">
      <button type="button" onClick={() => dl(null, 'pending')} disabled={!!busy} title="Download all pending courier escalations"
        className={`${ghostBtn} !rounded-r-none !pr-3 border-r-0`}>{busy === '__all' ? <Spinner /> : <FileDown className="w-4 h-4" />}Daily CSV</button>
      <button type="button" aria-label="Courier-wise downloads" aria-expanded={pop.open} onClick={() => pop.setOpen(o => !o)} className={`${ghostBtn} !rounded-l-none !px-2.5`}><ChevronDown className="w-4 h-4" /></button>
      {pop.open && (
        <div className={`${panel} w-[300px]`} role="menu">
          <div className="p-2 border-b border-[#EEF2F6]">
            <div className="grid grid-cols-2 gap-1">
              {SCOPES.map(([k, l]) => <button key={k} type="button" onClick={() => setScope(k)} className={`h-7 rounded-lg text-[11.5px] font-semibold ${scope === k ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:bg-[#F1F5F9]'}`}>{l}</button>)}
            </div>
          </div>
          <div className="py-1 max-h-[300px] overflow-y-auto">
            <DlRow label="All couriers" count={counts ? total : null} busy={busy === '__all'} onClick={() => dl(null)} strong />
            {counts == null ? <div className="px-3 py-3 space-y-2">{[0, 1, 2].map(i => <div key={i} className="h-5 rounded bg-[#F1F5F9] animate-pulse" />)}</div>
              : counts.length === 0 ? <p className="px-3 py-3 text-[12px] text-[#64748B]">No courier escalations in this view.</p>
                : counts.map(c => <DlRow key={c.courier} label={c.courier} count={c.count} busy={busy === c.courier} onClick={() => dl(c.courier)} />)}
          </div>
          <div className="p-2 border-t border-[#EEF2F6]">
            <button type="button" onClick={zip} disabled={!!busy || !counts?.length} className="w-full h-8 rounded-lg text-[12px] font-semibold text-[#00A86B] hover:bg-[#F0FDF4] inline-flex items-center justify-center gap-1.5 disabled:opacity-50">{busy === '__zip' ? <Spinner /> : <Download className="w-3.5 h-3.5" />}Download all couriers (ZIP)</button>
          </div>
        </div>
      )}
    </div>
  );
}
function DlRow({ label, count, busy, onClick, strong }: { label: string; count: number | null; busy: boolean; onClick: () => void; strong?: boolean }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} disabled={count === 0}
      className="w-full flex items-center justify-between gap-2 px-3 h-9 text-left hover:bg-[#F8FAFC] disabled:opacity-40">
      <span className={`text-[12.5px] ${strong ? 'font-semibold text-[#0F172A]' : 'text-[#334155]'}`}>{label}</span>
      <span className="inline-flex items-center gap-2"><span className="text-[12px] text-[#64748B]" style={tnum}>{count ?? ''}</span>{busy ? <Spinner /> : <Download className="w-3.5 h-3.5 text-[#94A3B8]" />}</span>
    </button>
  );
}

/** Export CSV dropdown: preset views, current filters, selection, or a custom date range. Internal or courier format. */
export function ExportMenu({ params, selected, onMsg }: { params: ListParams; selected: string[] | 'all' | null; onMsg: (type: 'success' | 'error', text: string) => void }) {
  const pop = usePopover();
  const [kind, setKind] = useState<ExportKind>('internal');
  const [busy, setBusy] = useState<string | null>(null);
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [courier, setCourier] = useState('');
  const base: Partial<ListParams> = { tab: 'all', sort: params.sort, dir: params.dir };
  const fmt = kind === 'courier' ? 'Courier' : 'Internal';
  async function run(id: string, p: Partial<ListParams> | null, name: string, ids?: string[]) {
    if (busy) return; setBusy(id);
    try { const r = await escApi.exportCsv({ kind, params: p ?? undefined, ids, fileName: `Quickpost_${name}_${fileDate()}.csv` }); onMsg('success', `Downloaded${r.rows ? ` ${r.rows} row${r.rows === 1 ? '' : 's'}` : ''}`); pop.setOpen(false); }
    catch (e) { onMsg('error', errMsg(e)); } finally { setBusy(null); }
  }
  const t = rangeFor('today'); const y = rangeFor('yesterday');
  const items: { id: string; label: string; go: () => void; hidden?: boolean }[] = [
    { id: 'today', label: "Today's escalations", go: () => run('today', { ...base, from: t.from, to: t.to }, `${fmt}_Escalations_Today`) },
    { id: 'yday', label: "Yesterday's escalations", go: () => run('yday', { ...base, from: y.from, to: y.to }, `${fmt}_Escalations_Yesterday`) },
    { id: 'pending', label: 'All pending escalations', go: () => run('pending', { ...base, tab: 'open' }, `${fmt}_Pending`) },
    { id: 'sla', label: 'SLA breached escalations', go: () => run('sla', { ...base, tab: 'open', slaBreached: '1' }, `${fmt}_SLA_Breached`) },
    { id: 'filtered', label: 'Filtered results (current view)', go: () => run('filtered', params, `${fmt}_Filtered`) },
    { id: 'selected', label: `Selected escalations${Array.isArray(selected) ? ` (${selected.length})` : selected === 'all' ? ' (all matching)' : ''}`, hidden: !selected, go: () => selected === 'all' ? run('selected', params, `${fmt}_Selected`) : run('selected', null, `${fmt}_Selected`, selected as string[]) },
    { id: 'all', label: 'All authorized escalations', go: () => run('all', base, `${fmt}_Escalations`) },
  ];
  return (
    <div ref={pop.ref} className="relative">
      <button type="button" onClick={() => pop.setOpen(o => !o)} aria-expanded={pop.open} className={ghostBtn}><Download className="w-4 h-4" />Export CSV<ChevronDown className="w-3.5 h-3.5" /></button>
      {pop.open && (
        <div className={`${panel} w-[300px]`} role="menu">
          <div className="p-2 border-b border-[#EEF2F6] grid grid-cols-2 gap-1">
            {(['internal', 'courier'] as ExportKind[]).map(k => <button key={k} type="button" onClick={() => setKind(k)} className={`h-7 rounded-lg text-[11.5px] font-semibold ${kind === k ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:bg-[#F1F5F9]'}`}>{k === 'internal' ? 'Internal report' : 'Courier report'}</button>)}
          </div>
          {kind === 'courier' && <p className="px-3 pt-2 text-[11px] text-[#64748B]">Courier format excludes internal remarks, employee and seller details.</p>}
          <div className="py-1">
            {items.filter(i => !i.hidden).map(i => (
              <button key={i.id} type="button" role="menuitem" onClick={i.go} className="w-full flex items-center justify-between px-3 h-9 text-left text-[12.5px] text-[#334155] hover:bg-[#F8FAFC]">{i.label}{busy === i.id && <Spinner />}</button>
            ))}
          </div>
          <div className="p-3 border-t border-[#EEF2F6] space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">Courier-wise / custom range</p>
            <div className="flex gap-1.5">
              <input type="date" aria-label="From" value={custom.from} max={custom.to || undefined} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} className="flex-1 h-8 px-2 rounded-lg border border-[#E2E8F0] text-[12px]" />
              <input type="date" aria-label="To" value={custom.to} min={custom.from || undefined} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} className="flex-1 h-8 px-2 rounded-lg border border-[#E2E8F0] text-[12px]" />
            </div>
            <div className="flex gap-1.5">
              <input aria-label="Courier (optional)" value={courier} onChange={e => setCourier(e.target.value)} placeholder="Courier (optional)" className="flex-1 h-8 px-2 rounded-lg border border-[#E2E8F0] text-[12px]" list="esc-couriers" />
              <button type="button" disabled={!custom.from || !custom.to || !!busy}
                onClick={() => run('custom', { ...base, from: custom.from, to: custom.to, courier: courier || undefined }, `${courier ? safeName(courier) + '_' : ''}${fmt}_${custom.from}_to_${custom.to}`)}
                className="h-8 px-3 rounded-lg bg-[#00A86B] text-white text-[12px] font-semibold disabled:opacity-50 inline-flex items-center gap-1">{busy === 'custom' && <Spinner />}Download</button>
            </div>
            <datalist id="esc-couriers">{COURIERS.map(c => <option key={c} value={c} />)}</datalist>
          </div>
        </div>
      )}
    </div>
  );
}

import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar, ChevronDown, ChevronRight, Clock, Download, Eye, EyeOff, Hash, Info, Phone, PhoneCall, PhoneOff, Search,
  Store, User, X, HelpCircle, CheckCircle2, MinusCircle, Layers, Loader2,
} from 'lucide-react';
import type { CallGroupRow, CallRow, CallStatus, CallsQuery, ReportQuery } from './types';
import { reportsApi } from './api';
import { useReport } from './hooks';
import { fmtCallLen, fmtDateTime, fmtHm, fmtNum, prettyPhone } from './format';
import { downloadTable } from './exportFile';
import { Avatar, Card, EmptyState, ErrorState, Pager, Segmented, Skeleton, SortTh, Toggle, type SortDir } from './ui';
import { focusRing, theadCls, thRow } from './theme';

type Patch = (p: Record<string, string | number | boolean | null | undefined>) => void;
const LIMIT = 50;

export function StatusChip({ s }: { s: CallStatus }) {
  if (s === 'connected') return <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-[#E6F9F2] text-[#00875A] text-[11.5px] font-semibold"><CheckCircle2 className="w-3.5 h-3.5" />Connected</span>;
  if (s === 'not_connected') return <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-[#F1F5F9] text-[#475569] text-[11.5px] font-semibold"><MinusCircle className="w-3.5 h-3.5" />Not connected</span>;
  return <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-[#FFF7ED] text-[#C2410C] text-[11.5px] font-semibold"><HelpCircle className="w-3.5 h-3.5" />Unknown</span>;
}
const SOURCE_LABEL = { dialer: 'Dialer', lead: 'Lead', seller: 'Seller' } as const;

function LeadCell({ r }: { r: Pick<CallRow, 'leadId' | 'leadName' | 'sellerId' | 'sellerName'> }) {
  if (r.leadId && r.leadName) return <Link to={`/admin/sales-management?lead=${encodeURIComponent(r.leadId)}`} className={`text-[#0F172A] hover:text-[#00A86B] hover:underline rounded ${focusRing}`}>{r.leadName}</Link>;
  if (r.sellerId && r.sellerName) return <Link to={`/admin/users?q=${encodeURIComponent(r.sellerName)}`} className={`inline-flex items-center gap-1 text-[#0F172A] hover:text-[#00A86B] hover:underline rounded ${focusRing}`}><Store className="w-3.5 h-3.5 text-[#94A3B8]" />{r.sellerName}</Link>;
  return <span className="text-[#94A3B8]">—</span>;
}

const showPhone = (p: string, reveal: boolean) => (reveal ? prettyPhone(p) : p);

export function CallsTab({ query, sp, patch, isOwner, onSample, sample }: {
  query: ReportQuery; sp: URLSearchParams; patch: Patch; isOwner: boolean; onSample: (s: boolean) => void; sample: boolean;
}) {
  const status = (['connected', 'not_connected', 'unknown'].includes(sp.get('c_status') || '') ? sp.get('c_status') : '') as CallStatus | '';
  const minDuration = Number(sp.get('c_min')) || 0;
  const maxDuration = Number(sp.get('c_max')) || 0;
  const q = sp.get('c_q') || '';
  const group = sp.get('c_grp') === '1';
  const page = Math.max(1, Number(sp.get('c_page')) || 1);
  const [sf, sd] = (sp.get('c_sort') || (group ? 'last:desc' : 'at:desc')).split(':');
  const sort = { field: sf, dir: (sd === 'asc' ? 'asc' : 'desc') as SortDir };
  const [reveal, setReveal] = useState(false);
  const [qInput, setQInput] = useState(q);
  const [qSeen, setQSeen] = useState(q);
  if (q !== qSeen) { setQSeen(q); setQInput(q); } // URL changed from outside (drill-down, reset)
  const [openState, setOpenState] = useState<{ key: string; set: Set<string> }>({ key: '', set: new Set() });
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState('');

  useEffect(() => {
    if (qInput === q) return;
    const t = window.setTimeout(() => patch({ c_q: qInput.trim() || null, c_page: null }), 350);
    return () => window.clearTimeout(t);
  }, [qInput, q, patch]);

  const cq: CallsQuery = {
    ...query, page, limit: LIMIT, sort: `${sort.field}:${sort.dir}`,
    ...(status ? { status } : {}), ...(minDuration ? { minDuration } : {}), ...(maxDuration ? { maxDuration } : {}),
    ...(q ? { q } : {}), ...(group ? { groupBy: 'number' as const } : {}), ...(reveal && isOwner ? { reveal: 1 as const } : {}),
  };
  const key = JSON.stringify(cq);
  const res = useReport(() => reportsApi.calls(cq), [key]);
  useEffect(() => { if (res.data) onSample(res.sample); }, [res.data, res.sample, onSample]);
  const open = openState.key === key ? openState.set : new Set<string>();

  const onSort = (f: string) => patch({ c_sort: `${f}:${sort.field === f && sort.dir === 'desc' ? 'asc' : 'desc'}`, c_page: null });
  const filtersOn = !!(status || minDuration || maxDuration || q);

  const doExport = async (format: 'csv' | 'xlsx') => {
    setExporting(true); setExportErr('');
    try {
      const params = { ...cq, page: undefined, limit: undefined };
      const done = await reportsApi.export('calls', format, params);
      if (!done) {
        const all = await reportsApi.calls({ ...cq, page: 1, limit: 100000 });
        if (group) {
          const rows = all.data.rows as CallGroupRow[];
          downloadTable(`calls-by-number-${query.from}-to-${query.to}`, format, [
            ['Number', 'Lead', 'Attempts', 'Connected', 'Talk time', 'Last attempt', 'Employees'],
            ...rows.map(r => [showPhone(r.phone, !!cq.reveal), r.leadName || '', r.attempts, r.connected, fmtHm(r.talkSec), fmtDateTime(r.lastAt), r.employeeNames.join(', ')]),
          ]);
        } else {
          const rows = all.data.rows as CallRow[];
          downloadTable(`calls-${query.from}-to-${query.to}`, format, [
            ['Date & time', 'Employee', 'Number', 'Lead / Seller', 'Source', 'Duration (s)', 'Status', 'Outcome recorded'],
            ...rows.map(r => [fmtDateTime(r.at), r.employeeName, showPhone(r.phone, !!cq.reveal), r.leadName || r.sellerName || '', SOURCE_LABEL[r.source], r.durationSec,
              r.status === 'connected' ? 'Connected' : r.status === 'not_connected' ? 'Not connected' : 'Unknown', r.outcomeRecorded ? 'Yes' : 'No']),
          ]);
        }
      }
    } catch (e) {
      setExportErr((e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Export failed. Please try again.');
    } finally { setExporting(false); }
  };

  const toggleRow = (k: string) => { const n = new Set(open); if (n.has(k)) n.delete(k); else n.add(k); setOpenState({ key, set: n }); };
  const total = res.data?.total ?? 0;

  return (
    <div className="space-y-3">
      <div role="note" className="flex items-start gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[12.5px] text-[#475569]">
        <Info className="w-4 h-4 mt-0.5 text-[#64748B] shrink-0" />
        Calls are recorded when placed from the QuickPost Sales app. Duration and connection come from the phone's call log. Calls made outside the app aren't included.
      </div>

      <Card bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-[#F1F5F9]">
          <div className="relative w-full sm:w-[260px]">
            <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input value={qInput} onChange={e => setQInput(e.target.value)} placeholder="Search number or lead name" aria-label="Search number or lead name"
              className="w-full h-9 pl-9 pr-8 rounded-full border border-[#E2E8F0] text-[12.5px] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10" />
            {qInput && <button onClick={() => setQInput('')} aria-label="Clear search" className={`absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] rounded-full ${focusRing}`}><X className="w-3.5 h-3.5" /></button>}
          </div>
          <Segmented label="Status" value={status || 'all'} onChange={v => patch({ c_status: v === 'all' ? null : v, c_page: null })}
            options={[{ id: 'all', label: 'All' }, { id: 'connected', label: 'Connected' }, { id: 'not_connected', label: 'Not connected' }, { id: 'unknown', label: 'Unknown' }]} />
          <label className="relative">
            <span className="sr-only">Minimum duration</span>
            <select value={minDuration} onChange={e => patch({ c_min: Number(e.target.value) || null, c_page: null })}
              className={`appearance-none h-9 pl-8 pr-8 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] font-semibold text-[#0F172A] ${focusRing}`}>
              <option value={0}>Any duration</option><option value={10}>≥ 10 s</option><option value={30}>≥ 30 s</option><option value={60}>≥ 1 min</option><option value={180}>≥ 3 min</option><option value={300}>≥ 5 min</option>
            </select>
            <Clock className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#00A86B] pointer-events-none" />
            <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none" />
          </label>
          {maxDuration > 0 && (
            <span className="inline-flex items-center gap-1 h-8 pl-3 pr-1.5 rounded-full bg-[#FFF7ED] border border-[#FED7AA] text-[12px] font-semibold text-[#C2410C]">
              Under {maxDuration} s
              <button onClick={() => patch({ c_max: null, c_page: null })} aria-label="Remove the under-duration filter" className={`w-5 h-5 rounded-full hover:bg-white flex items-center justify-center ${focusRing}`}><X className="w-3 h-3" /></button>
            </span>
          )}
          <Toggle checked={group} onChange={v => patch({ c_grp: v, c_page: null, c_sort: null })} label="Group by number" />
          <div className="ml-auto flex items-center gap-2">
            {isOwner && (
              <button onClick={() => setReveal(r => !r)} aria-pressed={reveal}
                title={reveal ? 'Hide full numbers' : 'Reveal full numbers (recorded in the audit log)'}
                className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full border text-[12.5px] font-semibold ${focusRing} ${reveal ? 'border-[#EA580C] text-[#C2410C] bg-[#FFF7ED]' : 'border-[#E2E8F0] text-[#0F172A] hover:border-[#00A86B]'}`}>
                {reveal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}{reveal ? 'Hide numbers' : 'Show numbers'}
              </button>
            )}
            <div className="flex items-center rounded-full border border-[#E2E8F0] h-9 overflow-hidden">
              {exporting ? <span className="px-3.5 inline-flex items-center gap-1.5 text-[12.5px] text-[#64748B]"><Loader2 className="w-3.5 h-3.5 animate-spin" />Exporting</span> : (
                <>
                  <span className="pl-3 pr-1.5 text-[#64748B]"><Download className="w-3.5 h-3.5" /></span>
                  <button onClick={() => doExport('csv')} className={`h-full px-2.5 text-[12.5px] font-semibold text-[#0F172A] hover:text-[#00A86B] ${focusRing}`}>CSV</button>
                  <span className="w-px h-4 bg-[#E2E8F0]" />
                  <button onClick={() => doExport('xlsx')} className={`h-full px-2.5 pr-3.5 text-[12.5px] font-semibold text-[#0F172A] hover:text-[#00A86B] ${focusRing}`}>XLSX</button>
                </>
              )}
            </div>
          </div>
        </div>
        {reveal && isOwner && (
          <p className="px-4 py-2 text-[12px] text-[#9A3412] bg-[#FFF7ED] border-b border-[#FED7AA]">
            Full numbers are visible{sample ? '' : ' and this view has been recorded in the audit log'}. Turn it off when you are done.
          </p>
        )}
        {exportErr && <p role="alert" className="px-4 py-2 text-[12px] text-[#9A3412] bg-[#FFF7ED]">{exportErr}</p>}

        {res.error ? <ErrorState message={res.error} onRetry={res.retry} /> : !res.data ? (
          <div className="p-4 space-y-2">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : !total ? (
          <EmptyState icon={PhoneOff} title={filtersOn ? 'No calls match these filters' : 'No calls in this range'}
            hint={filtersOn ? 'Try removing a filter or widening the date range.' : 'Calls placed from the QuickPost Sales app appear here.'} />
        ) : (
          <div className={`transition-opacity ${res.loading ? 'opacity-60' : ''}`}>
            <div className="overflow-x-auto max-h-[calc(100vh-330px)] min-h-[300px]">
              {group ? (
                <table className="w-full text-left border-collapse min-w-[900px]">
                  <thead className={theadCls}>
                    <tr className={thRow}>
                      <th className="w-10" aria-label="Expand" />
                      <SortTh label="Number" icon={Hash} />
                      <SortTh label="Lead" icon={User} />
                      <SortTh label="Attempts" field="attempts" sort={sort} onSort={onSort} icon={Phone} align="right" />
                      <SortTh label="Connected" field="connected" sort={sort} onSort={onSort} icon={PhoneCall} align="right" />
                      <SortTh label="Talk time" field="talk" sort={sort} onSort={onSort} icon={Clock} align="right" />
                      <SortTh label="Last attempt" field="last" sort={sort} onSort={onSort} icon={Calendar} />
                      <SortTh label="Employees" icon={User} />
                    </tr>
                  </thead>
                  <tbody>
                    {(res.data.rows as CallGroupRow[]).map(g => {
                      const isOpen = open.has(g.phone);
                      return (
                        <Fragment key={g.phone}>
                          <tr className="border-b border-[#F1F5F9] hover:bg-[#F8FAFC] text-[13px]">
                            <td className="pl-3">
                              <button onClick={() => toggleRow(g.phone)} aria-expanded={isOpen} aria-label={`${isOpen ? 'Hide' : 'Show'} attempts for ${g.phone}`}
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#E6F9F2] hover:text-[#00875A] ${focusRing}`}>
                                <ChevronRight className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                              </button>
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">{showPhone(g.phone, !!cq.reveal)}</td>
                            <td className="px-3 text-[#0F172A]">{g.leadName || <span className="text-[#94A3B8]">—</span>}</td>
                            <td className="px-3 text-right tabular-nums">{g.attempts}</td>
                            <td className="px-3 text-right tabular-nums">{g.connected ? <span className="text-[#00875A] font-semibold">{g.connected}</span> : <span className="text-[#64748B]">0</span>}</td>
                            <td className="px-3 text-right tabular-nums">{fmtHm(g.talkSec)}</td>
                            <td className="px-3 whitespace-nowrap text-[#475569]">{fmtDateTime(g.lastAt)}</td>
                            <td className="px-3 text-[#475569] truncate max-w-[200px]">{g.employeeNames.join(', ')}</td>
                          </tr>
                          {isOpen && g.calls.map(c => (
                            <tr key={c.id} className="bg-[#FAFBFD] border-b border-[#F1F5F9] text-[12.5px]">
                              <td />
                              <td className="py-2 px-3 text-[#475569] whitespace-nowrap" colSpan={2}>↳ {fmtDateTime(c.at)} · {c.employeeName}</td>
                              <td className="px-3 text-right" colSpan={2}><StatusChip s={c.status} /></td>
                              <td className="px-3 text-right tabular-nums">{fmtCallLen(c.durationSec)}</td>
                              <td className="px-3 text-[#475569]" colSpan={2}>{SOURCE_LABEL[c.source]} · Outcome {c.outcomeRecorded ? 'recorded' : 'not recorded'}</td>
                            </tr>
                          ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse min-w-[1000px]">
                  <thead className={theadCls}>
                    <tr className={thRow}>
                      <SortTh label="Date & time" field="at" sort={sort} onSort={onSort} icon={Calendar} className="pl-4" />
                      <SortTh label="Employee" field="employee" sort={sort} onSort={onSort} icon={User} />
                      <SortTh label="Number" icon={Hash} />
                      <SortTh label="Lead / Seller" icon={Store} />
                      <SortTh label="Source" icon={Layers} />
                      <SortTh label="Duration" field="duration" sort={sort} onSort={onSort} icon={Clock} align="right" />
                      <SortTh label="Status" icon={PhoneCall} />
                      <SortTh label="Outcome" icon={CheckCircle2} align="center" />
                    </tr>
                  </thead>
                  <tbody>
                    {(res.data.rows as CallRow[]).map((r, i) => (
                      <tr key={r.id} className={`border-b border-[#F1F5F9] hover:bg-[#F8FAFC] text-[13px] ${i % 2 ? 'bg-[#FAFBFD]' : 'bg-white'}`}>
                        <td className="py-2.5 pl-4 pr-3 whitespace-nowrap text-[#475569]">{fmtDateTime(r.at)}</td>
                        <td className="px-3"><span className="flex items-center gap-2 whitespace-nowrap"><Avatar name={r.employeeName} size={24} /><span className="font-semibold text-[#0F172A]">{r.employeeName}</span></span></td>
                        <td className="px-3 font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">{showPhone(r.phone, !!cq.reveal)}</td>
                        <td className="px-3 max-w-[200px] truncate"><LeadCell r={r} /></td>
                        <td className="px-3 text-[#475569]">{SOURCE_LABEL[r.source]}</td>
                        <td className="px-3 text-right tabular-nums text-[#0F172A]">{fmtCallLen(r.durationSec)}</td>
                        <td className="px-3"><StatusChip s={r.status} /></td>
                        <td className="px-3 text-center">
                          {r.outcomeRecorded
                            ? <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#00875A]"><CheckCircle2 className="w-3.5 h-3.5" />Yes</span>
                            : <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#64748B]"><MinusCircle className="w-3.5 h-3.5" />No</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <Pager page={page} total={total} limit={LIMIT} onPage={p => patch({ c_page: p > 1 ? p : null })} />
          </div>
        )}
      </Card>
      <p className="text-[11.5px] text-[#94A3B8]">{fmtNum(total)} {group ? 'numbers' : 'calls'} · {LIMIT} per page · sorted on the server.</p>
    </div>
  );
}

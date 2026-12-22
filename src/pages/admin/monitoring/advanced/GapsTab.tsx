import { useEffect, useState } from 'react';
import { Ban, CalendarClock, Check, ClipboardX, PhoneMissed, UserRoundCog, Loader2 } from 'lucide-react';
import type { ReportQuery, StaffOption } from './types';
import { errMessage, reportsApi } from './api';
import { useReport } from './hooks';
import { fmtCallLen, fmtDateTime } from './format';
import { Avatar, Card, EmptyState, ErrorState, Skeleton } from './ui';
import { focusRing, theadCls, thRow } from './theme';

function Section({ title, hint, count, icon: Icon, children }: { title: string; hint: string; count: number | null; icon: typeof Ban; children: React.ReactNode }) {
  return (
    <Card bodyClass="p-0" title={<><Icon className="w-4 h-4 text-[#EA580C]" />{title}{count != null && <span className="ml-1 inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-[#FFF7ED] text-[#C2410C] text-[11px] font-bold tabular-nums">{count}</span>}</>} hint={hint}>
      {children}
    </Card>
  );
}
const PAGE = 15;

export function GapsTab({ query, staff, onSample, sample, notify }: {
  query: ReportQuery; staff: StaffOption[]; onSample: (s: boolean) => void; sample: boolean; notify: (msg: string, ok?: boolean) => void;
}) {
  const key = JSON.stringify(query);
  const res = useReport(() => reportsApi.gaps(query), [key]);
  useEffect(() => { if (res.data) onSample(res.sample); }, [res.data, res.sample, onSample]);
  // actions taken and "show more" belong to the current filter; a new filter starts fresh
  const [st, setSt] = useState({ key, done: {} as Record<string, 'invalid' | string>, more: { nc: PAGE, no: PAGE, od: PAGE } });
  if (st.key !== key) setSt({ key, done: {}, more: { nc: PAGE, no: PAGE, od: PAGE } });
  const { done, more } = st;
  const setDone = (f: (d: Record<string, string>) => Record<string, string>) => setSt(s => ({ ...s, done: f(s.done) }));
  const setMore = (f: (m: typeof more) => typeof more) => setSt(s => ({ ...s, more: f(s.more) }));
  const [busy, setBusy] = useState('');
  const [assignFor, setAssignFor] = useState<string | null>(null);

  const markInvalid = async (phone: string) => {
    setBusy(phone);
    try { const r = await reportsApi.markInvalid(phone, sample); setDone(d => ({ ...d, [phone]: 'invalid' })); notify(r.message || 'Marked invalid.'); }
    catch (e) { notify(errMessage(e, 'Could not mark the number invalid.'), false); }
    finally { setBusy(''); }
  };
  const reassign = async (phone: string, to: string) => {
    setBusy(phone); setAssignFor(null);
    try { const r = await reportsApi.reassign(phone, to, sample); setDone(d => ({ ...d, [phone]: to })); notify(r.message || 'Reassigned.'); }
    catch (e) { notify(errMessage(e, 'Could not reassign the number.'), false); }
    finally { setBusy(''); }
  };

  if (res.error) return <Card><ErrorState message={res.error} onRetry={res.retry} /></Card>;
  if (!res.data) return <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[220px] rounded-2xl" />)}</div>;
  const { neverConnected, noOutcome, overdue } = res.data;
  const sales = staff.filter(s => s.team === 'sales');

  const showMore = (k: keyof typeof more, total: number) => more[k] < total && (
    <div className="px-4 py-2.5 border-t border-[#F1F5F9] text-center">
      <button onClick={() => setMore(m => ({ ...m, [k]: m[k] + PAGE * 2 }))} className={`text-[12.5px] font-semibold text-[#00875A] hover:underline rounded ${focusRing}`}>Show more ({total - more[k]} left)</button>
    </div>
  );

  return (
    <div className={`space-y-3 transition-opacity ${res.loading ? 'opacity-60' : ''}`}>
      <Section title="Never connected" icon={PhoneMissed} count={neverConnected.length} hint="Numbers attempted in this range that never connected. Reassign them to someone else or mark them invalid.">
        {!neverConnected.length ? <EmptyState icon={Check} title="No dead numbers" hint="Every number attempted in this range connected at least once." /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead className={theadCls}><tr className={thRow}>
                  <th className="py-2.5 pl-4 pr-3 font-medium">Number</th><th className="px-3 font-medium">Lead</th><th className="px-3 font-medium text-right">Attempts</th>
                  <th className="px-3 font-medium">Last attempt</th><th className="px-3 font-medium">Employee</th><th className="px-3 font-medium text-right pr-4">Action</th>
                </tr></thead>
                <tbody>
                  {neverConnected.slice(0, more.nc).map(g => {
                    const state = done[g.phone];
                    return (
                      <tr key={g.phone} className="border-b border-[#F1F5F9] text-[13px] hover:bg-[#F8FAFC]">
                        <td className="py-2.5 pl-4 pr-3 font-semibold tabular-nums text-[#0F172A] whitespace-nowrap">{g.phone}</td>
                        <td className="px-3 text-[#0F172A]">{g.leadName || <span className="text-[#94A3B8]">—</span>}</td>
                        <td className="px-3 text-right tabular-nums">{g.attempts}</td>
                        <td className="px-3 whitespace-nowrap text-[#475569]">{fmtDateTime(g.lastAt)}</td>
                        <td className="px-3"><span className="flex items-center gap-2 whitespace-nowrap"><Avatar name={g.employeeName} size={22} />{g.employeeName}</span></td>
                        <td className="px-3 pr-4 text-right whitespace-nowrap">
                          {state ? (
                            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#64748B]"><Check className="w-3.5 h-3.5 text-[#00A86B]" />
                              {state === 'invalid' ? 'Marked invalid' : `Reassigned to ${staff.find(s => s.id === state)?.name || 'employee'}`}</span>
                          ) : busy === g.phone ? <Loader2 className="w-4 h-4 animate-spin text-[#00A86B] inline" /> : (
                            <span className="relative inline-flex gap-1.5">
                              <button onClick={() => setAssignFor(a => (a === g.phone ? null : g.phone))} aria-expanded={assignFor === g.phone}
                                className={`h-8 px-3 inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#0F172A] hover:border-[#00A86B] hover:text-[#00A86B] ${focusRing}`}>
                                <UserRoundCog className="w-3.5 h-3.5" />Reassign
                              </button>
                              <button onClick={() => markInvalid(g.phone)}
                                className={`h-8 px-3 inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:border-[#94A3B8] ${focusRing}`}>
                                <Ban className="w-3.5 h-3.5" />Mark invalid
                              </button>
                              {assignFor === g.phone && (
                                <ul role="menu" className="absolute right-0 top-full mt-1.5 z-20 w-[220px] max-h-[240px] overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-xl py-1 text-left">
                                  {sales.filter(s => s.id !== g.employeeId).map(s => (
                                    <li key={s.id} role="none">
                                      <button role="menuitem" onClick={() => reassign(g.phone, s.id)} className={`w-full flex items-center gap-2 px-3 py-2 text-[12.5px] text-[#0F172A] hover:bg-[#F8FAFC] ${focusRing}`}>
                                        <Avatar name={s.name} size={22} />{s.name}
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {showMore('nc', neverConnected.length)}
          </>
        )}
      </Section>

      <div className="grid xl:grid-cols-2 gap-3">
        <Section title="Connected, no outcome" icon={ClipboardX} count={noOutcome.length} hint="Connected calls where the lead was not updated within 2 hours.">
          {!noOutcome.length ? <EmptyState icon={Check} title="All caught up" hint="Every connected call has an outcome." /> : (
            <>
              <ul className="divide-y divide-[#F1F5F9]">
                {noOutcome.slice(0, more.no).map(n => (
                  <li key={n.callId} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <Avatar name={n.employeeName} size={26} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-[#0F172A] truncate">{n.leadName || n.phone}</span>
                      <span className="block text-[12px] text-[#64748B] truncate">{n.employeeName} · {fmtDateTime(n.connectedAt)}{n.leadName ? ` · ${n.phone}` : ''}</span>
                    </span>
                    <span className="text-[12px] tabular-nums text-[#475569]">{fmtCallLen(n.durationSec)}</span>
                  </li>
                ))}
              </ul>
              {showMore('no', noOutcome.length)}
            </>
          )}
        </Section>
        <Section title="Overdue follow-ups" icon={CalendarClock} count={overdue.length} hint="Leads whose follow-up time has passed with no call attempt since.">
          {!overdue.length ? <EmptyState icon={Check} title="No overdue follow-ups" hint="Every follow-up was attempted on time." /> : (
            <>
              <ul className="divide-y divide-[#F1F5F9]">
                {overdue.slice(0, more.od).map(o => (
                  <li key={o.leadId} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <Avatar name={o.employeeName} size={26} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-[#0F172A] truncate">{o.leadName}</span>
                      <span className="block text-[12px] text-[#64748B] truncate">{o.employeeName} · {o.phone}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-[#FFF7ED] text-[#C2410C] text-[11.5px] font-semibold whitespace-nowrap"><CalendarClock className="w-3.5 h-3.5" />Due {fmtDateTime(o.followUpAt)}</span>
                  </li>
                ))}
              </ul>
              {showMore('od', overdue.length)}
            </>
          )}
        </Section>
      </div>
    </div>
  );
}

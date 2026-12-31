import { useEffect } from 'react';
import { AlarmClock, CalendarDays, CheckCircle2, Download, Laptop, MessageSquare, MinusCircle, Smartphone, User } from 'lucide-react';
import type { AttendanceDay, ReportQuery } from './types';
import { reportsApi } from './api';
import { useReport } from './hooks';
import { fmtDayShort, fmtLateBy, fmtTime12, teamLabel, weekdayOf } from './format';
import { downloadTable } from './exportFile';
import { Avatar, Card, EmptyState, ErrorState, Skeleton } from './ui';
import { focusRing } from './theme';

const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function Cell({ d, name }: { d: AttendanceDay; name: string }) {
  const label = `${name}, ${fmtDayShort(d.date)}: ` + (d.status === 'on_time' ? `on time at ${fmtTime12(d.loginAt)}` : d.status === 'late' ? `late by ${fmtLateBy(d.lateByMin || 0)}, logged in ${fmtTime12(d.loginAt)}${d.reason ? `, reason: ${d.reason}` : ''}` : d.status === 'absent' ? 'absent' : d.status === 'none' ? 'nothing expected' : 'weekend');
  const base = `h-9 min-w-[58px] rounded-lg flex items-center justify-center gap-0.5 text-[10.5px] font-semibold tabular-nums whitespace-nowrap ${focusRing}`;
  if (d.status === 'on_time') return <div tabIndex={0} title={label} aria-label={label} className={`${base} bg-[#E6F9F2] text-[#00875A]`}><CheckCircle2 className="w-3 h-3" />{fmtTime12(d.loginAt).replace(' ', '')}</div>;
  if (d.status === 'late') return <div tabIndex={0} title={label} aria-label={label} className={`${base} bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]`}><AlarmClock className="w-3 h-3" />+{fmtLateBy(d.lateByMin || 0)}</div>;
  if (d.status === 'absent') return <div tabIndex={0} title={label} aria-label={label} className={`${base} bg-[#E2E8F0] text-[#475569]`}><MinusCircle className="w-3 h-3" />Absent</div>;
  if (d.status === 'none') return <div tabIndex={0} title={label} aria-label={label} className={`${base} text-[#CBD5E1]`}>—</div>;
  return <div tabIndex={0} title={label} aria-label={label} className={`${base} bg-[#F8FAFC] text-[#CBD5E1]`}>Off</div>;
}

export function AttendanceTab({ query, onSample }: { query: ReportQuery; onSample: (s: boolean) => void }) {
  const key = JSON.stringify(query);
  const res = useReport(() => reportsApi.matrix(query), [key]);
  useEffect(() => { if (res.data) onSample(res.sample); }, [res.data, res.sample, onSample]);

  if (res.error) return <Card><ErrorState message={res.error} onRetry={res.retry} /></Card>;
  if (!res.data) return <div className="space-y-3"><Skeleton className="h-[360px] rounded-2xl" /><div className="grid md:grid-cols-2 gap-3"><Skeleton className="h-[180px] rounded-2xl" /><Skeleton className="h-[180px] rounded-2xl" /></div></div>;
  const { dates, rows, reasons, devices } = res.data;
  const reasonTotal = reasons.reduce((s, r) => s + r.count, 0);
  const devTotal = devices.reduce((s, d) => s + d.count, 0);

  const exportMatrix = () => downloadTable(`attendance-${query.from}-to-${query.to}`, 'xlsx', [
    ['Employee', 'Team', ...dates.map(fmtDayShort), 'Days present', 'Late', 'Avg lateness', 'Earliest', 'Latest'],
    ...rows.map(r => [r.name, teamLabel(r.team), ...r.days.map(d => (d.status === 'on_time' ? fmtTime12(d.loginAt) : d.status === 'late' ? `Late ${fmtLateBy(d.lateByMin || 0)}` : d.status === 'absent' ? 'Absent' : d.status === 'none' ? '' : 'Off')),
      r.present, r.lateCount, r.avgLateMin ? fmtLateBy(r.avgLateMin) : '', fmtTime12(r.earliest), fmtTime12(r.latest)]),
  ]);

  return (
    <div className={`space-y-3 transition-opacity ${res.loading ? 'opacity-60' : ''}`}>
      <Card bodyClass="p-0" title={<><CalendarDays className="w-4 h-4 text-[#00A86B]" />Attendance matrix</>}
        hint="Green = on time (login time), orange = late (minutes late), grey = absent, Off = not a working day, — = nothing expected (before joining, or today before the start time). Each cell also has an icon and text."
        right={<button onClick={exportMatrix} disabled={!rows.length} className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] text-[12px] font-semibold hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-40 ${focusRing}`}><Download className="w-3.5 h-3.5" />XLSX</button>}>
        {!rows.length ? <EmptyState icon={User} title="No employees match" hint="Change the team or employee filter." /> : (
          <div className="overflow-auto max-h-[calc(100vh-320px)]">
            <table className="border-separate border-spacing-1 text-[12px]">
              <thead className="sticky top-0 z-10 bg-white">
                <tr>
                  <th scope="col" className="sticky left-0 z-20 bg-white text-left pl-3 pr-2 py-1 font-medium text-[#64748B] min-w-[190px]">Employee</th>
                  {dates.map(d => (
                    <th key={d} scope="col" className={`py-1 font-medium text-center ${weekdayOf(d) === 0 ? 'text-[#CBD5E1]' : 'text-[#64748B]'}`}>
                      <span className="block text-[10px]">{WD[weekdayOf(d)]}</span><span className="block text-[11px]">{fmtDayShort(d)}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-2 font-medium text-[#64748B] text-right">Present</th>
                  <th scope="col" className="px-2 font-medium text-[#64748B] text-right">Late</th>
                  <th scope="col" className="px-2 font-medium text-[#64748B] text-right whitespace-nowrap">Avg late</th>
                  <th scope="col" className="px-2 font-medium text-[#64748B] text-right">Earliest</th>
                  <th scope="col" className="px-2 pr-3 font-medium text-[#64748B] text-right">Latest</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.employeeId}>
                    <th scope="row" className="sticky left-0 z-[5] bg-white text-left pl-3 pr-2 font-normal">
                      <span className="flex items-center gap-2"><Avatar name={r.name} size={26} /><span><span className="block text-[12.5px] font-semibold text-[#0F172A] whitespace-nowrap">{r.name}</span><span className="block text-[11px] text-[#94A3B8]">{teamLabel(r.team)}</span></span></span>
                    </th>
                    {r.days.map(d => <td key={d.date}><Cell d={d} name={r.name} /></td>)}
                    <td className="px-2 text-right font-semibold tabular-nums text-[#0F172A]">{r.present}</td>
                    <td className="px-2 text-right tabular-nums">{r.lateCount ? <span className="font-semibold text-[#C2410C]">{r.lateCount}</span> : <span className="text-[#94A3B8]">0</span>}</td>
                    <td className="px-2 text-right tabular-nums text-[#475569]">{r.avgLateMin ? fmtLateBy(r.avgLateMin) : '—'}</td>
                    <td className="px-2 text-right tabular-nums text-[#475569] whitespace-nowrap">{fmtTime12(r.earliest)}</td>
                    <td className="px-2 pr-3 text-right tabular-nums text-[#475569] whitespace-nowrap">{fmtTime12(r.latest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid md:grid-cols-2 gap-3">
        <Card title={<><MessageSquare className="w-4 h-4 text-[#EA580C]" />Late reasons</>} hint="Reasons given in the late-login alert.">
          {!reasons.length ? <EmptyState icon={CheckCircle2} title="No late logins" hint="Nobody was late in this range." /> : (
            <ul className="space-y-2">
              {reasons.map(r => (
                <li key={r.reason}>
                  <div className="flex justify-between text-[12.5px]"><span className="text-[#0F172A]">{r.reason}</span><span className="tabular-nums text-[#64748B]">{r.count} · {Math.round((r.count / reasonTotal) * 100)}%</span></div>
                  <div className="h-2 rounded-full bg-[#F1F5F9] mt-1"><div className="h-full rounded-full bg-[#FDBA74]" style={{ width: `${(r.count / reasonTotal) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={<><Smartphone className="w-4 h-4 text-[#00A86B]" />Devices and sources</>} hint="Where people logged in from: the QuickPost Sales app or the web panel, by device. Counted per login day.">
          {!devices.length ? <EmptyState icon={Laptop} title="No logins" hint="Devices appear once people log in." /> : (
            <ul className="space-y-2">
              {devices.map(d => (
                <li key={`${d.source}|${d.device}`} className="flex items-center gap-3">
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${d.source === 'app' ? 'bg-[#E6F9F2] text-[#00875A]' : 'bg-[#F1F5F9] text-[#475569]'}`}>
                    {d.source === 'app' ? <Smartphone className="w-4 h-4" /> : <Laptop className="w-4 h-4" />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="flex justify-between text-[12.5px]"><span className="text-[#0F172A] truncate">{d.device} <span className="text-[#94A3B8]">· {d.source === 'app' ? 'App' : 'Web'}</span></span><span className="tabular-nums text-[#64748B]">{d.count}</span></span>
                    <span className="block h-1.5 rounded-full bg-[#F1F5F9] mt-1"><span className="block h-full rounded-full bg-[#00A86B]" style={{ width: `${(d.count / devTotal) * 100}%` }} /></span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

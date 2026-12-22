import { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock, AlertTriangle, ArrowRight, CalendarCheck, CheckCircle2, Clock, Hash, LogIn, Moon, Phone, PhoneCall, PhoneOff,
  Percent, Timer, TimerReset, Users, Zap, Activity, Table2, BarChart3, Sparkles,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { CallStatus, FlagKind, KpiKey, ReportQuery, ReportView, SmartFlag, SummaryResponse, TrendResponse } from './types';
import { reportsApi } from './api';
import { useReport } from './hooks';
import { delta, fmtHm, fmtHour, fmtMinute12, fmtNum, fmtPct } from './format';
import { Card, Delta, DrillNum, EmptyState, ErrorState, InfoTip, Skeleton, Sparkline } from './ui';
import { C, focusRing } from './theme';

export type Drill = (view: ReportView, extra?: Record<string, string | number | null>) => void;

interface KpiDef { key: KpiKey; label: string; icon: typeof Phone; def: string; fmt: (v: number | null) => string; goodWhenUp?: boolean; drill?: [ReportView, Record<string, string | number | null>?] }
const KPIS: KpiDef[] = [
  { key: 'loggedIn', label: 'Logged in', icon: LogIn, def: 'Employee-days with at least one login in the range.', fmt: fmtNum, drill: ['attendance'] },
  { key: 'onTime', label: 'On time', icon: CheckCircle2, def: 'First login at or before the office start time (10:00 AM).', fmt: fmtNum, drill: ['attendance'] },
  { key: 'late', label: 'Late', icon: AlarmClock, def: 'First login after the office start time.', fmt: fmtNum, goodWhenUp: false, drill: ['attendance'] },
  { key: 'absent', label: 'Absent', icon: CalendarCheck, def: 'Working days with no login at all. Weekends are not counted.', fmt: fmtNum, goodWhenUp: false, drill: ['attendance'] },
  { key: 'avgFirstLoginMin', label: 'Avg first login', icon: Clock, def: 'Average time of the first login of the day, India time.', fmt: v => fmtMinute12(v), goodWhenUp: false, drill: ['attendance'] },
  { key: 'numbersDialled', label: 'Numbers dialled', icon: Hash, def: 'Unique phone numbers called.', fmt: fmtNum, drill: ['calls', { c_grp: 1 }] },
  { key: 'callsPlaced', label: 'Calls placed', icon: Phone, def: 'Calls placed from the QuickPost Sales app (not-placed taps excluded).', fmt: fmtNum, drill: ['calls'] },
  { key: 'connected', label: 'Connected', icon: PhoneCall, def: 'Calls with a duration above 0 seconds.', fmt: fmtNum, drill: ['calls', { c_status: 'connected' }] },
  { key: 'notConnected', label: 'Not connected', icon: PhoneOff, def: 'Placed calls with a duration of 0 seconds.', fmt: fmtNum, goodWhenUp: false, drill: ['calls', { c_status: 'not_connected' }] },
  { key: 'connectRate', label: 'Connect rate', icon: Percent, def: 'Connected ÷ calls placed.', fmt: fmtPct, drill: ['employees'] },
  { key: 'talkSec', label: 'Talk time', icon: Timer, def: 'Sum of all call durations.', fmt: fmtHm, drill: ['calls', { c_status: 'connected', c_sort: 'duration:desc' }] },
  { key: 'avgCallSec', label: 'Avg call duration', icon: TimerReset, def: 'Talk time ÷ connected calls.', fmt: fmtHm, drill: ['calls', { c_status: 'connected' }] },
  { key: 'activeSec', label: 'Active time', icon: Zap, def: 'From the first login to the last heartbeat, minus idle periods.', fmt: fmtHm, drill: ['employees'] },
  { key: 'idleSec', label: 'Idle time', icon: Moon, def: 'Time logged in with no input for longer than the idle limit.', fmt: fmtHm, goodWhenUp: false, drill: ['employees'] },
];

function KpiStrip({ data, loading, compare, drill }: { data: SummaryResponse | null; loading: boolean; compare: boolean; drill: Drill }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-2.5">
      {KPIS.map(k => {
        const v = data?.current?.[k.key] ?? null;
        const p = data?.previous?.[k.key] ?? null;
        return (
          <div key={k.key} className="bg-white rounded-2xl border border-[#E2E8F0] px-3.5 py-3 min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex items-center gap-1.5 min-w-0 text-[12px] font-medium text-[#64748B]">
                <k.icon className="w-3.5 h-3.5 shrink-0 text-[#00A86B]" /><span className="truncate">{k.label}</span>
              </span>
              <InfoTip text={k.def} />
            </div>
            {loading && !data ? (
              <><Skeleton className="h-6 w-16 mt-2" /><Skeleton className="h-4 w-full mt-2" /></>
            ) : (
              <>
                <div className="flex items-end justify-between gap-2 mt-1.5">
                  <DrillNum label={`${k.label}: see the rows`} onClick={k.drill ? () => drill(k.drill![0], k.drill![1]) : undefined}
                    className="text-[20px] leading-7 font-bold text-[#0F172A]">{k.fmt(v)}</DrillNum>
                  <Sparkline data={data?.spark?.[k.key] || []} color={k.goodWhenUp === false ? C.grey : C.green} width={60} height={22} />
                </div>
                <div className="mt-1 h-5 flex items-center">
                  {compare ? <Delta value={delta(v, p)} goodWhenUp={k.goodWhenUp !== false} /> : <span className="text-[11px] text-[#94A3B8]">&nbsp;</span>}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

const FLAG_ICON: Record<FlagKind, typeof Phone> = { short_calls: Zap, no_calls: PhoneOff, idle: Moon, late_week: AlarmClock, no_outcome: AlertTriangle, low_connect: Percent };

function SmartFlags({ flags, threshold, loading, onThreshold, onOpen }: { flags: SmartFlag[]; threshold: number; loading: boolean; onThreshold: (n: number) => void; onOpen: (f: SmartFlag) => void }) {
  return (
    <Card title={<><Sparkles className="w-4 h-4 text-[#EA580C]" /> Smart flags</>} hint="Patterns worth a look in the selected range. Click a card to open the rows behind it."
      right={
        <label className="flex items-center gap-1.5 text-[12px] text-[#64748B]">
          Low connect below
          <input type="number" min={5} max={90} value={threshold} onChange={e => onThreshold(Math.min(90, Math.max(5, Number(e.target.value) || 25)))}
            className={`w-14 h-8 px-2 rounded-full border border-[#E2E8F0] text-center text-[12px] font-semibold text-[#0F172A] ${focusRing}`} aria-label="Connect rate threshold in percent" />%
        </label>
      }>
      {loading && !flags.length ? (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[74px] rounded-xl" />)}</div>
      ) : !flags.length ? (
        <p className="flex items-center gap-2 text-[12.5px] text-[#64748B] py-1"><CheckCircle2 className="w-4 h-4 text-[#00A86B]" /> Nothing unusual in this range.</p>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {flags.map(f => {
            const I = FLAG_ICON[f.kind];
            return (
              <button key={f.id} onClick={() => onOpen(f)}
                className={`group text-left flex items-start gap-3 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3.5 py-3 hover:border-[#EA580C] transition-colors ${focusRing}`}>
                <span className="w-8 h-8 rounded-full bg-white text-[#EA580C] flex items-center justify-center shrink-0"><I className="w-4 h-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold text-[#0F172A]">{f.title}</span>
                  <span className="block text-[12px] text-[#9A3412] truncate">{f.employeeName} · {f.detail}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#EA580C] mt-2 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}

const tooltipBox = 'rounded-xl bg-white border border-[#E2E8F0] shadow-lg px-3 py-2 text-[12px]';
const axisTick = { fontSize: 11, fill: C.muted };

function TrendCharts({ data, drillDay }: { data: TrendResponse; drillDay: (key: string) => void }) {
  const [table, setTable] = useState(false);
  const rows = data.series;
  const empty = rows.every(r => !r.placed);
  const legend = (
    <span className="flex items-center gap-3 text-[11.5px] text-[#64748B]">
      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#B9EFDB]" />Placed</span>
      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#00A86B]" />Connected</span>
      <button onClick={() => setTable(t => !t)} aria-pressed={table} className={`ml-1 inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-[#E2E8F0] font-semibold hover:border-[#00A86B] ${focusRing}`}>
        {table ? <BarChart3 className="w-3.5 h-3.5" /> : <Table2 className="w-3.5 h-3.5" />}{table ? 'Chart' : 'Table'}
      </button>
    </span>
  );
  return (
    <Card title={data.groupBy === 'hour' ? 'Calls by hour' : 'Calls by day'} hint="Bars: calls placed and how many connected. The line below shows talk minutes on its own scale." right={legend}>
      {empty ? <EmptyState icon={Phone} title="No calls in this range" hint="Calls placed from the QuickPost Sales app show up here." />
        : table ? (
          <div className="max-h-[300px] overflow-auto rounded-xl border border-[#F1F5F9]">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 bg-[#E6F9F2] text-[#64748B] text-xs"><tr><th className="text-left py-2 px-3 font-medium">{data.groupBy === 'hour' ? 'Hour' : 'Day'}</th><th className="text-right px-3 font-medium">Placed</th><th className="text-right px-3 font-medium">Connected</th><th className="text-right px-3 font-medium">Talk (min)</th></tr></thead>
              <tbody>{rows.map(r => <tr key={r.key} className="border-t border-[#F1F5F9]"><td className="py-1.5 px-3">{r.label}</td><td className="text-right px-3 tabular-nums">{r.placed}</td><td className="text-right px-3 tabular-nums">{r.connected}</td><td className="text-right px-3 tabular-nums">{r.talkMin}</td></tr>)}</tbody>
            </table>
          </div>
        ) : (
          <>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} barGap={2} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}
                  onClick={(s: { activeLabel?: string | number } | null) => { const r = rows.find(x => x.label === s?.activeLabel); if (r && data.groupBy === 'day') drillDay(r.key); }}>
                  <CartesianGrid vertical={false} stroke={C.line} />
                  <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: C.border }} interval="preserveStartEnd" minTickGap={12} />
                  <YAxis tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip cursor={{ fill: '#F1F5F9' }} content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const r = payload[0].payload as (typeof rows)[number];
                    return (
                      <div className={tooltipBox}>
                        <div className="font-bold text-[#0F172A] mb-1">{label}</div>
                        <div className="text-[#64748B]">Placed <b className="text-[#0F172A] tabular-nums">{r.placed}</b></div>
                        <div className="text-[#64748B]">Connected <b className="text-[#0F172A] tabular-nums">{r.connected}</b> ({r.placed ? Math.round((r.connected / r.placed) * 100) : 0}%)</div>
                        <div className="text-[#64748B]">Talk <b className="text-[#0F172A] tabular-nums">{fmtHm(r.talkMin * 60)}</b></div>
                        {data.groupBy === 'day' && <div className="text-[11px] text-[#00875A] mt-1">Click to open this day's calls</div>}
                      </div>
                    );
                  }} />
                  <Bar dataKey="placed" fill="#B9EFDB" radius={[4, 4, 0, 0]} maxBarSize={22} className="cursor-pointer" />
                  <Bar dataKey="connected" fill={C.green} radius={[4, 4, 0, 0]} maxBarSize={22} className="cursor-pointer" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 pt-2 border-t border-[#F1F5F9]">
              <div className="text-[11.5px] font-semibold text-[#64748B] mb-1">Talk minutes</div>
              <div className="h-[90px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: -12 }}>
                    <CartesianGrid vertical={false} stroke={C.line} />
                    <XAxis dataKey="label" hide />
                    <YAxis tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
                    <Tooltip content={({ active, payload, label }) => active && payload?.length ? <div className={tooltipBox}><b>{label}</b> · {fmtHm(Number(payload[0].value) * 60)} talk</div> : null} />
                    <Line type="monotone" dataKey="talkMin" stroke={C.greenDark} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
    </Card>
  );
}

const HEAT = ['#F1F5F9', '#D1FAE5', '#A7F3D0', '#6EE7B7', '#34D399', '#00A86B', '#00875A'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAME = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function Heatmap({ data }: { data: TrendResponse }) {
  const [hover, setHover] = useState<{ w: number; h: number } | null>(null);
  const map = useMemo(() => new Map(data.heatmap.map(c => [`${c.weekday}|${c.hour}`, c])), [data.heatmap]);
  const max = Math.max(1, ...data.heatmap.map(c => c.placed));
  const hours = Array.from({ length: 14 }, (_, i) => i + 8);
  const cur = hover ? map.get(`${hover.w}|${hover.h}`) : null;
  return (
    <Card title="When calls happen" hint="Hour of day (8 AM–9 PM) × weekday, coloured by calls placed. Darker = more calls.">
      {!data.heatmap.length ? <EmptyState icon={Activity} title="No calls yet" hint="The heatmap fills in as calls are placed." /> : (
        <>
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-[3px] mx-auto" aria-label="Calls by weekday and hour">
              <thead><tr><th />{hours.map(h => <th key={h} scope="col" className="text-[10px] font-medium text-[#94A3B8] px-0.5">{h % 2 === 0 ? fmtHour(h).replace(' ', '') : ''}</th>)}</tr></thead>
              <tbody>
                {DAY_ORDER.map(w => (
                  <tr key={w}>
                    <th scope="row" className="text-[11px] font-medium text-[#64748B] pr-1.5 text-right">{DAY_NAME[w]}</th>
                    {hours.map(h => {
                      const c = map.get(`${w}|${h}`);
                      const lvl = c ? Math.min(HEAT.length - 1, 1 + Math.floor((c.placed / max) * (HEAT.length - 2))) : 0;
                      return (
                        <td key={h} tabIndex={0} onMouseEnter={() => setHover({ w, h })} onMouseLeave={() => setHover(null)} onFocus={() => setHover({ w, h })} onBlur={() => setHover(null)}
                          aria-label={`${DAY_NAME[w]} ${fmtHour(h)}: ${c?.placed || 0} calls`}
                          style={{ background: HEAT[lvl] }} className={`w-6 h-6 md:w-7 md:h-7 rounded-[6px] ${focusRing} ${hover?.w === w && hover?.h === h ? 'ring-2 ring-[#0F172A]/70' : ''}`} />
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 min-h-[34px]">
            <div aria-live="polite" className="text-[12px] text-[#64748B]">
              {hover ? (
                <><b className="text-[#0F172A]">{DAY_NAME[hover.w]} {fmtHour(hover.h)}</b> · {cur?.placed || 0} calls · {cur?.placed ? Math.round((cur.connected / cur.placed) * 100) : 0}% connected · {fmtHm(cur?.talkSec || 0)} talk</>
              ) : 'Hover a cell for details.'}
            </div>
            <div className="flex items-center gap-1 text-[10.5px] text-[#94A3B8]">Fewer{HEAT.map(c => <span key={c} className="w-3 h-3 rounded-[3px]" style={{ background: c }} />)}More</div>
          </div>
        </>
      )}
    </Card>
  );
}

const RESULT_META: { key: keyof TrendResponse['results']; label: string; color: string; status?: CallStatus }[] = [
  { key: 'connected', label: 'Connected', color: C.green, status: 'connected' },
  { key: 'notConnected', label: 'Not connected', color: C.muted, status: 'not_connected' },
  { key: 'notPlaced', label: 'Not placed', color: C.grey },
  { key: 'unknown', label: 'Unknown', color: C.warn, status: 'unknown' },
];

function ResultsDonut({ data, drill }: { data: TrendResponse; drill: Drill }) {
  const total = RESULT_META.reduce((s, m) => s + data.results[m.key], 0);
  const parts = RESULT_META.map(m => ({ ...m, value: data.results[m.key] })).filter(p => p.value > 0);
  return (
    <Card title="Call results" hint="Not placed = the number was tapped but the call never started. Unknown = the phone did not report the result.">
      {!total ? <EmptyState icon={PhoneCall} title="No calls" hint="Results appear once calls are placed." /> : (
        <div className="flex items-center gap-4">
          <div className="relative w-[132px] h-[132px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={parts} dataKey="value" nameKey="label" innerRadius={44} outerRadius={64} paddingAngle={2} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
                  {parts.map(p => <Cell key={p.key} fill={p.color} />)}
                </Pie>
                <Tooltip content={({ active, payload }) => active && payload?.length ? <div className={tooltipBox}><b>{String(payload[0].name)}</b> · {fmtNum(Number(payload[0].value))} ({Math.round((Number(payload[0].value) / total) * 100)}%)</div> : null} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[18px] font-bold text-[#0F172A] tabular-nums">{fmtNum(total)}</span>
              <span className="text-[10.5px] text-[#64748B]">taps</span>
            </div>
          </div>
          <ul className="flex-1 space-y-1.5 min-w-0">
            {RESULT_META.map(m => (
              <li key={m.key} className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="flex items-center gap-2 min-w-0 text-[#64748B]"><span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: m.color }} /><span className="truncate">{m.label}</span></span>
                <span className="text-[#0F172A] font-semibold">
                  <DrillNum label={`${m.label}: see the calls`} onClick={m.status ? () => drill('calls', { c_status: m.status! }) : undefined}>{fmtNum(data.results[m.key])}</DrillNum>
                  <span className="text-[#94A3B8] font-medium ml-1 tabular-nums">{Math.round((data.results[m.key] / total) * 100)}%</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function LateArrivals({ data, drill }: { data: TrendResponse; drill: Drill }) {
  const rows = data.groupBy === 'day' ? data.series : [];
  const totalLate = rows.reduce((s, r) => s + r.late, 0);
  const reasonsTotal = data.lateReasons.reduce((s, r) => s + r.count, 0);
  return (
    <Card title="Late arrivals" hint="People whose first login was after the office start time, per day, and the reasons they gave."
      right={<DrillNum label="Open the attendance report" onClick={() => drill('attendance')} className="text-[12px] font-semibold text-[#00875A]">Attendance report →</DrillNum>}>
      {data.groupBy === 'hour' ? (
        <p className="text-[12.5px] text-[#64748B]">Pick more than one day to see late arrivals per day.</p>
      ) : !totalLate ? <EmptyState icon={CheckCircle2} title="Everyone was on time" hint="No late logins in this range." /> : (
        <div className="grid md:grid-cols-[1fr_220px] gap-4">
          <div className="h-[150px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
                <CartesianGrid vertical={false} stroke={C.line} />
                <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: C.border }} interval="preserveStartEnd" minTickGap={12} />
                <YAxis tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip cursor={{ fill: '#F1F5F9' }} content={({ active, payload, label }) => active && payload?.length ? <div className={tooltipBox}><b>{label}</b> · {String(payload[0].value)} late</div> : null} />
                <Bar dataKey="late" fill={C.warn} radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div>
            <p className="text-[11.5px] font-semibold text-[#64748B] mb-1.5">Top reasons</p>
            <ul className="space-y-1.5">
              {data.lateReasons.slice(0, 5).map(r => (
                <li key={r.reason}>
                  <div className="flex justify-between text-[12px]"><span className="text-[#0F172A] truncate">{r.reason}</span><span className="tabular-nums text-[#64748B]">{r.count}</span></div>
                  <div className="h-1.5 rounded-full bg-[#F1F5F9] mt-0.5"><div className="h-full rounded-full bg-[#FDBA74]" style={{ width: `${(r.count / reasonsTotal) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Card>
  );
}

export function OverviewTab({ query, compare, singleDay, drill, onSample }: { query: ReportQuery; compare: boolean; singleDay: boolean; drill: Drill; onSample: (s: boolean) => void }) {
  const key = JSON.stringify(query);
  const [threshold, setThreshold] = useState(25);
  const summary = useReport(() => reportsApi.summary(query), [key]);
  const trend = useReport(() => reportsApi.trend(query, singleDay ? 'hour' : 'day'), [key, singleDay]);
  const flags = useReport(() => reportsApi.flags(query, threshold), [key, threshold]);
  const sample = summary.sample || trend.sample;
  useEffect(() => { onSample(sample); }, [sample, onSample]);

  const openFlag = (f: SmartFlag) => {
    drill(f.link.view, { r_emp: f.employeeId, c_status: f.link.status || null, c_max: f.link.maxDuration || null });
  };

  return (
    <div className="space-y-3">
      {flags.error ? <Card title="Smart flags"><ErrorState message={flags.error} onRetry={flags.retry} /></Card>
        : <SmartFlags flags={flags.data?.flags || []} threshold={threshold} loading={flags.loading} onThreshold={setThreshold} onOpen={openFlag} />}

      {summary.error ? <Card><ErrorState message={summary.error} onRetry={summary.retry} /></Card>
        : <KpiStrip data={summary.data} loading={summary.loading} compare={compare} drill={drill} />}

      {trend.error ? <Card><ErrorState message={trend.error} onRetry={trend.retry} /></Card>
        : !trend.data ? (
          <div className="grid lg:grid-cols-[1.6fr_1fr] gap-3">
            <Skeleton className="h-[360px] rounded-2xl" /><Skeleton className="h-[360px] rounded-2xl" />
            <Skeleton className="h-[220px] rounded-2xl" /><Skeleton className="h-[220px] rounded-2xl" />
          </div>
        ) : (
          <div className={`grid lg:grid-cols-[1.6fr_1fr] gap-3 transition-opacity ${trend.loading ? 'opacity-60' : ''}`}>
            <TrendCharts data={trend.data} drillDay={k => drill('calls', { r_range: 'custom', r_from: k, r_to: k })} />
            <Heatmap data={trend.data} />
            <LateArrivals data={trend.data} drill={drill} />
            <ResultsDonut data={trend.data} drill={drill} />
          </div>
        )}
      <p className="flex items-center gap-1.5 text-[11.5px] text-[#94A3B8]"><Users className="w-3.5 h-3.5" />Every number links to the rows behind it. Times are India time (IST).</p>
    </div>
  );
}

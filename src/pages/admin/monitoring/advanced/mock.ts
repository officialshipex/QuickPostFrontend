/* DEVELOPMENT ONLY. Deterministic sample data for Advanced reports, used by api.ts when the report
   endpoints are not live yet (and only in `npm run dev`). It builds raw calls and attendance for the
   last 120 days, then aggregates them the way the server is expected to, so every number on screen
   drills down to rows that add up. Never imported for real data in production. */

import type {
  AttendanceDay, CallGroupRow, CallRow, CallSource, CallStatus, CallsQuery, CallsResponse, EmployeeDrill, EmployeeRow,
  FlagsResponse, GapsResponse, HeatCell, KpiKey, KpiValues, MatrixResponse, ReportQuery, SmartFlag, StaffOption,
  SummaryResponse, TimelineItem, TrendPoint, TrendResponse,
} from './types';
import { addDays, daysBetween, fmtHour, fmtDayShort, istIso, istKey, istMinuteOf, listDays, maskPhone, weekdayOf } from './format';

const OFFICE_START = 600; // 10:00 AM
const DAY_END = 19 * 60;  // 7:00 PM

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

const STAFF: (StaffOption & { skill: number; punctual: number; idleBias: number })[] = [
  { id: 'emp_aarav', name: 'Aarav Sharma', team: 'sales', skill: 0.92, punctual: 0.9, idleBias: 0.6 },
  { id: 'emp_priya', name: 'Priya Verma', team: 'sales', skill: 1.05, punctual: 0.95, idleBias: 0.4 },
  { id: 'emp_rohan', name: 'Rohan Gupta', team: 'sales', skill: 0.55, punctual: 0.55, idleBias: 1.6 },
  { id: 'emp_sneha', name: 'Sneha Iyer', team: 'sales', skill: 0.85, punctual: 0.8, idleBias: 0.8 },
  { id: 'emp_kabir', name: 'Kabir Mehta', team: 'sales', skill: 0.7, punctual: 0.7, idleBias: 1.1 },
  { id: 'emp_ananya', name: 'Ananya Reddy', team: 'sales', skill: 0.98, punctual: 0.88, idleBias: 0.5 },
  { id: 'emp_vikram', name: 'Vikram Singh', team: 'operations', skill: 0.3, punctual: 0.75, idleBias: 0.9 },
  { id: 'emp_meera', name: 'Meera Nair', team: 'operations', skill: 0.25, punctual: 0.92, idleBias: 0.7 },
];
const LEADS = ['Shree Ganesh Traders', 'Kumar Fashion House', 'Urban Kart', 'Desi Spices Co.', 'Bloom Florists', 'TechNest Gadgets',
  'Aroma Candles', 'Pooja Handicrafts', 'FitFuel Nutrition', 'Little Steps Kids', 'Royal Footwear', 'Green Leaf Organics',
  'Vastra Ethnic', 'PetPal Supplies', 'BookBarn', 'Glow Naturals', 'Metro Mobiles', 'Kitchen Kraft', 'Sparkle Jewels', 'Craft Corner'];
const REASONS = ['Traffic', 'Health', 'Personal work', 'Network issue', 'Public transport delay', 'Family emergency'];
const DEVICES = { app: ['Redmi Note 13', 'Samsung Galaxy M34', 'iPhone 13', 'OnePlus Nord CE3'], web: ['Chrome · Windows', 'Edge · Windows', 'Chrome · macOS'] };
const SCREENS = ['Dashboard', 'Leads', 'My Sellers', 'Lead detail', 'Follow-ups', 'Rate calculator', 'Notifications'];

interface RawCall { id: string; empId: string; key: string; min: number; phone: string; leadIdx: number | null; seller: boolean; source: CallSource; dur: number; state: 'done' | 'not_placed' | 'unknown'; outcome: boolean; outcomeLagMin: number }
interface RawDay { empId: string; key: string; weekend: boolean; login: number | null; lateBy: number; reason: string; sessions: number; activeSec: number; idleSec: number; lastBeat: number | null; source: 'app' | 'web'; device: string; leadsUpdated: number; leadsCreated: number; idleBlocks: [number, number][]; screens: [number, string][] }

let cache: { today: string; calls: RawCall[]; days: Map<string, RawDay>; overdue: { leadIdx: number; empId: string; key: string; min: number }[] } | null = null;

function build() {
  const today = istKey();
  if (cache && cache.today === today) return cache;
  const nowMin = istMinuteOf(new Date().toISOString());
  const calls: RawCall[] = [];
  const days = new Map<string, RawDay>();
  const phonePool = Array.from({ length: 260 }, (_, i) => `+9198${String(1000000 + ((i * 7919) % 8999999)).padStart(8, '0')}`);
  const deadNumbers = new Set(phonePool.filter((_, i) => i % 9 === 4));
  const start = addDays(today, -119);

  for (const e of STAFF) {
    for (const key of listDays(start, today)) {
      const r = rng(hash(e.id + key));
      const wd = weekdayOf(key);
      const weekend = wd === 0;
      const isToday = key === today;
      const day: RawDay = { empId: e.id, key, weekend, login: null, lateBy: 0, reason: '', sessions: 0, activeSec: 0, idleSec: 0, lastBeat: null, source: 'app', device: '', leadsUpdated: 0, leadsCreated: 0, idleBlocks: [], screens: [] };
      days.set(`${e.id}|${key}`, day);
      if (weekend || r() < 0.05) continue; // weekend or on leave
      const late = r() > e.punctual;
      const login = late ? OFFICE_START + 5 + Math.floor(r() * 85) : OFFICE_START - 25 + Math.floor(r() * 28);
      if (isToday && login > nowMin) continue;
      day.login = login;
      day.lateBy = Math.max(0, login - OFFICE_START);
      day.reason = late ? (r() < 0.9 ? REASONS[Math.floor(r() * REASONS.length)] : '') : '';
      day.source = e.team === 'sales' && r() < 0.8 ? 'app' : 'web';
      day.device = DEVICES[day.source][Math.floor(r() * DEVICES[day.source].length)];
      day.sessions = 1 + Math.floor(r() * 3);
      const end = isToday ? Math.min(nowMin, DAY_END) : DAY_END - 20 + Math.floor(r() * 60);
      day.lastBeat = end;
      // idle blocks
      let idle = 0;
      const nIdle = Math.floor(r() * 3 * e.idleBias) + (r() < 0.3 ? 1 : 0);
      for (let i = 0; i < nIdle; i++) {
        const s = login + 30 + Math.floor(r() * Math.max(30, end - login - 60));
        const len = 15 + Math.floor(r() * 30 * e.idleBias);
        if (s + len < end) { day.idleBlocks.push([s, s + len]); idle += len; }
      }
      day.idleBlocks.sort((a, b) => a[0] - b[0]);
      day.idleSec = idle * 60;
      day.activeSec = Math.max(0, (end - login - idle) * 60);
      for (let m = login + 2; m < end; m += 25 + Math.floor(r() * 50)) day.screens.push([m, SCREENS[Math.floor(r() * SCREENS.length)]]);

      if (e.skill < 0.4 && r() < 0.6) { day.leadsUpdated = Math.floor(r() * 3); continue; } // ops staff rarely call
      const n = Math.round((18 + r() * 26) * e.skill * (isToday ? Math.max(0, (end - login) / (DAY_END - login)) : 1));
      for (let i = 0; i < n; i++) {
        let min = login + 5 + Math.floor(r() * Math.max(10, end - login - 10));
        if (min > 13 * 60 && min < 14 * 60 && r() < 0.6) min += 60; // lunch dip
        if (isToday && min > nowMin) continue;
        const phone = phonePool[Math.floor(r() * phonePool.length)];
        const stateRoll = r();
        const state: RawCall['state'] = stateRoll < 0.04 ? 'not_placed' : stateRoll < 0.08 ? 'unknown' : 'done';
        const answers = !deadNumbers.has(phone) && r() < (e.id === 'emp_kabir' ? 0.2 : 0.35 + 0.35 * e.skill);
        let dur = state === 'done' && answers ? 20 + Math.floor(r() * 300 * e.skill + r() * 60) : 0;
        if (e.id === 'emp_rohan' && state === 'done' && r() < 0.35) dur = 2 + Math.floor(r() * 7); // many very short calls
        const leadIdx = r() < 0.7 ? Math.floor(r() * LEADS.length) : null;
        const src: CallSource = leadIdx != null ? (r() < 0.75 ? 'lead' : 'seller') : 'dialer';
        calls.push({
          id: `c_${e.id}_${key}_${i}`, empId: e.id, key, min, phone, leadIdx, seller: src === 'seller', source: src, dur, state,
          outcome: dur > 0 ? r() < 0.78 * Math.min(1.1, e.skill + 0.15) : r() < 0.3, outcomeLagMin: Math.floor(r() * 200),
        });
      }
      day.leadsUpdated = calls.filter(c => c.empId === e.id && c.key === key && c.outcome).length;
      day.leadsCreated = Math.floor(r() * 4 * e.skill);
    }
  }
  calls.sort((a, b) => (a.key + String(a.min).padStart(5, '0')).localeCompare(b.key + String(b.min).padStart(5, '0')));
  const overdue = LEADS.slice(0, 9).map((_, i) => {
    const r = rng(hash('od' + i + today));
    return { leadIdx: (i * 3) % LEADS.length, empId: STAFF[i % 6].id, key: addDays(today, -1 - Math.floor(r() * 6)), min: 600 + Math.floor(r() * 420) };
  });
  cache = { today, calls, days, overdue };
  return cache;
}

// ─── filtering helpers ───────────────────────────────────────────────────────────────────────────────
const staffById = new Map(STAFF.map(s => [s.id, s]));
function staffIn(q: ReportQuery) {
  const ids = q.employeeIds ? new Set(q.employeeIds.split(',').filter(Boolean)) : null;
  return STAFF.filter(s => (!ids || ids.has(s.id)) && (!q.team || q.team === 'all' || s.team === q.team));
}
function dayRows(q: ReportQuery, from = q.from, to = q.to) {
  const { days } = build();
  const ok = new Set(staffIn(q).map(s => s.id));
  const out: RawDay[] = [];
  for (const key of listDays(from, to)) for (const id of ok) {
    const d = days.get(`${id}|${key}`);
    if (d && (!q.source || q.source === 'all' || !d.login || d.source === q.source)) out.push(d);
  }
  return out;
}
function callRows(q: ReportQuery, from = q.from, to = q.to) {
  const ok = new Set(staffIn(q).map(s => s.id));
  const srcOk = (c: RawCall) => {
    if (!q.source || q.source === 'all') return true;
    const d = build().days.get(`${c.empId}|${c.key}`);
    return d?.source === q.source;
  };
  return build().calls.filter(c => c.key >= from && c.key <= to && ok.has(c.empId) && srcOk(c));
}
const statusOf = (c: RawCall): CallStatus | 'not_placed' => (c.state === 'not_placed' ? 'not_placed' : c.state === 'unknown' ? 'unknown' : c.dur > 0 ? 'connected' : 'not_connected');
const prevRange = (q: ReportQuery) => { const n = daysBetween(q.from, q.to); return { from: addDays(q.from, -n), to: addDays(q.from, -1) }; };

function kpis(q: ReportQuery, from: string, to: string): KpiValues {
  const ds = dayRows(q, from, to).filter(d => !d.weekend);
  const present = ds.filter(d => d.login != null);
  const placed = callRows(q, from, to).filter(c => c.state !== 'not_placed');
  const connected = placed.filter(c => c.dur > 0);
  const talk = connected.reduce((s, c) => s + c.dur, 0);
  const today = build().today;
  const absent = ds.filter(d => d.login == null && !(d.key === today && istMinuteOf(new Date().toISOString()) < OFFICE_START + 120));
  return {
    loggedIn: present.length,
    onTime: present.filter(d => d.lateBy === 0).length,
    late: present.filter(d => d.lateBy > 0).length,
    absent: absent.length,
    avgFirstLoginMin: present.length ? present.reduce((s, d) => s + (d.login || 0), 0) / present.length : null,
    numbersDialled: new Set(placed.map(c => c.phone)).size,
    callsPlaced: placed.length,
    connected: connected.length,
    notConnected: placed.filter(c => c.state === 'done' && c.dur === 0).length,
    connectRate: placed.length ? (connected.length / placed.length) * 100 : null,
    talkSec: talk,
    avgCallSec: connected.length ? talk / connected.length : null,
    activeSec: present.reduce((s, d) => s + d.activeSec, 0),
    idleSec: present.reduce((s, d) => s + d.idleSec, 0),
  };
}

// ─── endpoints ───────────────────────────────────────────────────────────────────────────────────────
export function mockStaff(): StaffOption[] { return STAFF.map(({ id, name, team }) => ({ id, name, team })); }

export function mockSummary(q: ReportQuery): SummaryResponse {
  const current = kpis(q, q.from, q.to);
  const p = prevRange(q);
  const keys = Object.keys(current) as KpiKey[];
  const spark: SummaryResponse['spark'] = {};
  const sparkDays = daysBetween(q.from, q.to) > 1 ? listDays(q.from, q.to) : listDays(addDays(q.to, -6), q.to);
  const per = sparkDays.map(k => kpis(q, k, k));
  for (const k of keys) spark[k] = per.map(v => Math.round((v[k] ?? 0) * 10) / 10);
  return { current, previous: q.compare ? kpis(q, p.from, p.to) : undefined, spark };
}

export function mockTrend(q: ReportQuery, groupBy: 'day' | 'hour'): TrendResponse {
  const calls = callRows(q);
  const placed = calls.filter(c => c.state !== 'not_placed');
  const ds = dayRows(q).filter(d => d.login != null);
  let series: TrendPoint[];
  if (groupBy === 'hour') {
    series = Array.from({ length: 14 }, (_, i) => i + 8).map(h => {
      const cs = placed.filter(c => Math.floor(c.min / 60) === h);
      return { key: String(h), label: fmtHour(h), placed: cs.length, connected: cs.filter(c => c.dur > 0).length, talkMin: Math.round(cs.reduce((s, c) => s + c.dur, 0) / 60), late: 0 };
    });
  } else {
    series = listDays(q.from, q.to).map(k => {
      const cs = placed.filter(c => c.key === k);
      return { key: k, label: fmtDayShort(k), placed: cs.length, connected: cs.filter(c => c.dur > 0).length, talkMin: Math.round(cs.reduce((s, c) => s + c.dur, 0) / 60), late: ds.filter(d => d.key === k && d.lateBy > 0).length };
    });
  }
  const heat = new Map<string, HeatCell>();
  for (const c of placed) {
    const h = Math.floor(c.min / 60); if (h < 8 || h > 21) continue;
    const w = weekdayOf(c.key), id = `${w}|${h}`;
    const cell = heat.get(id) || { weekday: w, hour: h, placed: 0, connected: 0, talkSec: 0 };
    cell.placed++; if (c.dur > 0) { cell.connected++; cell.talkSec += c.dur; }
    heat.set(id, cell);
  }
  const reasons = new Map<string, number>();
  for (const d of ds) if (d.lateBy > 0) reasons.set(d.reason || 'No reason given', (reasons.get(d.reason || 'No reason given') || 0) + 1);
  return {
    groupBy, series, heatmap: [...heat.values()],
    results: {
      connected: calls.filter(c => statusOf(c) === 'connected').length,
      notConnected: calls.filter(c => statusOf(c) === 'not_connected').length,
      notPlaced: calls.filter(c => statusOf(c) === 'not_placed').length,
      unknown: calls.filter(c => statusOf(c) === 'unknown').length,
    },
    lateReasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
  };
}

const toRow = (c: RawCall, reveal: boolean): CallRow => ({
  id: c.id, at: istIso(c.key, c.min), employeeId: c.empId, employeeName: staffById.get(c.empId)?.name || '—',
  phone: reveal ? c.phone : maskPhone(c.phone),
  leadId: c.leadIdx != null && !c.seller ? `lead_${c.leadIdx}` : null, leadName: c.leadIdx != null && !c.seller ? LEADS[c.leadIdx] : null,
  sellerId: c.seller && c.leadIdx != null ? `seller_${c.leadIdx}` : null, sellerName: c.seller && c.leadIdx != null ? LEADS[c.leadIdx] : null,
  source: c.source, durationSec: c.dur, status: statusOf(c) as CallStatus, outcomeRecorded: c.outcome,
});

export function mockCalls(q: CallsQuery): CallsResponse {
  const t = (q.q || '').trim().toLowerCase().replace(/\s+/g, '');
  let list = callRows(q).filter(c => c.state !== 'not_placed')
    .filter(c => !q.status || statusOf(c) === q.status)
    .filter(c => !q.minDuration || c.dur >= q.minDuration)
    .filter(c => !q.maxDuration || (c.dur > 0 && c.dur < q.maxDuration))
    .filter(c => !t || c.phone.includes(t.replace(/\D/g, '') || '§') || (c.leadIdx != null && LEADS[c.leadIdx].toLowerCase().replace(/\s+/g, '').includes(t)));
  const [field, dir] = (q.sort || 'at:desc').split(':');
  const sign = dir === 'asc' ? 1 : -1;
  if (q.groupBy === 'number') {
    const g = new Map<string, RawCall[]>();
    for (const c of list) g.set(c.phone, [...(g.get(c.phone) || []), c]);
    let groups: CallGroupRow[] = [...g].map(([phone, cs]) => {
      const last = cs[cs.length - 1];
      return {
        phone: q.reveal ? phone : maskPhone(phone), leadName: cs.find(c => c.leadIdx != null) ? LEADS[cs.find(c => c.leadIdx != null)!.leadIdx!] : null,
        attempts: cs.length, connected: cs.filter(c => c.dur > 0).length, talkSec: cs.reduce((s, c) => s + c.dur, 0), lastAt: istIso(last.key, last.min),
        employeeNames: [...new Set(cs.map(c => staffById.get(c.empId)?.name || '—'))], calls: [...cs].reverse().map(c => toRow(c, !!q.reveal)),
      };
    });
    const key = (r: CallGroupRow) => (field === 'attempts' ? r.attempts : field === 'connected' ? r.connected : field === 'talk' ? r.talkSec : Date.parse(r.lastAt));
    groups = groups.sort((a, b) => (key(a) - key(b)) * sign);
    return { rows: groups.slice((q.page - 1) * q.limit, q.page * q.limit), total: groups.length, page: q.page, limit: q.limit };
  }
  const key = (c: RawCall) => (field === 'duration' ? c.dur : field === 'employee' ? 0 : Date.parse(istIso(c.key, c.min)));
  list = field === 'employee'
    ? [...list].sort((a, b) => (staffById.get(a.empId)!.name.localeCompare(staffById.get(b.empId)!.name)) * sign)
    : [...list].sort((a, b) => (key(a) - key(b)) * sign);
  return { rows: list.slice((q.page - 1) * q.limit, q.page * q.limit).map(c => toRow(c, !!q.reveal)), total: list.length, page: q.page, limit: q.limit };
}

export function mockGaps(q: ReportQuery): GapsResponse {
  const calls = callRows(q).filter(c => c.state === 'done');
  const byPhone = new Map<string, RawCall[]>();
  for (const c of calls) byPhone.set(c.phone, [...(byPhone.get(c.phone) || []), c]);
  const neverConnected = [...byPhone].filter(([, cs]) => cs.every(c => c.dur === 0)).map(([phone, cs]) => {
    const last = cs[cs.length - 1];
    const lead = cs.find(c => c.leadIdx != null);
    return { phone: maskPhone(phone), leadId: lead ? `lead_${lead.leadIdx}` : null, leadName: lead ? LEADS[lead.leadIdx!] : null, attempts: cs.length, lastAt: istIso(last.key, last.min), employeeId: last.empId, employeeName: staffById.get(last.empId)!.name };
  }).sort((a, b) => b.attempts - a.attempts || b.lastAt.localeCompare(a.lastAt));
  const noOutcome = calls.filter(c => c.dur > 0 && (!c.outcome || c.outcomeLagMin > 120)).slice(-200).reverse().map(c => ({
    callId: c.id, phone: maskPhone(c.phone), leadName: c.leadIdx != null ? LEADS[c.leadIdx] : null, connectedAt: istIso(c.key, c.min), durationSec: c.dur, employeeId: c.empId, employeeName: staffById.get(c.empId)!.name,
  }));
  const ok = new Set(staffIn(q).map(s => s.id));
  const overdue = build().overdue.filter(o => ok.has(o.empId)).map(o => ({
    leadId: `lead_${o.leadIdx}`, leadName: LEADS[o.leadIdx], phone: maskPhone(`+9197${String(4400000 + o.leadIdx * 131).padStart(8, '0')}`), followUpAt: istIso(o.key, o.min), employeeId: o.empId, employeeName: staffById.get(o.empId)!.name,
  }));
  return { neverConnected, noOutcome, overdue };
}

function empRow(s: (typeof STAFF)[number], q: ReportQuery): EmployeeRow {
  const ds = dayRows({ ...q, employeeIds: s.id, team: 'all' }).filter(d => !d.weekend && d.login != null);
  const placed = callRows({ ...q, employeeIds: s.id, team: 'all' }).filter(c => c.state !== 'not_placed');
  const connected = placed.filter(c => c.dur > 0);
  const talk = connected.reduce((a, c) => a + c.dur, 0);
  const first = ds[0];
  const today = build().today;
  const todayRow = build().days.get(`${s.id}|${today}`);
  const nowMin = istMinuteOf(new Date().toISOString());
  const inIdle = todayRow?.idleBlocks.some(([a, b]) => nowMin >= a && nowMin <= b);
  const state = todayRow?.login != null && nowMin <= DAY_END ? (inIdle ? 'idle' : 'online') : 'offline';
  const spark7 = listDays(addDays(q.to, -6), q.to).map(k => build().calls.filter(c => c.empId === s.id && c.key === k && c.state !== 'not_placed').length);
  const lateDays = ds.filter(d => d.lateBy > 0);
  return {
    employeeId: s.id, name: s.name, team: s.team,
    firstLoginAt: first?.login != null ? istIso(first.key, first.login) : null,
    late: lateDays.length > 0, lateByMin: lateDays.length ? Math.round(lateDays.reduce((a, d) => a + d.lateBy, 0) / (daysBetween(q.from, q.to) > 1 ? lateDays.length : 1)) : 0,
    sessions: ds.reduce((a, d) => a + d.sessions, 0), activeSec: ds.reduce((a, d) => a + d.activeSec, 0), idleSec: ds.reduce((a, d) => a + d.idleSec, 0),
    dialled: new Set(placed.map(c => c.phone)).size, placed: placed.length, connected: connected.length,
    connectRate: placed.length ? (connected.length / placed.length) * 100 : null, talkSec: talk, avgCallSec: connected.length ? talk / connected.length : 0,
    leadsUpdated: ds.reduce((a, d) => a + d.leadsUpdated, 0), leadsCreated: ds.reduce((a, d) => a + d.leadsCreated, 0),
    spark7, state, lastHeartbeatAt: todayRow?.lastBeat != null ? istIso(today, todayRow.lastBeat) : null,
  };
}

export function mockEmployees(q: ReportQuery): EmployeeRow[] { return staffIn(q).map(s => empRow(s, q)); }

export function mockEmployee(id: string, q: ReportQuery, date: string): EmployeeDrill {
  const s = staffById.get(id) || STAFF[0];
  const employee = empRow(s, q);
  const d = build().days.get(`${s.id}|${date}`);
  const timeline: TimelineItem[] = [];
  if (d?.login != null) {
    timeline.push({ kind: 'login', at: istIso(date, d.login), label: `Logged in · ${d.device}` });
    for (const [m, sc] of d.screens) timeline.push({ kind: 'page', at: istIso(date, m), label: `Opened ${sc}` });
    for (const [a, b] of d.idleBlocks) timeline.push({ kind: 'idle', at: istIso(date, a), endAt: istIso(date, b), label: `Idle ${b - a} min` });
    for (const c of build().calls.filter(c => c.empId === s.id && c.key === date && c.state !== 'not_placed'))
      timeline.push({ kind: 'call', at: istIso(date, c.min), endAt: istIso(date, c.min + Math.max(1, c.dur / 60)), label: c.leadIdx != null ? LEADS[c.leadIdx] : maskPhone(c.phone), connected: c.dur > 0, durationSec: c.dur });
    if (date !== build().today && d.lastBeat != null) timeline.push({ kind: 'logout', at: istIso(date, d.lastBeat), label: 'Logged out' });
  }
  timeline.sort((a, b) => a.at.localeCompare(b.at));
  const attendance30: AttendanceDay[] = listDays(addDays(q.to, -29), q.to).map(k => {
    const x = build().days.get(`${s.id}|${k}`);
    if (!x || x.weekend) return { date: k, status: 'weekend' };
    if (x.login == null) return { date: k, status: 'absent' };
    return { date: k, status: x.lateBy > 0 ? 'late' : 'on_time', loginAt: istIso(k, x.login), lateByMin: x.lateBy, reason: x.reason };
  });
  const team = mockEmployees({ ...q, employeeIds: '', team: s.team as 'sales' });
  const avg = (f: (r: EmployeeRow) => number) => team.length ? team.reduce((a, r) => a + f(r), 0) / team.length : 0;
  const tp = avg(r => r.placed), tc = avg(r => r.connected);
  return {
    employee, timelineDate: date, timeline, attendance30,
    teamAvg: { placed: tp, connected: tc, talkSec: avg(r => r.talkSec), avgCallSec: avg(r => r.avgCallSec), activeSec: avg(r => r.activeSec), idleSec: avg(r => r.idleSec), connectRate: tp ? (tc / tp) * 100 : null },
  };
}

export function mockMatrix(q: ReportQuery): MatrixResponse {
  const dates = listDays(q.from, q.to);
  const devices = new Map<string, { source: 'app' | 'web'; device: string; count: number }>();
  const reasons = new Map<string, number>();
  const rows = staffIn(q).map(s => {
    const days: AttendanceDay[] = dates.map(k => {
      const x = build().days.get(`${s.id}|${k}`);
      if (!x || x.weekend) return { date: k, status: 'weekend' };
      if (x.login == null || (q.source && q.source !== 'all' && x.source !== q.source)) return { date: k, status: 'absent' };
      const dk = `${x.source}|${x.device}`;
      devices.set(dk, { source: x.source, device: x.device, count: (devices.get(dk)?.count || 0) + 1 });
      if (x.lateBy > 0) reasons.set(x.reason || 'No reason given', (reasons.get(x.reason || 'No reason given') || 0) + 1);
      return { date: k, status: x.lateBy > 0 ? 'late' : 'on_time', loginAt: istIso(k, x.login), lateByMin: x.lateBy, reason: x.reason };
    });
    const present = days.filter(d => d.status === 'on_time' || d.status === 'late');
    const late = present.filter(d => d.status === 'late');
    const mins = present.map(d => istMinuteOf(d.loginAt!));
    const at = (m: number | undefined) => { const i = mins.indexOf(m as number); return i >= 0 ? present[i].loginAt! : null; };
    return {
      employeeId: s.id, name: s.name, team: s.team, days, present: present.length, lateCount: late.length,
      avgLateMin: late.length ? Math.round(late.reduce((a, d) => a + (d.lateByMin || 0), 0) / late.length) : 0,
      earliest: mins.length ? at(Math.min(...mins)) : null, latest: mins.length ? at(Math.max(...mins)) : null,
    };
  });
  return {
    dates, rows,
    reasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    devices: [...devices.values()].sort((a, b) => b.count - a.count),
  };
}

export function mockFlags(q: ReportQuery, threshold = 25): FlagsResponse {
  const flags: SmartFlag[] = [];
  const today = build().today;
  const weekStart = addDays(today, -((weekdayOf(today) + 6) % 7));
  for (const s of staffIn(q)) {
    const calls = callRows({ ...q, employeeIds: s.id, team: 'all' }).filter(c => c.state === 'done');
    const short = calls.filter(c => c.dur > 0 && c.dur < 10);
    if (short.length >= 8) flags.push({ id: `short_${s.id}`, kind: 'short_calls', employeeId: s.id, employeeName: s.name, title: `${short.length} calls under 10 s`, detail: 'Possible dialling without talking.', link: { view: 'calls', status: 'connected', maxDuration: 10 } });
    const conn = calls.filter(c => c.dur > 0);
    const rate = calls.length ? (conn.length / calls.length) * 100 : null;
    if (s.team === 'sales' && rate != null && calls.length >= 15 && rate < threshold) flags.push({ id: `rate_${s.id}`, kind: 'low_connect', employeeId: s.id, employeeName: s.name, title: `Connect rate ${Math.round(rate)}%`, detail: `Below the ${threshold}% threshold over ${calls.length} calls.`, link: { view: 'calls', status: 'not_connected' } });
    const noOut = conn.filter(c => !c.outcome).length;
    if (noOut >= 20) flags.push({ id: `out_${s.id}`, kind: 'no_outcome', employeeId: s.id, employeeName: s.name, title: `${noOut} connected calls without an outcome`, detail: 'Lead status was not updated after talking.', link: { view: 'gaps' } });
    const lateWeek = listDays(weekStart, today).map(k => build().days.get(`${s.id}|${k}`)).filter(d => d && d.lateBy > 0).length;
    if (lateWeek >= 3) flags.push({ id: `late_${s.id}`, kind: 'late_week', employeeId: s.id, employeeName: s.name, title: `Late ${lateWeek} times this week`, detail: 'First login after 10:00 AM.', link: { view: 'attendance' } });
    const td = build().days.get(`${s.id}|${today}`);
    if (td?.login != null && td.idleSec > 45 * 60) flags.push({ id: `idle_${s.id}`, kind: 'idle', employeeId: s.id, employeeName: s.name, title: `Idle ${Math.round(td.idleSec / 60)} min today`, detail: 'More than 45 minutes idle in total.', link: { view: 'employees' } });
    if (td?.login != null && s.team === 'sales') {
      const mins = build().calls.filter(c => c.empId === s.id && c.key === today).map(c => c.min).sort((a, b) => a - b);
      const pts = [Math.max(td.login, OFFICE_START), ...mins, Math.min(td.lastBeat ?? td.login, DAY_END)];
      let gap = 0; for (let i = 1; i < pts.length; i++) gap = Math.max(gap, pts[i] - pts[i - 1]);
      if (gap >= 120) flags.push({ id: `gap_${s.id}`, kind: 'no_calls', employeeId: s.id, employeeName: s.name, title: `No calls for ${Math.floor(gap / 60)}h ${gap % 60}m`, detail: 'Logged in during work time without placing a call.', link: { view: 'employees' } });
    }
  }
  const order: Record<string, number> = { short_calls: 0, no_calls: 1, low_connect: 2, no_outcome: 3, late_week: 4, idle: 5 };
  return { flags: flags.sort((a, b) => order[a.kind] - order[b.kind]), connectRateThreshold: threshold };
}

export const MOCK_TODAY = () => build().today;

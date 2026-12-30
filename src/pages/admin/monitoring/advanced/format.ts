/* Small formatters shared by the Advanced reports (IST, 12-hour). */

export const IST_OFFSET_MS = 5.5 * 3600000;

/** YYYY-MM-DD for a Date in India time. */
export const istKey = (d: Date = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const addDays = (key: string, by: number) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1;
export const listDays = (from: string, to: string) => {
  const out: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
};
/** 0 = Sunday, for a YYYY-MM-DD key. */
export const weekdayOf = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDay();
/** ISO timestamp for a minute of the day in India time. */
export const istIso = (key: string, minuteOfDay: number) => new Date(Date.parse(`${key}T00:00:00+05:30`) + minuteOfDay * 60000).toISOString();
/** Minutes since 00:00 India time. */
export const istMinuteOf = (iso: string) => {
  const d = new Date(Date.parse(iso) + IST_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
};

export const fmtTime12 = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase() : '—';
export const fmtDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).replace(/am|pm/, m => m.toUpperCase()) : '—';
export const fmtDayShort = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const fmtDayLong = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const fmtMinute12 = (min: number | null | undefined) => {
  if (min == null || !Number.isFinite(min)) return '—';
  const h = Math.floor(min / 60) % 24, m = Math.round(min % 60);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export const fmtHour = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`;

/** "2h 05m", "14m", "45s". */
export const fmtHm = (sec: number | null | undefined) => {
  if (sec == null || !Number.isFinite(sec)) return '—';
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
};
/** Call length: "3:28", "0:00", "1:02:10". */
export const fmtCallLen = (sec: number) => {
  const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
export const fmtLateBy = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
export const fmtNum = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('en-IN'));
export const fmtPct = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n * 10) / 10}%`);

/** +91 98XXX X4321: keeps the first 2 and last 4 digits. */
export const maskPhone = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  const local = d.length > 10 ? d.slice(-10) : d;
  const cc = d.length > 10 ? `+${d.slice(0, d.length - 10)} ` : '';
  if (local.length < 6) return raw;
  return `${cc}${local.slice(0, 2)}XXX X${local.slice(-4)}`;
};
export const prettyPhone = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  const local = d.length > 10 ? d.slice(-10) : d;
  const cc = d.length > 10 ? `+${d.slice(0, d.length - 10)} ` : '';
  return local.length === 10 ? `${cc}${local.slice(0, 5)} ${local.slice(5)}` : raw;
};

export const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
export const teamLabel = (t: string) => (t === 'sales' ? 'Sales' : t === 'operations' ? 'Operations' : t === 'kam' ? 'KAM' : t || '—');

/** % change; null when there is nothing to compare with. */
export const delta = (cur: number | null | undefined, prev: number | null | undefined) =>
  cur == null || prev == null || prev === 0 ? null : ((cur - prev) / Math.abs(prev)) * 100;

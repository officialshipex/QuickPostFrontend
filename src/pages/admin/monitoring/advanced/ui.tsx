import { useId, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Info, RefreshCw, AlertTriangle, Inbox } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer } from 'recharts';
import { initials } from './format';
import { C, focusRing } from './theme';

/* Shared building blocks for Advanced reports. Palette: green #00A86B, text #0F172A / #64748B,
   borders #E2E8F0, warning #EA580C on #FFF7ED, grey for negative states. No red, no purple. */

export function Card({ title, hint, right, children, className = '', bodyClass = 'p-4' }: { title?: ReactNode; hint?: string; right?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`bg-white rounded-2xl border border-[#E2E8F0] ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2">
          <div className="min-w-0">
            {title && <h3 className="text-[14px] font-bold text-[#0F172A] flex items-center gap-1.5">{title}{hint && <InfoTip text={hint} />}</h3>}
          </div>
          {right}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function InfoTip({ text }: { text: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button type="button" aria-describedby={id} aria-label="What this means" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} className={`text-[#94A3B8] hover:text-[#64748B] rounded-full ${focusRing}`}>
        <Info className="w-3.5 h-3.5" />
      </button>
      <span id={id} role="tooltip" className={`pointer-events-none absolute z-50 left-1/2 -translate-x-1/2 top-full mt-1.5 w-[220px] rounded-xl bg-[#0F172A] text-white text-[11.5px] font-medium leading-snug px-3 py-2 shadow-lg transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`}>{text}</span>
    </span>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block rounded-lg bg-[#EEF2F6] animate-pulse ${className}`} />;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center text-center gap-2 py-10 px-4">
      <span className="w-11 h-11 rounded-full bg-[#FFF7ED] text-[#EA580C] flex items-center justify-center"><AlertTriangle className="w-5 h-5" /></span>
      <p className="text-[13.5px] font-semibold text-[#0F172A]">Could not load this report</p>
      <p className="text-[12.5px] text-[#64748B] max-w-[420px]">{message}</p>
      <button onClick={onRetry} className={`mt-1 inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#0F172A] hover:border-[#00A86B] hover:text-[#00A86B] ${focusRing}`}>
        <RefreshCw className="w-3.5 h-3.5" /> Retry
      </button>
    </div>
  );
}

export function EmptyState({ title, hint, icon: Icon = Inbox }: { title: string; hint: string; icon?: typeof Inbox }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-1.5 py-10 px-4">
      <span className="relative w-16 h-16 mb-1">
        <span className="absolute inset-0 rounded-2xl bg-[#E6F9F2] rotate-6" />
        <span className="absolute inset-0 rounded-2xl bg-white border border-[#B9EFDB] flex items-center justify-center -rotate-3 shadow-sm">
          <Icon className="w-7 h-7 text-[#00A86B]" />
        </span>
      </span>
      <p className="text-[13.5px] font-semibold text-[#0F172A]">{title}</p>
      <p className="text-[12.5px] text-[#64748B] max-w-[360px]">{hint}</p>
    </div>
  );
}

/** ▲ 12% / ▼ 4%. `goodWhenUp=false` for things like Late or Idle. Grey for worse, never red. */
export function Delta({ value, goodWhenUp = true }: { value: number | null; goodWhenUp?: boolean }) {
  if (value == null || !Number.isFinite(value)) return <span className="text-[11px] text-[#94A3B8]">no prior data</span>;
  const up = value > 0, flat = Math.abs(value) < 0.5;
  const good = flat ? null : up === goodWhenUp;
  const cls = good == null ? 'text-[#64748B] bg-[#F1F5F9]' : good ? 'text-[#00875A] bg-[#E6F9F2]' : 'text-[#475569] bg-[#F1F5F9]';
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${cls}`}
      aria-label={`${flat ? 'No change' : up ? 'Up' : 'Down'} ${Math.abs(Math.round(value))}% against the previous period`}>
      {flat ? '±' : up ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}{Math.abs(Math.round(value))}%
    </span>
  );
}

export function Sparkline({ data, color = C.green, width = 72, height = 24 }: { data: number[]; color?: string; width?: number; height?: number }) {
  if (!data.length) return <span style={{ width, height }} className="inline-block" />;
  const pts = data.map((v, i) => ({ i, v }));
  return (
    <span style={{ width, height }} className="inline-block" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={pts} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.75} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </span>
  );
}

const AVATAR_TONES = ['bg-[#E6F9F2] text-[#00875A]', 'bg-[#F1F5F9] text-[#334155]', 'bg-[#FFF7ED] text-[#C2410C]', 'bg-[#ECFDF5] text-[#047857]'];
export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span style={{ width: size, height: size, fontSize: Math.max(9, size * 0.38) }}
      className={`rounded-full font-bold flex items-center justify-center shrink-0 ${AVATAR_TONES[h % AVATAR_TONES.length]}`} aria-hidden>
      {initials(name)}
    </span>
  );
}

/** Clickable number (drill-down). Keyboard reachable, underlined on hover/focus. */
export function DrillNum({ children, onClick, label, className = '' }: { children: ReactNode; onClick?: () => void; label: string; className?: string }) {
  if (!onClick) return <span className={className}>{children}</span>;
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={`tabular-nums underline-offset-4 decoration-[#00A86B]/40 hover:underline hover:text-[#00875A] rounded ${focusRing} ${className}`}>
      {children}
    </button>
  );
}

export type SortDir = 'asc' | 'desc';
export function SortTh({ label, field, sort, onSort, icon: Icon, className = '', align = 'left' }: {
  label: string; field?: string; sort?: { field: string; dir: SortDir }; onSort?: (f: string) => void; icon?: typeof Info; className?: string; align?: 'left' | 'right' | 'center';
}) {
  const active = field && sort?.field === field;
  const aria = active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const inner = (
    <span className={`inline-flex items-center gap-1.5 ${align === 'right' ? 'flex-row-reverse' : ''}`}>
      {Icon && <Icon className="w-3.5 h-3.5 text-[#64748B]" />}
      <span>{label}</span>
      {field && (active ? (sort!.dir === 'asc' ? <ArrowUp className="w-3 h-3 text-[#00A86B]" /> : <ArrowDown className="w-3 h-3 text-[#00A86B]" />) : <ArrowUpDown className="w-3 h-3 text-[#CBD5E1]" />)}
    </span>
  );
  return (
    <th scope="col" aria-sort={field ? aria : undefined} className={`py-2.5 px-3 font-medium whitespace-nowrap ${align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'} ${className}`}>
      {field && onSort ? <button type="button" onClick={() => onSort(field)} className={`rounded ${focusRing} hover:text-[#0F172A]`}>{inner}</button> : inner}
    </th>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex items-center gap-0.5 h-9 p-1 rounded-full bg-[#F1F5F9]">
      {options.map(o => (
        <button key={o.id} role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={`h-full px-3 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors ${focusRing} ${value === o.id ? 'bg-white shadow-sm text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className={`inline-flex items-center gap-2 text-[12.5px] font-semibold select-none ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer text-[#0F172A]'}`}>
      <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full transition-colors ${focusRing} ${checked ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
        <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </button>
      {label}
    </label>
  );
}

export function Pager({ page, total, limit, onPage }: { page: number; total: number; limit: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  const from = total ? (page - 1) * limit + 1 : 0, to = Math.min(total, page * limit);
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-[#F1F5F9] text-[12px] text-[#64748B]">
      <span className="tabular-nums">{from.toLocaleString('en-IN')}–{to.toLocaleString('en-IN')} of {total.toLocaleString('en-IN')}</span>
      <span className="flex items-center gap-1">
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} className={`h-8 px-3 rounded-full border border-[#E2E8F0] font-semibold disabled:opacity-40 hover:border-[#00A86B] ${focusRing}`}>Previous</button>
        <span className="px-2 tabular-nums">Page {page} of {pages}</span>
        <button disabled={page >= pages} onClick={() => onPage(page + 1)} className={`h-8 px-3 rounded-full border border-[#E2E8F0] font-semibold disabled:opacity-40 hover:border-[#00A86B] ${focusRing}`}>Next</button>
      </span>
    </nav>
  );
}

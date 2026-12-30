import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, Search, Users, X } from 'lucide-react';
import type { ReportFilters, StaffOption } from './types';
import { MAX_RANGE_DAYS, PRESETS } from './hooks';
import { addDays, daysBetween, fmtDayShort, teamLabel } from './format';
import { Avatar, Segmented, Toggle } from './ui';
import { focusRing } from './theme';

type Patch = (p: Record<string, string | number | boolean | null | undefined>) => void;

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, close]);
  return ref;
}

const pill = `h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full border bg-white text-[12.5px] font-semibold whitespace-nowrap transition-colors ${focusRing}`;

function DateRange({ f, patch, today }: { f: ReportFilters; patch: Patch; today: string }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(f.from);
  const [to, setTo] = useState(f.to);
  const ref = useOutside(open, () => setOpen(false));
  const span = from && to ? daysBetween(from, to) : 0;
  const invalid = !from || !to || from > to || span > MAX_RANGE_DAYS;
  const label = f.preset === 'custom' ? `${fmtDayShort(f.from)} – ${fmtDayShort(f.to)}` : PRESETS.find(p => p.id === f.preset)?.label;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => { if (!open) { setFrom(f.from); setTo(f.to); } setOpen(o => !o); }} aria-haspopup="dialog" aria-expanded={open} className={`${pill} border-[#E2E8F0] text-[#0F172A] hover:border-[#00A86B]`}>
        <CalendarDays className="w-3.5 h-3.5 text-[#00A86B]" />{label}
        {f.preset !== 'today' && f.preset !== 'yesterday' && f.preset !== 'custom' && <span className="text-[#94A3B8] font-medium">· {fmtDayShort(f.from)} – {fmtDayShort(f.to)}</span>}
        <ChevronDown className="w-3.5 h-3.5 text-[#94A3B8]" />
      </button>
      {open && (
        <div role="dialog" aria-label="Date range" className="absolute z-40 mt-2 left-0 w-[300px] rounded-2xl border border-[#E2E8F0] bg-white shadow-xl p-2">
          <div className="grid grid-cols-2 gap-1">
            {PRESETS.filter(p => p.id !== 'custom').map(p => (
              <button key={p.id} onClick={() => { patch({ r_range: p.id, r_from: null, r_to: null }); setOpen(false); }}
                className={`h-9 px-3 rounded-full text-left text-[12.5px] font-semibold flex items-center justify-between ${focusRing} ${f.preset === p.id ? 'bg-[#E6F9F2] text-[#00875A]' : 'text-[#0F172A] hover:bg-[#F8FAFC]'}`}>
                {p.label}{f.preset === p.id && <Check className="w-3.5 h-3.5" />}
              </button>
            ))}
          </div>
          <div className="mt-2 pt-2 border-t border-[#F1F5F9] px-1">
            <p className="text-[11.5px] font-semibold text-[#64748B] mb-1.5">Custom range (up to {MAX_RANGE_DAYS} days)</p>
            <div className="flex items-center gap-1.5">
              <input type="date" aria-label="From" value={from} max={to || today} min={to ? addDays(to, -(MAX_RANGE_DAYS - 1)) : undefined} onChange={e => setFrom(e.target.value)}
                className={`flex-1 min-w-0 h-9 px-3 rounded-full border border-[#E2E8F0] text-[12px] ${focusRing}`} />
              <span className="text-[#94A3B8] text-[12px]">to</span>
              <input type="date" aria-label="To" value={to} min={from} max={today} onChange={e => setTo(e.target.value)}
                className={`flex-1 min-w-0 h-9 px-3 rounded-full border border-[#E2E8F0] text-[12px] ${focusRing}`} />
            </div>
            {span > MAX_RANGE_DAYS && <p className="mt-1.5 text-[11.5px] text-[#EA580C]">Pick {MAX_RANGE_DAYS} days or fewer ({span} selected).</p>}
            <button disabled={invalid} onClick={() => { patch({ r_range: 'custom', r_from: from, r_to: to }); setOpen(false); }}
              className={`mt-2 w-full h-9 rounded-full bg-[#00A86B] text-white text-[12.5px] font-semibold disabled:opacity-40 hover:bg-[#00875A] ${focusRing}`}>
              Apply{!invalid && span ? ` · ${span} day${span === 1 ? '' : 's'}` : ''}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function EmployeePicker({ staff, selected, onChange }: { staff: StaffOption[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useOutside(open, () => setOpen(false));
  const shown = useMemo(() => { const t = q.trim().toLowerCase(); return staff.filter(s => !t || s.name.toLowerCase().includes(t)); }, [staff, q]);
  const sel = new Set(selected);
  const label = !selected.length ? 'All employees' : selected.length === 1 ? (staff.find(s => s.id === selected[0])?.name || '1 employee') : `${selected.length} employees`;
  const toggle = (id: string) => onChange(sel.has(id) ? selected.filter(x => x !== id) : [...selected, id]);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}
        className={`${pill} ${selected.length ? 'border-[#00A86B] text-[#00875A] bg-[#F7FEFC]' : 'border-[#E2E8F0] text-[#0F172A]'} hover:border-[#00A86B]`}>
        <Users className="w-3.5 h-3.5" />{label}<ChevronDown className="w-3.5 h-3.5 text-[#94A3B8]" />
      </button>
      {open && (
        <div className="absolute z-40 mt-2 left-0 w-[280px] rounded-2xl border border-[#E2E8F0] bg-white shadow-xl overflow-hidden">
          <div className="p-2 border-b border-[#F1F5F9]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search employee" aria-label="Search employee"
                className="w-full h-9 pl-8 pr-3 rounded-full border border-[#E2E8F0] text-[12.5px] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10" />
            </div>
          </div>
          <ul role="listbox" aria-multiselectable="true" aria-label="Employees" className="max-h-[280px] overflow-y-auto py-1">
            {shown.map(s => (
              <li key={s.id} role="option" aria-selected={sel.has(s.id)}>
                <button onClick={() => toggle(s.id)} className={`w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F8FAFC] ${focusRing}`}>
                  <span className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 ${sel.has(s.id) ? 'bg-[#00A86B] border-[#00A86B]' : 'border-[#CBD5E1]'}`}>
                    {sel.has(s.id) && <Check className="w-3 h-3 text-white" />}
                  </span>
                  <Avatar name={s.name} size={26} />
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-semibold text-[#0F172A] truncate">{s.name}</span>
                    <span className="block text-[11px] text-[#94A3B8]">{teamLabel(s.team)}</span>
                  </span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="px-3 py-4 text-center text-[12px] text-[#94A3B8]">No employee matches “{q}”.</li>}
          </ul>
          <div className="flex items-center justify-between px-3 py-2 border-t border-[#F1F5F9] text-[12px]">
            <button onClick={() => onChange([])} className={`font-semibold text-[#64748B] hover:text-[#0F172A] rounded ${focusRing}`}>Clear</button>
            <button onClick={() => setOpen(false)} className={`h-8 px-4 rounded-full bg-[#00A86B] text-white font-semibold hover:bg-[#00875A] ${focusRing}`}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function FilterBar({ f, patch, reset, dirty, staff, today, ownerOnlyTeams }: {
  f: ReportFilters; patch: Patch; reset: () => void; dirty: boolean; staff: StaffOption[]; today: string; ownerOnlyTeams?: boolean;
}) {
  const visibleStaff = f.team === 'all' ? staff : staff.filter(s => s.team === f.team);
  return (
    <div className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E2E8F0] px-3 md:px-6 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <DateRange f={f} patch={patch} today={today} />
        <EmployeePicker staff={visibleStaff} selected={f.employeeIds} onChange={ids => patch({ r_emp: ids.join(',') })} />
        {!ownerOnlyTeams && (
          <Segmented label="Team" value={f.team} onChange={v => patch({ r_team: v === 'all' ? null : v, r_emp: null })}
            options={[{ id: 'all', label: 'All teams' }, { id: 'sales', label: 'Sales' }, { id: 'operations', label: 'Operations' }, { id: 'kam', label: 'KAM' }]} />
        )}
        <Segmented label="Source" value={f.source} onChange={v => patch({ r_src: v === 'all' ? null : v })}
          options={[{ id: 'all', label: 'App + Web' }, { id: 'app', label: 'App' }, { id: 'web', label: 'Web' }]} />
        <span className="hidden md:inline-block w-px h-6 bg-[#E2E8F0] mx-1" />
        <Toggle checked={f.compare} onChange={v => patch({ r_cmp: v })} label="Compare with previous period" />
        {dirty && (
          <button onClick={reset} className={`ml-auto inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#64748B] hover:text-[#0F172A] rounded ${focusRing}`}>
            <X className="w-3.5 h-3.5" /> Reset
          </button>
        )}
      </div>
    </div>
  );
}

import { appConfirm } from '../ui/AppDialog';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarOff, Loader2, Plus, Trash2, X } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

/* COD → Bank holidays (admin). On a bank holiday no COD remittance is generated; what is due goes out on the
   seller's next remittance day. Sundays, 2nd/4th Saturdays and 26 Jan / 15 Aug / 2 Oct / 25 Dec are built in;
   festival holidays (their dates change every year) are added here. Backend: /cod/bank-holidays (COD/bankHolidays.js),
   kept per company. */

type Holiday = { _id?: string; date: string; name: string; builtIn: boolean };

const fmt = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function BankHolidaysModal({ onClose }: { onClose: () => void }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [list, setList] = useState<Holiday[]>([]);
  const [rules, setRules] = useState<string[]>([]);
  const [today, setToday] = useState<{ holiday: boolean; name: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (y: number) => {
    setLoading(true); setError('');
    try {
      const res = await apiClient.get('/cod/bank-holidays', { params: { year: y } });
      setList(res.data?.holidays || []); setRules(res.data?.rules || []); setToday(res.data?.today || null);
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setError(e?.response?.data?.message || 'Could not load bank holidays.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(year); }, [year, load]);

  const add = async () => {
    if (!date || name.trim().length < 2 || saving) return;
    setSaving(true); setError('');
    try {
      await apiClient.post('/cod/bank-holidays', { date, name: name.trim() });
      setDate(''); setName('');
      const y = Number(date.slice(0, 4));
      if (y !== year) setYear(y); else await load(year);
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setError(e?.response?.data?.message || 'Could not save the holiday.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (h: Holiday) => {
    if (!h._id || !await appConfirm(`Remove ${h.name} (${fmt(h.date)})? COD will be remitted on that day if it is a remittance day.`)) return;
    try { await apiClient.delete(`/cod/bank-holidays/${h._id}`); await load(year); }
    catch (e: any) { setError(e?.response?.data?.message || 'Could not remove the holiday.'); } // eslint-disable-line @typescript-eslint/no-explicit-any
  };

  return createPortal(
    <div className="fixed inset-0 z-[600] flex items-end md:items-center justify-center md:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white w-full md:max-w-lg rounded-t-2xl md:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0] shrink-0">
          <div>
            <h3 className="text-[15px] font-bold text-[#0F172A] flex items-center gap-2"><CalendarOff className="w-4 h-4 text-[#00A86B]" />Bank Holidays</h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">No COD remittance is generated on these days; it goes out on the next remittance day.</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:bg-[#F8FAFC] shrink-0"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-5 py-4 overflow-y-auto min-h-0 flex flex-col gap-3">
          {today?.holiday && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] text-amber-800">Today is a bank holiday ({today.name}): no remittance is generated today.</div>
          )}

          <div className="rounded-xl border border-[#E2E8F0] p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-2">Add a holiday</div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input type="date" value={date} onChange={e => setDate(e.target.value)}
                className="h-9 px-3 rounded-lg border border-[#E2E8F0] text-[13px] focus:outline-none focus:border-[#00A86B]" />
              <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Diwali" maxLength={80}
                onKeyDown={e => { if (e.key === 'Enter') add(); }}
                className="flex-1 h-9 px-3 rounded-lg border border-[#E2E8F0] text-[13px] focus:outline-none focus:border-[#00A86B]" />
              <button onClick={add} disabled={!date || name.trim().length < 2 || saving}
                className="h-9 px-3 rounded-lg bg-[#00A86B] text-white text-[12.5px] font-semibold flex items-center justify-center gap-1 disabled:opacity-50">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}Add
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Holidays in</div>
            <select value={year} onChange={e => setYear(Number(e.target.value))} className="h-8 px-2 rounded-lg border border-[#E2E8F0] text-[12.5px]">
              {[thisYear - 1, thisYear, thisYear + 1].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          {rules.length > 0 && <p className="text-[11.5px] text-[#64748B]">Always: {rules.join(' · ')}.</p>}
          {error && <p className="text-[12px] text-red-600">{error}</p>}
          {loading ? (
            <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 text-[#00A86B] animate-spin" /></div>
          ) : (
            <div className="rounded-xl border border-[#E2E8F0] divide-y divide-[#F1F5F9]">
              {list.length === 0 && <p className="px-3 py-4 text-[12.5px] text-[#94A3B8] text-center">No holidays added for {year}.</p>}
              {list.map(h => (
                <div key={h.date} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[#0F172A] truncate">{h.name}</div>
                    <div className="text-[11.5px] text-[#64748B]">{fmt(h.date)}</div>
                  </div>
                  {h.builtIn
                    ? <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#64748B] shrink-0">Built in</span>
                    : <button onClick={() => remove(h)} title="Remove" className="w-7 h-7 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-red-600 hover:bg-red-50 shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

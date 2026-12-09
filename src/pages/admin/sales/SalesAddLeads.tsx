import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle, ArrowLeft, Check, CheckCircle2, ClipboardPaste, Download, FileSpreadsheet, Maximize2, Minimize2,
  Plus, ShieldCheck, Trash2, UserPlus, UserRoundCheck, Users, X,
} from 'lucide-react';
import { salesApiClient, apiError } from '../../../services/salesApi';

/* Add leads (sales person).
   Compact: a short form, phone number required, a few rows at a time.
   Expanded: the same window grows into a spreadsheet: arrow keys / Enter move between cells, paste a block straight
   from Excel or Google Sheets, invalid and duplicate numbers are flagged as you type.
   Draft: what is typed is saved on the server as a draft (GET / PUT /sales/leads/draft) — the sheet can be filled
   during the day, closed, and finished later or on another device.
   Submit: POST /sales/leads/bulk (backend sales/salesLeadsBulk.js) — replaces the daily Excel sent to the admin for
   "Link existing sellers". A number that is a registered seller is linked to the sales person (one who is with
   another sales person goes to the admin to approve); any other number is saved as their lead. The report shows
   where each number stands: not signed up / signed up / KYC done / registered, and what happened to the link. */

export interface LeadInput { phone: string; name?: string; business?: string; city?: string; source?: string; notes?: string }
export type LeadResultStatus = 'added' | 'signed_up' | 'kyc_done' | 'registered' | 'duplicate' | 'invalid';
/** A registered seller: linked to you now · already yours · with another sales person, sent to the admin */
export type LeadLink = 'linked' | 'yours' | 'pending_admin';
export interface LeadResult { phone: string; name?: string; status: LeadResultStatus; link?: LeadLink; sellerName?: string; message?: string }
const LINK_META: Record<LeadLink, { label: string; cls: string }> = {
  linked: { label: 'Linked to you', cls: 'bg-[#ECFDF5] text-[#047857]' },
  yours: { label: 'Already yours', cls: 'bg-[#F1F5F9] text-[#475569]' },
  pending_admin: { label: 'Sent to admin', cls: 'bg-amber-50 text-amber-700' },
};

const SOURCES = ['Cold call', 'Referral', 'Event', 'Social media', 'Walk-in', 'Website', 'Other'];

type Col = { key: keyof LeadInput; label: string; width: string; placeholder: string; required?: boolean; list?: string[] };
const COLS: Col[] = [
  { key: 'phone', label: 'Phone number', width: 'w-[170px]', placeholder: '98765 43210', required: true },
  { key: 'name', label: 'Contact name', width: 'w-[180px]', placeholder: 'Rahul Sharma' },
  { key: 'business', label: 'Business name', width: 'w-[200px]', placeholder: 'Sharma Traders' },
  { key: 'city', label: 'City', width: 'w-[140px]', placeholder: 'Jaipur' },
  { key: 'source', label: 'Source', width: 'w-[150px]', placeholder: 'Cold call', list: SOURCES },
  { key: 'notes', label: 'Notes', width: 'min-w-[240px] flex-1', placeholder: 'Ships ~200 orders / month' },
];
const COMPACT_COLS = COLS.slice(0, 3);

type Row = LeadInput & { id: number };
let rid = 0;
const blank = (): Row => ({ id: ++rid, phone: '', name: '', business: '', city: '', source: '', notes: '' });

/** 10-digit Indian mobile from whatever was typed / pasted (+91, 0, spaces, dashes) */
export const normPhone = (v: string) => {
  const d = (v || '').replace(/\D/g, '');
  return d.length > 10 ? d.slice(-10) : d;
};
const validPhone = (p: string) => /^[6-9]\d{9}$/.test(p);
const fmtPhone = (p: string) => (p.length === 10 ? `${p.slice(0, 5)} ${p.slice(5)}` : p);
const isEmpty = (r: Row) => !COLS.some(c => String(r[c.key] || '').trim());

type RowState = 'empty' | 'ok' | 'invalid' | 'duplicate';

/* ── submit + draft ─────────────────────────────────────────────────────────────────────────────── */

async function submitLeads(leads: LeadInput[]): Promise<{ results: LeadResult[]; sample: boolean }> {
  try {
    const r = await salesApiClient.post<{ results: LeadResult[] }>('/leads/bulk', { leads });
    return { results: r.data?.results || [], sample: false };
  } catch (e) {
    throw new Error(apiError(e, "Couldn't submit these leads. Your rows are still saved as a draft."), { cause: e });
  }
}

const DRAFT_KEYS: (keyof LeadInput)[] = ['phone', 'name', 'business', 'city', 'source', 'notes'];
const draftRows = (rows: Row[]) => rows.filter(r => !isEmpty(r)).map(r => Object.fromEntries(DRAFT_KEYS.map(k => [k, String(r[k] || '')])) as unknown as LeadInput);
const timeOf = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }) : '');
type DraftState = { state: 'loading' | 'idle' | 'saving' | 'saved' | 'error'; at?: string | null; restored?: number };

/* ── dialog ─────────────────────────────────────────────────────────────────────────────────────── */

export function AddLeadsDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved?: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => [blank(), blank(), blank()]);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<{ results: LeadResult[]; sample: boolean; skipped: number } | null>(null);
  const [showIssues, setShowIssues] = useState(false);
  const cells = useRef(new Map<string, HTMLInputElement>());
  // the server draft: loaded when the sheet opens, saved a moment after each change
  const [draft, setDraft] = useState<DraftState>({ state: 'loading' });
  const draftReady = useRef(false); // nothing is saved before the draft is loaded (it would overwrite it)
  const lastSent = useRef('');      // what the server already has

  /* reset when reopened, then bring back the draft */
  useEffect(() => {
    if (!open) return;
    setRows([blank(), blank(), blank()]); setExpanded(false); setSaving(false); setError(''); setReport(null); setShowIssues(false);
    setDraft({ state: 'loading' });
    draftReady.current = false;
    let alive = true;
    salesApiClient.get<{ rows: LeadInput[]; updatedAt: string | null }>('/leads/draft')
      .then(r => {
        if (!alive) return;
        const saved = (r.data?.rows || []).map(s => ({ ...blank(), ...s }));
        lastSent.current = JSON.stringify(draftRows(saved));
        // anything typed while it was loading is kept after the saved rows
        if (saved.length) setRows(rs => [...saved, ...rs.filter(x => !isEmpty(x)), blank()]);
        setDraft({ state: 'idle', at: r.data?.updatedAt, restored: saved.length });
      })
      .catch(() => { if (alive) setDraft({ state: 'idle' }); })
      .finally(() => { if (alive) draftReady.current = true; });
    return () => { alive = false; };
  }, [open]);

  const saveDraft = useCallback((list: Row[]) => {
    const payload = JSON.stringify(draftRows(list));
    if (payload === lastSent.current) return Promise.resolve();
    setDraft(d => ({ ...d, state: 'saving' }));
    return salesApiClient.put<{ updatedAt: string }>('/leads/draft', { rows: JSON.parse(payload) })
      .then(r => { lastSent.current = payload; setDraft({ state: 'saved', at: r.data?.updatedAt }); })
      .catch(() => setDraft(d => ({ ...d, state: 'error' })));
  }, []);

  /* autosave a moment after typing stops */
  useEffect(() => {
    if (!open || report || !draftReady.current) return;
    const t = setTimeout(() => { saveDraft(rows); }, 1200);
    return () => clearTimeout(t);
  }, [rows, open, report, saveDraft]);

  // closing never loses the last few seconds of typing
  const close = useCallback(() => {
    if (draftReady.current && !report) saveDraft(rows);
    onClose();
  }, [rows, report, saveDraft, onClose]);

  /* Esc closes (shrinks first when expanded); page doesn't scroll behind */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) { if (expanded && !report) setExpanded(false); else close(); } };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, expanded, report, saving, close]);

  /* row checks: phone validity and duplicates inside this batch */
  const states = useMemo(() => {
    const seen = new Map<string, number>();
    rows.forEach(r => { const p = normPhone(r.phone); if (validPhone(p)) seen.set(p, (seen.get(p) || 0) + 1); });
    return rows.map<RowState>(r => {
      if (isEmpty(r)) return 'empty';
      const p = normPhone(r.phone);
      if (!validPhone(p)) return 'invalid';
      return (seen.get(p) || 0) > 1 ? 'duplicate' : 'ok';
    });
  }, [rows]);
  const counts = useMemo(() => ({
    ok: states.filter(s => s === 'ok').length,
    invalid: states.filter(s => s === 'invalid').length,
    duplicate: states.filter(s => s === 'duplicate').length,
  }), [states]);

  const setCell = (id: number, key: keyof LeadInput, value: string) =>
    setRows(rs => {
      const next = rs.map(r => (r.id === id ? { ...r, [key]: value } : r));
      // always keep one empty row at the end to type into
      if (!isEmpty(next[next.length - 1])) next.push(blank());
      return next;
    });

  const focus = (r: number, c: number) => requestAnimationFrame(() => {
    const el = cells.current.get(`${r}:${c}`); el?.focus(); el?.select();
  });

  const cols = expanded ? COLS : COMPACT_COLS;

  const onCellKey = (e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    const last = rows.length - 1;
    if (e.key === 'Enter' || (e.key === 'ArrowDown' && !e.altKey)) {
      e.preventDefault();
      if (r === last) setRows(rs => [...rs, blank()]);
      focus(r + 1, c);
    } else if (e.key === 'ArrowUp') { e.preventDefault(); if (r > 0) focus(r - 1, c); }
    else if (e.key === 'ArrowRight' && expanded) {
      const el = e.currentTarget; if (el.selectionStart === el.value.length && c < cols.length - 1) { e.preventDefault(); focus(r, c + 1); }
    } else if (e.key === 'ArrowLeft' && expanded) {
      const el = e.currentTarget; if (el.selectionStart === 0 && c > 0) { e.preventDefault(); focus(r, c - 1); }
    }
  };

  /* paste a block from a spreadsheet: tab-separated columns, one line per row, filled from the focused cell */
  const onCellPaste = (e: React.ClipboardEvent<HTMLInputElement>, r: number, c: number) => {
    const text = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(text.trim())) return; // a single value: let the input handle it
    e.preventDefault();
    const matrix = text.replace(/\r/g, '').split('\n').filter((l, i, a) => l.trim() || i < a.length - 1).map(l => l.split('\t'));
    if (!expanded && matrix.some(m => m.length > COMPACT_COLS.length - c)) setExpanded(true); // wide paste: open the sheet
    setRows(rs => {
      const next = [...rs];
      matrix.forEach((vals, i) => {
        const at = r + i;
        while (next.length <= at) next.push(blank());
        const row = { ...next[at] };
        vals.forEach((v, j) => { const col = COLS[c + j]; if (col) (row[col.key] as string) = v.trim(); });
        next[at] = row;
      });
      if (!isEmpty(next[next.length - 1])) next.push(blank());
      return next;
    });
  };

  const removeRow = (id: number) => setRows(rs => { const next = rs.filter(r => r.id !== id); return next.length ? next : [blank()]; });
  const addRows = (k: number) => setRows(rs => [...rs, ...Array.from({ length: k }, blank)]);
  const clearAll = () => setRows([blank(), blank(), blank()]);

  const save = async () => {
    setError('');
    if (counts.invalid || counts.duplicate) { setShowIssues(true); setError(`Fix ${counts.invalid + counts.duplicate} highlighted row${counts.invalid + counts.duplicate === 1 ? '' : 's'} first, or remove them.`); return; }
    const leads: LeadInput[] = rows.filter((_, i) => states[i] === 'ok').map(r => ({
      phone: normPhone(r.phone), name: r.name?.trim() || undefined, business: r.business?.trim() || undefined,
      city: r.city?.trim() || undefined, source: r.source?.trim() || undefined, notes: r.notes?.trim() || undefined,
    }));
    if (!leads.length) { setError('Add at least one phone number.'); focus(0, 0); return; }
    setSaving(true);
    try {
      const res = await submitLeads(leads);
      lastSent.current = '[]'; // the server emptied the draft
      setDraft({ state: 'idle' });
      setReport({ ...res, skipped: 0 });
      setExpanded(true);
      onSaved?.();
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setError(e?.message || "Couldn't save these leads.");
    } finally { setSaving(false); }
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="add-leads" className={`fixed inset-0 z-[1000] flex ${expanded ? 'items-stretch justify-stretch p-0 md:p-4' : 'items-end md:items-center justify-center p-0 md:p-6'}`}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <div className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]" onClick={() => !saving && close()} />

          <motion.div layout role="dialog" aria-modal="true" aria-label={report ? 'Lead report' : 'Add leads'}
            transition={{ layout: { type: 'spring', stiffness: 260, damping: 32 } }}
            initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            className={`relative flex flex-col bg-white overflow-hidden shadow-[0_30px_80px_-20px_rgba(15,23,42,0.45)] ${
              expanded ? 'w-full h-full md:rounded-2xl' : 'w-full md:w-[640px] max-h-[92vh] rounded-t-[22px] md:rounded-2xl'}`}>

            {report
              ? <LeadReport report={report} onBack={() => { setReport(null); clearAll(); setExpanded(false); }} onClose={onClose} />
              : (
              <>
                {/* header */}
                <motion.div layout="position" className="flex items-center gap-3 px-5 py-4 border-b border-[#EEF2F6]">
                  <span className="w-10 h-10 rounded-xl bg-[#F0FDF4] text-[#00A86B] flex items-center justify-center shrink-0">
                    {expanded ? <FileSpreadsheet className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[16px] font-bold text-[#0F172A]">{expanded ? 'Add leads — sheet' : 'Add leads'}</h2>
                    <p className="text-[12px] text-[#64748B] truncate">
                      {expanded ? 'Type or paste rows from Excel / Google Sheets. Enter moves down, arrows move between cells.' : 'Only the phone number is required. Saved as a draft as you type — submit when you are done.'}
                    </p>
                  </div>
                  <DraftBadge draft={draft} />
                  <button type="button" onClick={() => setExpanded(x => !x)} title={expanded ? 'Collapse' : 'Expand to sheet'}
                    className="hidden md:inline-flex h-9 px-3 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#475569] hover:border-[#00A86B]/40 hover:text-[#00A86B] items-center gap-1.5">
                    {expanded ? <><Minimize2 className="w-4 h-4" />Collapse</> : <><Maximize2 className="w-4 h-4" />Expand to sheet</>}
                  </button>
                  <button type="button" onClick={close} aria-label="Close" disabled={saving}
                    className="w-9 h-9 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center text-[#64748B]"><X className="w-4.5 h-4.5" /></button>
                </motion.div>
                {!!draft.restored && draft.state !== 'loading' && (
                  <div className="px-5 py-2 border-b border-[#EEF2F6] bg-[#F0FDF4] text-[12px] text-[#047857]">
                    Your draft is back: {draft.restored} row{draft.restored === 1 ? '' : 's'} saved {timeOf(draft.at) ? `at ${timeOf(draft.at)}` : 'earlier'}. Add more, then submit.
                  </div>
                )}

                {/* sheet toolbar */}
                {expanded && (
                  <div className="flex flex-wrap items-center gap-2 px-5 py-2.5 border-b border-[#EEF2F6] bg-[#FAFBFC]">
                    <button type="button" onClick={() => addRows(10)} className="h-8 px-3 rounded-full bg-white border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:text-[#00A86B] hover:border-[#00A86B]/40 inline-flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" />10 rows</button>
                    <button type="button" onClick={clearAll} className="h-8 px-3 rounded-full bg-white border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:text-red-600 hover:border-red-200 inline-flex items-center gap-1.5"><Trash2 className="w-3.5 h-3.5" />Clear</button>
                    <span className="hidden lg:inline-flex items-center gap-1.5 ml-1 text-[12px] text-[#64748B]"><ClipboardPaste className="w-3.5 h-3.5" />Tip: copy columns in the order shown and paste into any cell</span>
                    <div className="ml-auto flex items-center gap-2 text-[12px] font-semibold">
                      <Count tone="ok" n={counts.ok} label="ready" />
                      {counts.duplicate > 0 && <Count tone="dup" n={counts.duplicate} label="duplicate" />}
                      {counts.invalid > 0 && <Count tone="bad" n={counts.invalid} label="invalid" />}
                    </div>
                  </div>
                )}

                {/* grid */}
                <div className="flex-1 min-h-0 overflow-auto">
                  <div className={expanded ? 'min-w-max' : ''}>
                    {/* column headers */}
                    <div className={`sticky top-0 z-10 flex items-stretch bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wide text-[#64748B] ${expanded ? '' : 'hidden md:flex'}`}>
                      <div className="w-11 shrink-0 px-2 py-2 text-center border-r border-[#EEF2F6]">#</div>
                      {cols.map(c => (
                        <div key={c.key} className={`${expanded ? c.width : 'flex-1'} shrink-0 px-3 py-2 border-r border-[#EEF2F6]`}>
                          {c.label}{c.required && <span className="text-red-500 ml-0.5">*</span>}
                        </div>
                      ))}
                      <div className="w-11 shrink-0" />
                    </div>

                    {rows.map((r, ri) => {
                      const st = states[ri];
                      const flag = showIssues || (st !== 'invalid' || normPhone(r.phone).length >= 10);
                      const bad = st === 'invalid' && flag, dup = st === 'duplicate';
                      return (
                        <div key={r.id} className={`group flex items-stretch border-b border-[#F1F5F9] ${bad ? 'bg-red-50/60' : dup ? 'bg-amber-50/70' : 'hover:bg-[#FAFBFC]'} ${expanded ? '' : 'flex-col md:flex-row py-2 md:py-0 gap-1.5 md:gap-0 px-4 md:px-0'}`}>
                          <div className={`w-11 shrink-0 items-center justify-center text-[11.5px] tabular-nums border-r border-[#F1F5F9] ${expanded ? 'flex' : 'hidden md:flex'} ${bad ? 'text-red-500' : dup ? 'text-amber-600' : st === 'ok' ? 'text-[#00A86B]' : 'text-[#94A3B8]'}`}>
                            {st === 'ok' ? <Check className="w-3.5 h-3.5" /> : bad ? <AlertCircle className="w-3.5 h-3.5" /> : ri + 1}
                          </div>
                          {cols.map((c, ci) => (
                            <label key={c.key} className={`${expanded ? c.width : 'md:flex-1'} shrink-0 md:border-r border-[#F1F5F9] relative`}>
                              {!expanded && <span className="md:hidden block text-[11px] font-semibold text-[#64748B] mb-1">{c.label}{c.required && <span className="text-red-500 ml-0.5">*</span>}</span>}
                              <input
                                ref={el => { const k = `${ri}:${ci}`; if (el) cells.current.set(k, el); else cells.current.delete(k); }}
                                value={String(r[c.key] || '')}
                                onChange={e => setCell(r.id, c.key, e.target.value)}
                                onKeyDown={e => onCellKey(e, ri, ci)}
                                onPaste={e => onCellPaste(e, ri, ci)}
                                onBlur={c.key === 'phone' ? e => { const p = normPhone(e.target.value); if (p.length === 10 && p !== e.target.value) setCell(r.id, 'phone', p); } : undefined}
                                inputMode={c.key === 'phone' ? 'tel' : undefined}
                                list={c.list ? 'lead-sources' : undefined}
                                placeholder={ri === 0 ? c.placeholder : ''}
                                aria-label={`${c.label}, row ${ri + 1}`}
                                aria-invalid={c.key === 'phone' && (bad || dup) ? true : undefined}
                                className={`w-full h-10 md:h-9 px-3 text-[13px] text-[#0F172A] bg-transparent placeholder:text-[#CBD5E1] outline-none
                                  ${expanded ? 'focus:bg-white focus:shadow-[inset_0_0_0_2px_#00A86B]' : 'rounded-xl md:rounded-none border md:border-0 border-[#E2E8F0] focus:border-[#00A86B] md:focus:shadow-[inset_0_0_0_2px_#00A86B]'}
                                  ${c.key === 'phone' ? 'tabular-nums font-medium' : ''} ${c.key === 'phone' && bad ? 'text-red-600' : ''}`}
                              />
                            </label>
                          ))}
                          <div className={`w-11 shrink-0 flex items-center justify-center ${expanded ? '' : 'self-end md:self-auto'}`}>
                            {!isEmpty(r) && (
                              <button type="button" onClick={() => removeRow(r.id)} aria-label={`Remove row ${ri + 1}`}
                                className="w-7 h-7 rounded-full text-[#94A3B8] hover:text-red-600 hover:bg-red-50 flex items-center justify-center md:opacity-0 group-hover:opacity-100 focus:opacity-100">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <datalist id="lead-sources">{SOURCES.map(s => <option key={s} value={s} />)}</datalist>
                </div>

                {/* footer */}
                <div className="border-t border-[#EEF2F6] px-5 py-3.5 flex flex-wrap items-center gap-3 bg-white">
                  {error
                    ? <p className="text-[12.5px] text-red-600 flex items-center gap-1.5 min-w-0"><AlertCircle className="w-4 h-4 shrink-0" />{error}</p>
                    : !expanded && (
                      <button type="button" onClick={() => setExpanded(true)} className="text-[12.5px] font-semibold text-[#00A86B] inline-flex items-center gap-1.5 hover:underline underline-offset-4">
                        <Maximize2 className="w-3.5 h-3.5" />Adding many? Open the sheet
                      </button>
                    )}
                  <div className="ml-auto flex items-center gap-2">
                    {!expanded && <span className="hidden sm:inline text-[12px] text-[#64748B] tabular-nums mr-1">{counts.ok} ready</span>}
                    <button type="button" onClick={close} disabled={saving} title="Your rows stay saved as a draft" className="h-10 px-4 rounded-full border border-[#E2E8F0] text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-50">Close</button>
                    <button type="button" onClick={save} disabled={saving || counts.ok === 0}
                      className="h-10 px-5 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold disabled:opacity-50 inline-flex items-center gap-2 min-w-[132px] justify-center">
                      {saving ? <><span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />Submitting…</> : <>Submit {counts.ok > 0 ? counts.ok : ''} lead{counts.ok === 1 ? '' : 's'}</>}
                    </button>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** "Draft saved 4:31 PM" — so the sales person knows they can close the sheet and come back */
function DraftBadge({ draft }: { draft: DraftState }) {
  if (draft.state === 'loading') return <span className="hidden sm:inline text-[11.5px] text-[#94A3B8] whitespace-nowrap">Loading draft…</span>;
  if (draft.state === 'saving') return <span className="hidden sm:inline text-[11.5px] text-[#94A3B8] whitespace-nowrap">Saving draft…</span>;
  if (draft.state === 'error') return <span className="text-[11.5px] font-semibold text-red-600 whitespace-nowrap" title="Check your connection — your rows are still on this screen">Draft not saved</span>;
  if (draft.state === 'saved' || (draft.at && draft.restored)) return <span className="hidden sm:inline-flex items-center gap-1 text-[11.5px] text-[#047857] whitespace-nowrap"><Check className="w-3.5 h-3.5" />Draft saved {timeOf(draft.at)}</span>;
  return null;
}

function Count({ tone, n, label }: { tone: 'ok' | 'dup' | 'bad'; n: number; label: string }) {
  const cls = tone === 'ok' ? 'bg-[#ECFDF5] text-[#047857]' : tone === 'dup' ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-600';
  return <span className={`h-7 px-2.5 rounded-full inline-flex items-center gap-1 tabular-nums ${cls}`}>{n} {label}</span>;
}

/* ── report ─────────────────────────────────────────────────────────────────────────────────────── */

const STATUS_META: Record<LeadResultStatus, { label: string; cls: string }> = {
  added: { label: 'Not signed up yet', cls: 'bg-[#F1F5F9] text-[#475569]' },
  signed_up: { label: 'Signed up', cls: 'bg-sky-50 text-sky-700' },
  kyc_done: { label: 'KYC done', cls: 'bg-violet-50 text-violet-700' },
  registered: { label: 'Registered', cls: 'bg-[#ECFDF5] text-[#047857]' },
  duplicate: { label: 'Already a lead', cls: 'bg-amber-50 text-amber-700' },
  invalid: { label: 'Not saved', cls: 'bg-red-50 text-red-600' },
};

type Filter = 'all' | LeadResultStatus;

function LeadReport({ report, onBack, onClose }: { report: { results: LeadResult[]; sample: boolean }; onBack: () => void; onClose: () => void }) {
  const { results, sample } = report;
  const [filter, setFilter] = useState<Filter>('all');

  const c = useMemo(() => {
    const by = (s: LeadResultStatus) => results.filter(r => r.status === s).length;
    const registered = by('registered'), kyc = by('kyc_done') + registered, signed = by('signed_up') + kyc;
    const saved = results.filter(r => r.status !== 'duplicate' && r.status !== 'invalid').length;
    const link = (l: LeadLink) => results.filter(r => r.link === l).length;
    return { total: results.length, saved, signed, kyc, registered, duplicate: by('duplicate'), invalid: by('invalid'), fresh: by('added'),
      linked: link('linked'), yours: link('yours'), pendingAdmin: link('pending_admin') };
  }, [results]);

  const rows = filter === 'all' ? results : results.filter(r => r.status === filter);

  const exportCsv = useCallback(() => {
    const esc = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
    const csv = ['Phone,Name,Status,Seller link,Seller,Note', ...results.map(r => [r.phone, r.name || '', STATUS_META[r.status].label, r.link ? LINK_META[r.link].label : '', r.sellerName || '', r.message || ''].map(esc).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `lead-report-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }, [results]);

  const funnel = [
    { key: 'saved', label: 'Leads saved', value: c.saved, icon: Users, bar: 'bg-[#0F172A]' },
    { key: 'signed', label: 'Signed up', value: c.signed, icon: UserPlus, bar: 'bg-sky-500' },
    { key: 'kyc', label: 'KYC done', value: c.kyc, icon: ShieldCheck, bar: 'bg-violet-500' },
    { key: 'registered', label: 'Registered', value: c.registered, icon: UserRoundCheck, bar: 'bg-[#00A86B]' },
  ];
  const base = Math.max(1, c.saved);

  const FILTERS: { key: Filter; label: string; n: number }[] = [
    { key: 'all', label: 'All', n: c.total },
    { key: 'registered', label: 'Registered', n: c.registered },
    { key: 'kyc_done', label: 'KYC done', n: results.filter(r => r.status === 'kyc_done').length },
    { key: 'signed_up', label: 'Signed up', n: results.filter(r => r.status === 'signed_up').length },
    { key: 'added', label: 'Not signed up', n: c.fresh },
    ...(c.duplicate ? [{ key: 'duplicate' as Filter, label: 'Already a lead', n: c.duplicate }] : []),
  ];

  return (
    <>
      <div className="flex items-center gap-3 px-5 py-4 border-b border-[#EEF2F6]">
        <motion.span initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 18 }}
          className="w-10 h-10 rounded-xl bg-[#00A86B] text-white flex items-center justify-center shrink-0"><CheckCircle2 className="w-5 h-5" /></motion.span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-bold text-[#0F172A]">{c.saved} number{c.saved === 1 ? '' : 's'} submitted</h2>
          <p className="text-[12px] text-[#64748B] truncate">Here's where these numbers stand on QuickPost right now.</p>
        </div>
        <button type="button" onClick={exportCsv} className="hidden sm:inline-flex h-9 px-3 rounded-full border border-[#E2E8F0] text-[12.5px] font-semibold text-[#475569] hover:border-[#00A86B]/40 hover:text-[#00A86B] items-center gap-1.5"><Download className="w-4 h-4" />Export</button>
        <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center text-[#64748B]"><X className="w-4.5 h-4.5" /></button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto bg-[#F8FAFC]">
        <div className="max-w-[1100px] mx-auto px-5 py-5 flex flex-col gap-4">
          {sample && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-px shrink-0" />Sample results (development only). The leads endpoint isn't connected yet, so these statuses are placeholders.
            </div>
          )}

          {/* registered sellers: what happened to the link */}
          {(c.linked + c.yours + c.pendingAdmin) > 0 && (
            <div className="bg-white rounded-2xl border border-[#EEF2F6] px-4 py-3 flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-semibold text-[#0F172A] mr-1">Registered sellers:</span>
              {c.linked > 0 && <span className={`h-7 px-2.5 rounded-full inline-flex items-center font-semibold ${LINK_META.linked.cls}`}>{c.linked} linked to you</span>}
              {c.yours > 0 && <span className={`h-7 px-2.5 rounded-full inline-flex items-center font-semibold ${LINK_META.yours.cls}`}>{c.yours} already yours</span>}
              {c.pendingAdmin > 0 && <span className={`h-7 px-2.5 rounded-full inline-flex items-center font-semibold ${LINK_META.pending_admin.cls}`}>{c.pendingAdmin} with another sales person — sent to the admin</span>}
            </div>
          )}

          {/* KPI tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {funnel.map((f, i) => (
              <motion.div key={f.key} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.06, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="bg-white rounded-2xl border border-[#EEF2F6] px-4 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#64748B]">{f.label}</span>
                  <f.icon className="w-4 h-4 text-[#94A3B8]" />
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <CountUp value={f.value} className="text-[26px] font-bold text-[#0F172A] tabular-nums leading-none" />
                  {i > 0 && <span className="text-[12px] font-semibold text-[#64748B] tabular-nums">{Math.round((f.value / base) * 100)}%</span>}
                </div>
              </motion.div>
            ))}
          </div>

          {/* funnel */}
          <div className="bg-white rounded-2xl border border-[#EEF2F6] p-4 md:p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[13.5px] font-bold text-[#0F172A]">Conversion</h3>
              {(c.duplicate > 0 || c.invalid > 0) && <span className="text-[12px] text-[#64748B]">{c.duplicate + c.invalid} not saved (already a lead elsewhere)</span>}
            </div>
            <div className="space-y-2.5">
              {funnel.map((f, i) => (
                <div key={f.key} className="grid grid-cols-[110px_1fr_56px] items-center gap-3">
                  <span className="text-[12.5px] font-medium text-[#475569]">{f.label}</span>
                  <div className="h-3 rounded-full bg-[#F1F5F9] overflow-hidden">
                    <motion.div className={`h-full rounded-full ${f.bar}`} initial={{ width: 0 }} animate={{ width: `${(f.value / base) * 100}%` }}
                      transition={{ delay: 0.2 + i * 0.12, duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
                  </div>
                  <span className="text-[12.5px] font-bold text-[#0F172A] tabular-nums text-right">{f.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* per-lead */}
          <div className="bg-white rounded-2xl border border-[#EEF2F6] overflow-hidden">
            <div className="flex items-center gap-1 px-3 pt-3 overflow-x-auto [scrollbar-width:none]">
              {FILTERS.map(f => (
                <button key={f.key} type="button" onClick={() => setFilter(f.key)}
                  className={`h-8 px-3 rounded-full text-[12px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${filter === f.key ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:bg-[#F1F5F9]'}`}>
                  {f.label}<span className={`tabular-nums ${filter === f.key ? 'text-white/70' : 'text-[#94A3B8]'}`}>{f.n}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                    <th className="text-left px-4 py-2.5">Phone</th>
                    <th className="text-left px-4 py-2.5">Name</th>
                    <th className="text-left px-4 py-2.5">Status</th>
                    <th className="text-left px-4 py-2.5">Seller link</th>
                    <th className="text-left px-4 py-2.5 hidden md:table-cell">Seller account</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <motion.tr key={r.phone + i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 20) * 0.02 }} className="border-t border-[#F1F5F9]">
                      <td className="px-4 py-2.5 font-medium text-[#0F172A] tabular-nums whitespace-nowrap">{fmtPhone(r.phone)}</td>
                      <td className="px-4 py-2.5 text-[#475569]">{r.name || <span className="text-[#CBD5E1]">—</span>}</td>
                      <td className="px-4 py-2.5">
                        <span className={`h-6 px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center ${STATUS_META[r.status].cls}`} title={r.message}>{STATUS_META[r.status].label}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        {r.link ? <span className={`h-6 px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center whitespace-nowrap ${LINK_META[r.link].cls}`} title={r.message}>{LINK_META[r.link].label}</span>
                          : <span className="text-[#CBD5E1]">—</span>}
                      </td>
                      <td className="px-4 py-2.5 text-[#475569] hidden md:table-cell">{r.sellerName || r.message || <span className="text-[#CBD5E1]">—</span>}</td>
                    </motion.tr>
                  ))}
                  {!rows.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-[12.5px] text-[#94A3B8]">No leads in this group.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-[#EEF2F6] px-5 py-3.5 flex items-center gap-2 bg-white">
        <button type="button" onClick={onBack} className="h-10 px-4 rounded-full border border-[#E2E8F0] text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5"><ArrowLeft className="w-4 h-4" />Add more leads</button>
        <button type="button" onClick={exportCsv} className="sm:hidden h-10 px-4 rounded-full border border-[#E2E8F0] text-[13px] font-semibold text-[#475569] inline-flex items-center gap-1.5"><Download className="w-4 h-4" />Export</button>
        <button type="button" onClick={onClose} className="ml-auto h-10 px-6 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold">Done</button>
      </div>
    </>
  );
}

function CountUp({ value, className }: { value: number; className?: string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0; const t0 = performance.now(), dur = 700;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / dur); setV(Math.round(value * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={className}>{v.toLocaleString('en-IN')}</span>;
}

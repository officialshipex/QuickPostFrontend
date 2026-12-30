import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronLeft, ChevronRight, PhoneCall, Inbox, Archive, Loader2, Copy, Check, Layers, UserRound, Store, MessageSquareText,
  CalendarClock, CircleDot, StickyNote, Settings2, Pencil, X, PhoneIncoming } from 'lucide-react';
import { MetricCard } from '../../components/ui/MetricCard';
import { CircularProgress } from '../../components/ui/CircularProgress';
import { n, fmtN, pctOf } from '../../utils/metricFormat';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { apiClient } from '../../services/apiClient';
import { copyToClipboard } from '../../utils/clipboard';
import { useAdminTab } from '../../context/AdminUserContext';
import { hasPermission } from '../../utils/permissions';

/* Admin → Callback Requests. Requests for a call back from two places (backend contactRequest/): visitors on the
   public Contact Us page ("Request a callback") and logged-in sellers (Quick Actions → "Get a Callback", with the
   seller account, topic and time slot). The team calls them back and marks each one Contacted or Closed, with a note. */

type Status = 'new' | 'contacted' | 'closed';
type Source = 'contact_page' | 'seller_panel';
type Row = {
  _id: string;
  name: string;
  phone: string;
  note: string;
  status: Status;
  adminNote: string;
  source?: Source;
  topic?: string;
  slot?: string;
  seller?: { userId?: number; name?: string; company?: string; email?: string; phone?: string };
  requestedBy?: { employeeId?: string; name?: string };
  mode?: string;
  handledBy?: { name?: string };
  handledAt?: string;
  createdAt: string;
};
type Summary = { all: number; new: number; contacted: number; closed: number };
type Sources = { all: number; contact_page: number; seller_panel: number };

const SOURCE_TABS: { key: 'all' | Source; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'seller_panel', label: 'Seller panel' },
  { key: 'contact_page', label: 'Contact Us page' },
];

const STATUS_LABEL: Record<Status, string> = { new: 'New', contacted: 'Contacted', closed: 'Closed' };
const STATUS_DOT: Record<Status, string> = { new: 'bg-[#D97706]', contacted: 'bg-[#64748B]', closed: 'bg-[#059669]' };
const STATUS_STYLE: Record<Status, string> = {
  new: 'bg-[#FFFBEB] text-[#B45309]',
  contacted: 'bg-[#F1F5F9] text-[#334155]',
  closed: 'bg-[#ECFDF5] text-[#047857]',
};

const fmt = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const LIMIT = 20;

function NoteDialog({ row, initial, saving, error, onClose, onSave }: {
  row: Row; initial: string; saving: boolean; error: string; onClose: () => void; onSave: (note: string) => void;
}) {
  const [note, setNote] = useState(initial);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="cb-note-title">
      <div className="absolute inset-0 bg-[#0F172A]/40" onClick={onClose} />
      <div className="relative w-full max-w-[460px] bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.25)]">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-[#F1F5F9]">
          <div className="min-w-0">
            <h3 id="cb-note-title" className="text-[16px] font-semibold text-[#0F172A]">Team note</h3>
            <p className="text-[12px] text-[#64748B] truncate">{row.name} · +91 {row.phone}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9]"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4">
          <textarea autoFocus value={note} onChange={e => setNote(e.target.value.slice(0, 1000))} rows={5} placeholder="What was discussed, and what happens next"
            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] resize-none focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
          <div className="mt-1 flex justify-between text-[11px] text-[#94A3B8]"><span className="text-[#C2410C]">{error}</span><span className="tabular-nums">{note.length}/1000</span></div>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#F1F5F9]">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-full text-[13px] font-semibold text-[#475569] hover:bg-[#F1F5F9]">Cancel</button>
          <button type="button" disabled={saving || note.trim() === initial} onClick={() => onSave(note.trim())}
            className="h-9 px-5 rounded-full bg-[#00A86B] text-white text-[13px] font-semibold hover:bg-[#009660] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors">
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Save note
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

const NEXT: Record<Status, { to: Status; label: string }> = {
  new: { to: 'contacted', label: 'Mark contacted' },
  contacted: { to: 'closed', label: 'Close' },
  closed: { to: 'new', label: 'Reopen' },
};

function RowItem({ row, onSaved, canEdit }: { row: Row; onSaved: (r: Row) => void; canEdit: boolean }) {
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);

  const save = async (patch: { status?: Status; adminNote?: string }, key: string) => {
    setSaving(key);
    setError('');
    try {
      const { data } = await apiClient.patch(`/contact-requests/admin/${row._id}`, patch);
      onSaved(data.data);
      if (key === 'note') setNoteOpen(false);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not save');
    } finally {
      setSaving(null);
    }
  };

  const copy = async () => {
    if (await copyToClipboard(row.phone)) { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }
  };

  const fromSeller = row.source === 'seller_panel';
  const next = NEXT[row.status];
  const others = (['new', 'contacted', 'closed'] as Status[]).filter(s => s !== row.status && s !== next.to);

  return (
    <tr className="border-b border-[#F1F5F9] hover:bg-[#F8FAFC] transition-colors align-top">
      <td className="py-3.5 px-4">
        <div className="text-[13px] text-[#0F172A] font-semibold">{row.name}</div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <a href={`tel:+91${row.phone}`} className="text-[12px] font-medium text-[#00A86B] hover:underline tabular-nums">+91 {row.phone}</a>
          <button type="button" onClick={copy} aria-label="Copy number" title="Copy number" className="w-6 h-6 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#ECFDF5]">
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </td>
      <td className="py-3.5 px-4 max-w-[220px]">
        {fromSeller ? (
          <>
            <div className="text-[12.5px] text-[#0F172A] font-medium truncate" title={row.seller?.company || row.seller?.name}>{row.seller?.company || row.seller?.name || '—'}</div>
            <div className="text-[11px] text-[#94A3B8] truncate" title={row.seller?.email}>
              {row.seller?.userId ? `ID ${row.seller.userId}` : ''}{row.seller?.userId && row.seller?.email ? ' · ' : ''}{row.seller?.email || ''}
            </div>
            <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#ECFDF5] text-[#047857]">
              <Store className="w-3 h-3" />Seller panel{row.mode === 'cargo' ? ' · Cargo' : ''}
            </span>
            {row.requestedBy?.name && <div className="mt-0.5 text-[11px] text-[#94A3B8] truncate">by staff {row.requestedBy.name}</div>}
          </>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#F1F5F9] text-[#475569]"><PhoneIncoming className="w-3 h-3" />Contact Us page</span>
        )}
      </td>
      <td className="py-3.5 px-4 max-w-[280px]">
        {(row.topic || row.slot) && (
          <div className="mb-1 flex flex-wrap gap-1">
            {row.topic && <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-[10.5px] font-semibold">{row.topic}</span>}
            {row.slot && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF7ED] text-[#C2410C] text-[10.5px] font-semibold"><CalendarClock className="w-3 h-3" />{row.slot}</span>}
          </div>
        )}
        <div className="text-[12px] text-[#475569] line-clamp-2 break-words" title={row.note || undefined}>{row.note || <span className="text-[#94A3B8]">—</span>}</div>
      </td>
      <td className="py-3.5 px-4 text-[12px] text-[#475569] whitespace-nowrap tabular-nums">{fmt(row.createdAt)}</td>
      <td className="py-3.5 px-4 whitespace-nowrap">
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${STATUS_STYLE[row.status]}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[row.status]}`} />{STATUS_LABEL[row.status]}
        </span>
        {row.handledAt && (
          <div className="mt-1 text-[11px] text-[#94A3B8] leading-snug">
            {row.handledBy?.name ? `${row.handledBy.name} · ` : ''}{fmt(row.handledAt)}
          </div>
        )}
      </td>
      <td className="py-3.5 px-4 max-w-[220px]">
        <div className="flex items-start gap-1.5">
          <div className="min-w-0 text-[12px] text-[#475569] line-clamp-2 break-words" title={row.adminNote || undefined}>
            {row.adminNote || <span className="text-[#94A3B8]">No note</span>}
          </div>
          {canEdit && (
            <button type="button" onClick={() => { setError(''); setNoteOpen(true); }} aria-label={row.adminNote ? 'Edit note' : 'Add note'} title={row.adminNote ? 'Edit note' : 'Add note'}
              className="w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#ECFDF5]"><Pencil className="w-3.5 h-3.5" /></button>
          )}
        </div>
        {error && !noteOpen && <div className="mt-1 text-[11px] text-[#C2410C]">{error}</div>}
      </td>
      <td className="py-3.5 px-4 whitespace-nowrap">
        {!canEdit ? <span className="text-[11px] text-[#94A3B8]">View only</span> : (
          <div className="flex flex-col items-start gap-1">
            <button type="button" disabled={!!saving} onClick={() => save({ status: next.to }, next.to)}
              className={`h-8 px-3.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors ${row.status === 'closed'
                ? 'border border-[#E2E8F0] text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B]'
                : 'bg-[#00A86B] text-white hover:bg-[#009660]'}`}>
              {saving === next.to && <Loader2 className="w-3 h-3 animate-spin" />}{next.label}
            </button>
            {others.map(s => (
              <button key={s} type="button" disabled={!!saving} onClick={() => save({ status: s }, s)}
                className="px-1 text-[11.5px] font-medium text-[#64748B] hover:text-[#00A86B] disabled:opacity-60 inline-flex items-center gap-1">
                {saving === s && <Loader2 className="w-3 h-3 animate-spin" />}{s === 'new' ? 'Mark new' : s === 'contacted' ? 'Mark contacted' : 'Close'}
              </button>
            ))}
          </div>
        )}
        {noteOpen && (
          <NoteDialog row={row} initial={row.adminNote || ''} saving={saving === 'note'} error={error}
            onClose={() => setNoteOpen(false)} onSave={note => save({ adminNote: note }, 'note')} />
        )}
      </td>
    </tr>
  );
}

export function AdminCallbackRequests() {
  // an employee with only View sees the list; marking / notes need Edit (the server checks the same)
  const { isEmployee, employeeAccessRights } = useAdminTab();
  const canEdit = !isEmployee || hasPermission(employeeAccessRights, 'callbackRequests', 'edit');
  const [status, setStatus] = useState<'all' | Status>('new');
  const [source, setSource] = useState<'all' | Source>('all');
  const [sources, setSources] = useState<Sources | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  // search as you type, without a request per keystroke
  useEffect(() => {
    const id = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350);
    return () => window.clearTimeout(id);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    apiClient.get('/contact-requests/admin', {
      params: { status: status === 'all' ? undefined : status, source: source === 'all' ? undefined : source, search: query || undefined, page, limit: LIMIT },
    })
      .then(({ data }) => {
        if (cancelled) return;
        setRows(data.rows || []);
        setTotal(data.total || 0);
        setSummary(data.summary || null);
        setSources(data.sources || null);
      })
      .catch((err) => { if (!cancelled) setError(err?.response?.data?.message || 'Could not load callback requests'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [status, source, query, page, reload]);

  // a status change moves the row out of the current tab: reload the list and the counts
  const onSaved = (updated: Row) => {
    const statusMoved = rows.find(r => r._id === updated._id)?.status !== updated.status;
    if (statusMoved) setReload(n => n + 1);
    else setRows(prev => prev.map(r => (r._id === updated._id ? updated : r)));
  };

  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const all = n(summary?.all);
  const busy = loading && !summary;
  const pick = (s: 'all' | Status) => { setStatus(s); setPage(1); };

  return (
    <AdminLayout>
      <div className="mb-5">
        <h2 className="text-xl font-bold text-[#0F172A]">Callback Requests</h2>
        <p className="text-xs text-[#64748B] mt-1">Sellers (Quick Actions → Get a Callback) and Contact Us visitors who asked for a call. Call them, then mark contacted or closed.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 xl:gap-4 mb-5 items-stretch">
        <MetricCard icon={Inbox} tile="bg-[#FFFBEB] text-[#D97706]" label="New" value={n(summary?.new)} sub="Waiting for a call back" loading={busy}
          onClick={() => pick('new')} active={status === 'new'} activeCls="border-[#FCD34D] bg-[#FFFDF5]"
          right={<CircularProgress value={all > 0 ? pctOf(n(summary?.new), all) : null} size={52} stroke={4.5} progressClass="stroke-[#E59008]" trackClass="stroke-[#FEF0D1]" label="Share still new" />} />
        <MetricCard icon={PhoneCall} tile="bg-[#F1F5F9] text-[#475569]" label="Contacted" value={n(summary?.contacted)} sub="Called, follow-up open" loading={busy}
          onClick={() => pick('contacted')} active={status === 'contacted'} activeCls="border-[#CBD5E1] bg-[#FAFBFC]" />
        <MetricCard icon={Archive} tile="bg-[#ECFDF5] text-[#059669]" label="Closed" value={n(summary?.closed)} sub="Resolved" loading={busy}
          onClick={() => pick('closed')} active={status === 'closed'} activeCls="border-[#6EE7B7] bg-[#F7FDFA]"
          right={<CircularProgress value={all > 0 ? pctOf(n(summary?.closed), all) : null} size={52} stroke={4.5} progressClass="stroke-[#059669]" trackClass="stroke-[#D1FAE5]" label="Closure rate" />} />
        <MetricCard icon={Layers} tile="bg-[#ECFDF5] text-[#059669]" label="All requests" value={all} loading={busy}
          sub={sources ? `${fmtN(n(sources.seller_panel))} sellers · ${fmtN(n(sources.contact_page))} Contact Us` : 'Sellers + Contact Us page'}
          onClick={() => pick('all')} active={status === 'all'} activeCls="border-[#6EE7B7] bg-[#F7FDFA]" />
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-4">
        <div className="inline-flex rounded-full border border-[#E2E8F0] bg-white p-1 w-fit max-w-full overflow-x-auto">
          {(['new', 'contacted', 'closed', 'all'] as const).map(s => (
            <button key={s} type="button" onClick={() => pick(s)} aria-pressed={status === s}
              className={`h-8 px-3.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors ${status === s ? 'bg-[#00A86B] text-white' : 'text-[#475569] hover:bg-[#F8FAFC]'}`}>
              {s === 'all' ? 'All' : STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="inline-flex rounded-full border border-[#E2E8F0] bg-white p-1 w-fit max-w-full overflow-x-auto">
          {SOURCE_TABS.map(t => (
            <button key={t.key} type="button" onClick={() => { setSource(t.key); setPage(1); }} aria-pressed={source === t.key}
              className={`h-8 px-3.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors ${source === t.key ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:bg-[#F8FAFC]'}`}>
              {t.label}{sources ? <span className={`ml-1.5 tabular-nums ${source === t.key ? 'text-white/70' : 'text-[#94A3B8]'}`}>{sources[t.key] ?? 0}</span> : null}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-80 lg:ml-auto">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, number, seller, ID or note"
            className="w-full h-10 pl-10 pr-4 rounded-full border border-[#E2E8F0] bg-white text-[13px] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1120px]">
            <thead>
              <tr className="bg-[#E6F9F2] border-b border-[#B9EFDB] text-xs leading-[18px] font-medium text-[#64748B] capitalize">
                <th className="py-2.5 px-4 whitespace-nowrap"><div className="flex items-center gap-1.5"><UserRound className="w-3.5 h-3.5 shrink-0" /><span>Name & Number</span></div></th>
                <th className="py-2.5 px-4 whitespace-nowrap"><div className="flex items-center gap-1.5"><Store className="w-3.5 h-3.5 shrink-0" /><span>From</span></div></th>
                <th className="py-2.5 px-4 whitespace-nowrap"><div className="flex items-center gap-1.5"><MessageSquareText className="w-3.5 h-3.5 shrink-0" /><span>About & Note</span></div></th>
                <th className="py-2.5 px-4 whitespace-nowrap"><div className="flex items-center gap-1.5"><CalendarClock className="w-3.5 h-3.5 shrink-0" /><span>Requested</span></div></th>
                <th className="py-2.5 px-4 whitespace-nowrap"><div className="flex items-center gap-1.5"><CircleDot className="w-3.5 h-3.5 shrink-0" /><span>Status</span></div></th>
                <th className="py-2.5 px-4 whitespace-nowrap"><div className="flex items-center gap-1.5"><StickyNote className="w-3.5 h-3.5 shrink-0" /><span>Team Note</span></div></th>
                <th className="py-2.5 px-4 whitespace-nowrap"><div className="flex items-center gap-1.5"><Settings2 className="w-3.5 h-3.5 shrink-0" /><span>Action</span></div></th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium text-[#475569]">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b border-[#F1F5F9]">
                    {[120, 140, 200, 90, 80, 140, 100].map((w, j) => (
                      <td key={j} className="py-4 px-4"><div className="h-3 rounded bg-[#F1F5F9] animate-pulse" style={{ width: w }} /><div className="mt-2 h-2.5 rounded bg-[#F8FAFC] animate-pulse" style={{ width: w * 0.6 }} /></td>
                    ))}
                  </tr>
                ))
              ) : error ? (
                <tr><td colSpan={7} className="py-12 text-center">
                  <div className="text-[13px] text-[#C2410C]">{error}</div>
                  <button type="button" onClick={() => setReload(x => x + 1)} className="mt-3 h-8 px-4 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#334155] hover:border-[#00A86B] hover:text-[#00A86B]">Retry</button>
                </td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={7} className="py-14 text-center">
                  <span className="mx-auto w-12 h-12 rounded-2xl bg-[#ECFDF5] flex items-center justify-center"><PhoneCall className="w-6 h-6 text-[#059669]" strokeWidth={1.8} /></span>
                  <div className="mt-3 text-[14px] font-semibold text-[#0F172A]">{query ? 'No matches' : status === 'new' ? 'All caught up' : 'No callback requests here'}</div>
                  <div className="mt-1 text-[12px] text-[#64748B]">{query ? 'Try a different name, number or seller ID.' : status === 'new' ? 'Every request has been called back.' : 'Requests appear here as sellers and visitors ask for a call.'}</div>
                </td></tr>
              ) : rows.map(r => <RowItem key={r._id} row={r} onSaved={onSaved} canEdit={canEdit} />)}
            </tbody>
          </table>
        </div>
        <div className="flex justify-between items-center px-4 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC]">
          <span className="text-xs text-[#64748B] tabular-nums">{total > 0 ? `${(page - 1) * LIMIT + 1}–${Math.min(page * LIMIT, total)} of ${fmtN(total)}` : '0'} request{total === 1 ? '' : 's'}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)} aria-label="Previous page"
              className="w-8 h-8 rounded-full border border-[#E2E8F0] bg-white flex items-center justify-center text-[#64748B] hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-40 disabled:pointer-events-none"><ChevronLeft className="w-4 h-4" /></button>
            <span className="text-xs font-semibold text-[#475569]">{page} / {pages}</span>
            <button type="button" disabled={page >= pages} onClick={() => setPage(p => p + 1)} aria-label="Next page"
              className="w-8 h-8 rounded-full border border-[#E2E8F0] bg-white flex items-center justify-center text-[#64748B] hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-40 disabled:pointer-events-none"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

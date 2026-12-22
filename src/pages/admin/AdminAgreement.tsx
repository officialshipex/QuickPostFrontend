import { useState, useEffect, useCallback, useRef } from 'react';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { apiClient } from '../../services/apiClient';
import { FileText, Download, Plus, Hash, Calendar, Clock, Users, X, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { TableLoader } from '../../components/ui/TableLoader';
import { Toast } from '../../components/ui/Toast';
import { useToast } from '../../hooks/useToast';
import { SharedUploadModal } from '../../components/ui/SharedUploadModal';

/* Admin › Agreement: upload Merchant Agreement versions (Word .docx — its text is exactly what sellers read and
   accept) and see who has accepted each one. QuickPost: a new version must be accepted within 7 days, after which a
   seller's new bookings pause until they accept (backend agreement/agreementRules.js). */

interface Agreement {
  _id: string;
  versionName: string;
  fileName: string;
  fileUrl: string;
  createdAt: string;
  acceptBy?: string | null;
  contentHash?: string;
}

interface StatusRow {
  _id: string; userId?: number; fullname?: string; email?: string; phoneNumber?: string; company?: string;
  createdAt?: string; isRead: boolean; acceptedAt: string | null; acceptedVia: 'panel' | 'signup' | null; acceptedIp: string | null;
}
interface StatusData {
  counts: { sellers: number; accepted: number; pending: number };
  rows: StatusRow[]; page: number; pages: number; total: number;
}

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const fmtDateTime = (d?: string | null) => d
  ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
  : '—';
const serverMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

// the time the page opened (render must stay pure): enough to tell whether a deadline has passed
const OPENED_AT = Date.now();

function DeadlineCell({ acceptBy }: { acceptBy?: string | null }) {
  if (!acceptBy) return <span className="text-[12px] text-[#94A3B8]">Not enforced</span>;
  const passed = new Date(acceptBy).getTime() < OPENED_AT;
  return (
    <span className={`inline-flex items-center gap-1 text-[12px] font-semibold ${passed ? 'text-red-600' : 'text-amber-700'}`}>
      <Clock className="w-3.5 h-3.5" /> {fmtDateTime(acceptBy)}{passed ? ' (passed)' : ''}
    </span>
  );
}

export function AdminAgreement() {
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [versionName, setVersionName] = useState('');
  const [statusFor, setStatusFor] = useState<Agreement | null>(null);
  const { toast, showToast: _showToast, closeToast } = useToast();
  const showToast = (msg: string, ok = true) => _showToast(ok ? 'success' : 'error', msg);

  const fetchAgreements = async () => {
    try {
      const res = await apiClient.get('/agreement/admin/list');
      if (res.data.success) setAgreements(res.data.agreements || []);
    } catch {
      setAgreements([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAgreements(); }, []);

  const handleAgreementUpload = async (file: File): Promise<string> => {
    if (!versionName.trim()) throw new Error('Please enter a version name');
    if (!/\.docx$/i.test(file.name)) throw new Error('Upload the agreement as a Word file (.docx).');
    const formData = new FormData();
    formData.append('agreementFile', file);
    formData.append('versionName', versionName.trim());
    try {
      const res = await apiClient.post('/agreement/admin/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120000,
      });
      if (!res.data.success) throw new Error(res.data.message || 'Upload failed');
      fetchAgreements();
      setVersionName('');
      return res.data.message || 'Agreement uploaded successfully';
    } catch (err) {
      throw new Error(serverMessage(err, (err as Error)?.message || 'Upload failed'), { cause: err });
    }
  };

  const latestId = agreements[0]?._id;

  return (
    <AdminLayout>
      <Toast toast={toast} onClose={closeToast} />

      <div className="flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-white">
        {/* Header */}
        <div className="bg-white relative z-50 shrink-0">
          <div className="flex items-center justify-between gap-3 px-4 md:px-6 py-2 border-b border-[#E2E8F0]">
            <div className="min-w-0">
              <h1 className="text-[15px] font-bold text-[#0F172A]">Agreement</h1>
              <p className="text-[11px] text-[#64748B]">Upload Merchant Agreement versions and see who has accepted them</p>
            </div>
            <button
              onClick={() => setShowModal(true)}
              className="shrink-0 flex items-center gap-2 h-9 px-4 rounded-[14px] bg-[#00A86B] text-white text-[12px] font-bold hover:bg-[#009B63] transition-colors shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Upload Agreement
            </button>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:flex bg-white flex-col flex-1 min-h-0 overflow-hidden border-t border-[#E2E8F0]">
          <div className="flex-1 overflow-auto w-full relative">
            {loading && <TableLoader />}
            <table className="w-full text-left border-collapse min-w-full">
              <thead className="sticky top-0 z-40 bg-[#E6F9F2] shadow-sm">
                <tr className="text-xs leading-[18px] font-medium text-[#64748B] uppercase tracking-wider border border-[#B9EFDB]">
                  <th className="py-2 px-4 rounded-l-lg"><div className="flex items-center gap-1"><Hash className="w-3.5 h-3.5 shrink-0" /><span>S.No</span></div></th>
                  <th className="py-2 px-4"><div className="flex items-center gap-1"><FileText className="w-3.5 h-3.5 shrink-0" /><span>Version Name</span></div></th>
                  <th className="py-2 px-4"><div className="flex items-center gap-1"><FileText className="w-3.5 h-3.5 shrink-0" /><span>File Name</span></div></th>
                  <th className="py-2 px-4"><div className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 shrink-0" /><span>Published</span></div></th>
                  <th className="py-2 px-4"><div className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 shrink-0" /><span>Accept By</span></div></th>
                  <th className="py-2 px-4"><div className="flex items-center gap-1"><Users className="w-3.5 h-3.5 shrink-0" /><span>Acceptance</span></div></th>
                  <th className="py-2 px-4 rounded-r-lg"><div className="flex items-center gap-1"><Download className="w-3.5 h-3.5 shrink-0" /><span>File</span></div></th>
                </tr>
              </thead>
              <tbody>
                {!loading && agreements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-20">
                      <FileText className="w-8 h-8 text-[#CBD5E1] mx-auto mb-2" />
                      <p className="text-[13px] font-semibold text-[#94A3B8]">No agreements uploaded yet</p>
                    </td>
                  </tr>
                ) : (
                  agreements.map((ag, i) => (
                    <tr key={ag._id} className={`border-b border-[#E2E8F0] transition-colors ${i % 2 === 0 ? 'bg-white' : 'bg-[#E6EDF7]/20'}`}>
                      <td className="py-2 px-4 text-xs font-semibold text-[#94A3B8]">{i + 1}</td>
                      <td className="py-2 px-4 text-left text-[13px] font-semibold text-[#0F172A]">
                        {ag.versionName}
                        {ag._id === latestId && <span className="ml-2 align-middle px-2 py-0.5 rounded-full bg-[#E6F9F2] text-[#00A86B] text-[10.5px] font-bold">Current</span>}
                      </td>
                      <td className="py-2 px-4 text-[12px] font-normal text-[#64748B]">
                        <span className="block max-w-[220px] truncate" title={ag.fileName}>{ag.fileName}</span>
                      </td>
                      <td className="py-2 px-4 text-[12px] font-normal text-[#64748B]">{fmtDate(ag.createdAt)}</td>
                      <td className="py-2 px-4"><DeadlineCell acceptBy={ag.acceptBy} /></td>
                      <td className="py-2 px-4">
                        <button onClick={() => setStatusFor(ag)} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#00A86B] hover:underline">
                          <Users className="w-3.5 h-3.5" /> View status
                        </button>
                      </td>
                      <td className="py-2 px-4">
                        <a href={ag.fileUrl} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#00A86B] hover:underline cursor-pointer">
                          <Download className="w-3.5 h-3.5" /> Word file
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden overflow-y-auto flex-1 space-y-3 px-4 py-4">
          {loading ? (
            <div className="flex justify-center py-20">
              <div className="w-7 h-7 border-[3px] border-[#E2E8F0] border-t-[#00A86B] rounded-full animate-spin" />
            </div>
          ) : agreements.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-10 text-center">
              <FileText className="w-8 h-8 text-[#CBD5E1] mx-auto mb-2" />
              <p className="text-[13px] font-semibold text-[#94A3B8]">No agreements uploaded yet</p>
            </div>
          ) : (
            agreements.map((ag, i) => (
              <div key={ag._id} className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm">
                <div className="flex items-center justify-between px-4 py-3 bg-[#F0FDF4] border-b border-[#D1FAE5]">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-[#00A86B] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      {i + 1}
                    </div>
                    <span className="text-[13px] font-bold text-[#0F172A] truncate">{ag.versionName}</span>
                    {ag._id === latestId && <span className="px-2 py-0.5 rounded-full bg-white text-[#00A86B] text-[10px] font-bold shrink-0">Current</span>}
                  </div>
                  <a href={ag.fileUrl} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[11px] font-bold text-[#00A86B] bg-white border border-[#D1FAE5] rounded-full px-2.5 py-0.5 shrink-0">
                    <Download className="w-3 h-3" /> Word
                  </a>
                </div>
                <div className="px-4 py-3 space-y-2">
                  <div className="flex justify-between items-center gap-3">
                    <span className="text-[11px] text-[#94A3B8]">Published</span>
                    <span className="text-[11px] text-[#64748B]">{fmtDate(ag.createdAt)}</span>
                  </div>
                  <div className="flex justify-between items-center gap-3">
                    <span className="text-[11px] text-[#94A3B8]">Accept by</span>
                    <DeadlineCell acceptBy={ag.acceptBy} />
                  </div>
                  <button onClick={() => setStatusFor(ag)} className="w-full h-8 rounded-xl bg-[#F0FDF4] text-[#00A86B] text-[12px] font-bold">
                    View acceptance status
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <SharedUploadModal
        open={showModal}
        onClose={() => { setShowModal(false); setVersionName(''); }}
        title="Upload Agreement"
        subtitle="The Word file's text is exactly what sellers read and accept"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        fileHint=".docx only (up to 10 MB)"
        chooseFileLabel="Choose Word File"
        uploadButtonLabel="Upload"
        onUpload={handleAgreementUpload}
        extraContent={
          <div className="space-y-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#0F172A] mb-1.5">Version Name</label>
              <input
                type="text"
                value={versionName}
                onChange={e => setVersionName(e.target.value.slice(0, 60))}
                placeholder="e.g. v5.0, December 2026"
                className="w-full border border-[#E2E8F0] rounded-xl px-3.5 py-2.5 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-1 focus:ring-[#00A86B]/20 transition-colors"
              />
            </div>
            <p className="rounded-xl bg-amber-50 text-amber-800 text-[12px] px-3 py-2 leading-relaxed">
              Publishing a new version asks every seller to accept it within <b>7 days</b>. After that, a seller who has
              not accepted can't book new shipments until they do (tracking, NDR, wallet and COD keep working).
            </p>
          </div>
        }
      />

      {statusFor && <AcceptanceStatusPanel agreement={statusFor} onClose={() => setStatusFor(null)} onError={(m) => showToast(m, false)} />}
    </AdminLayout>
  );
}

/* Who has / hasn't accepted one version: counts, a searchable list, CSV export */
function AcceptanceStatusPanel({ agreement, onClose, onError }: { agreement: Agreement; onClose: () => void; onError: (msg: string) => void }) {
  const [state, setState] = useState<'pending' | 'accepted'>('pending');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<StatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  // the parent passes a new function each render: kept in a ref so the list does not reload because of it
  const onErrorRef = useRef(onError);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  const load = useCallback((s: 'pending' | 'accepted', q: string, p: number) => {
    setLoading(true);
    apiClient.get(`/agreement/admin/status/${agreement._id}`, { params: { state: s, search: q || undefined, page: p } })
      .then(res => setData(res.data))
      .catch(err => onErrorRef.current(serverMessage(err, 'Could not load the acceptance status')))
      .finally(() => setLoading(false));
  }, [agreement._id]);

  // first load (later loads come from the tab / search / page handlers)
  useEffect(() => {
    const t = setTimeout(() => load('pending', '', 1), 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const switchTab = (s: 'pending' | 'accepted') => { if (s === state) return; setState(s); setPage(1); load(s, query, 1); };
  const runSearch = () => { const q = search.trim(); setQuery(q); setPage(1); load(state, q, 1); };
  const goPage = (p: number) => { setPage(p); load(state, query, p); };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await apiClient.get(`/agreement/admin/status/${agreement._id}/export`, { params: { state }, responseType: 'blob', timeout: 120000 });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `agreement_${agreement.versionName.replace(/[^\w.-]+/g, '_')}_${state}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      onErrorRef.current('Could not export the list');
    } finally {
      setExporting(false);
    }
  };

  const counts = data?.counts;
  return (
    <div className="fixed inset-0 z-[300] flex justify-end">
      <div className="absolute inset-0 bg-[#0F172A]/30" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={`Acceptance of ${agreement.versionName}`}
        className="relative w-full max-w-[760px] h-full bg-white shadow-2xl flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0]">
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-[#0F172A] truncate">Acceptance · {agreement.versionName}</h2>
            <p className="text-[12px] text-[#64748B] mt-0.5">Accept by: <DeadlineCell acceptBy={agreement.acceptBy} /></p>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-[#94A3B8] hover:bg-[#F1F5F9] shrink-0"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-5 py-3 border-b border-[#E2E8F0] space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Sellers', value: counts?.sellers, tone: 'text-[#0F172A]' },
              { label: 'Accepted', value: counts?.accepted, tone: 'text-[#00A86B]' },
              { label: 'Pending', value: counts?.pending, tone: 'text-amber-700' },
            ].map(c => (
              <div key={c.label} className="rounded-xl border border-[#E2E8F0] px-3 py-2">
                <p className="text-[11px] text-[#64748B]">{c.label}</p>
                <p className={`text-[17px] font-bold ${c.tone}`}>{c.value ?? '—'}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-[#F1F5F9] p-0.5">
              {(['pending', 'accepted'] as const).map(s => (
                <button key={s} onClick={() => switchTab(s)}
                  className={`h-8 px-4 rounded-full text-[12px] font-semibold transition-colors ${state === s ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'}`}>
                  {s === 'pending' ? 'Not accepted' : 'Accepted'}
                </button>
              ))}
            </div>
            <form onSubmit={e => { e.preventDefault(); runSearch(); }} className="flex-1 min-w-[200px] flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input value={search} onChange={e => setSearch(e.target.value.slice(0, 60))} placeholder="Name, email, phone, company or seller ID"
                  className="w-full h-8 pl-8 pr-3 rounded-full border border-[#E2E8F0] text-[12px] focus:outline-none focus:border-[#00A86B]" />
              </div>
              <button type="submit" className="h-8 px-3.5 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] hover:bg-[#F8FAFC]">Search</button>
            </form>
            <button onClick={exportCsv} disabled={exporting}
              className="h-8 px-3.5 rounded-full bg-[#00A86B] text-white text-[12px] font-bold hover:bg-[#009B63] disabled:opacity-60 inline-flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto relative">
          {loading && <div className="absolute inset-0 bg-white/60 flex items-center justify-center z-10"><div className="w-7 h-7 border-[3px] border-[#E2E8F0] border-t-[#00A86B] rounded-full animate-spin" /></div>}
          {data && data.rows.length === 0 && !loading ? (
            <p className="text-center text-[13px] text-[#94A3B8] py-16">{state === 'pending' ? 'Every seller has accepted this version.' : 'No seller has accepted this version yet.'}</p>
          ) : (
            <table className="w-full text-left text-[12.5px]">
              <thead className="sticky top-0 bg-[#F8FAFC] text-[11px] uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="px-4 py-2">Seller</th>
                  <th className="px-4 py-2">Contact</th>
                  <th className="px-4 py-2">{state === 'pending' ? 'Read' : 'Accepted'}</th>
                </tr>
              </thead>
              <tbody>
                {(data?.rows || []).map(r => (
                  <tr key={r._id} className="border-t border-[#F1F5F9] align-top">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-[#0F172A] break-words">{r.company || r.fullname || '—'}</p>
                      <p className="text-[11.5px] text-[#64748B]">{r.fullname}{r.userId ? ` · ID ${r.userId}` : ''}</p>
                    </td>
                    <td className="px-4 py-2.5 text-[#475569]">
                      <p className="break-all">{r.email}</p>
                      <p>{r.phoneNumber}</p>
                    </td>
                    <td className="px-4 py-2.5 text-[#475569]">
                      {state === 'pending'
                        ? (r.isRead ? <span className="text-amber-700 font-semibold">Opened, not accepted</span> : <span className="text-[#94A3B8]">Not opened</span>)
                        : (
                          <>
                            <p>{fmtDateTime(r.acceptedAt)}</p>
                            <p className="text-[11.5px] text-[#64748B]">{r.acceptedVia === 'signup' ? 'At sign-up' : 'In the panel'}{r.acceptedIp ? ` · IP ${r.acceptedIp}` : ''}</p>
                          </>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {data && data.pages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-[#E2E8F0] text-[12px] text-[#64748B]">
            <span>Page {page} of {data.pages} · {data.total} sellers</span>
            <div className="flex gap-2">
              <button onClick={() => goPage(page - 1)} disabled={page <= 1 || loading} aria-label="Previous page"
                className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
              <button onClick={() => goPage(page + 1)} disabled={page >= data.pages || loading} aria-label="Next page"
                className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

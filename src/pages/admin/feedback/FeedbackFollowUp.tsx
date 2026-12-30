import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Phone, Mail, MessageCircle, Copy, Check, Headset, CalendarClock, UserRound } from 'lucide-react';
import { addFollowUp, currentAgent, fmtWhen, getFollowUps, METHOD_LABEL, OUTCOME, type ContactMethod, type FollowUp, type FollowUpOutcome } from './followUpStore';

/* Support follow-up on answered seller feedback: the team contacts the seller and records what happened.

   TODO(backend): store follow-ups on the server instead of this browser, e.g.
     GET  /feedback/admin/:id/follow-ups            → { followUps: FollowUp[] }
     POST /feedback/admin/:id/follow-ups { method, outcome, remark, nextFollowUpAt }  → { followUp }
   and return `latestFollowUp` on each row of GET /feedback/admin so the table needs no extra request.
   Until then follow-ups are kept in localStorage and are only visible on this browser. */

const digits = (p?: string) => (p || '').replace(/\D/g, '');
const waNumber = (p?: string) => { const d = digits(p); return d.length === 10 ? `91${d}` : d; };

type Seller = { name: string; email?: string; phone?: string; userId?: number; sentiment: string | null; note: string };

export function FollowUpDialog({ feedbackId, seller, onClose, onSaved }: {
  feedbackId: string; seller: Seller; onClose: () => void; onSaved: (list: FollowUp[]) => void;
}) {
  const [history, setHistory] = useState<FollowUp[]>(() => getFollowUps(feedbackId));
  const [method, setMethod] = useState<ContactMethod>(seller.phone ? 'call' : 'email');
  const [outcome, setOutcome] = useState<FollowUpOutcome>('connected');
  const [remark, setRemark] = useState('');
  const [next, setNext] = useState('');
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const copy = async () => {
    if (!seller.phone) return;
    try { await navigator.clipboard.writeText(seller.phone); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  };

  const save = () => {
    if (remark.trim().length < 3) { setErr('Add a short remark about the conversation.'); return; }
    if (outcome === 'callback' && !next) { setErr('Pick when to call back.'); return; }
    const f: FollowUp = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      method, outcome, remark: remark.trim(),
      nextFollowUpAt: next ? new Date(next).toISOString() : null,
      agent: currentAgent(), at: new Date().toISOString(),
    };
    addFollowUp(feedbackId, f);
    const list = [f, ...history];
    setHistory(list);
    onSaved(list);
    setRemark(''); setNext(''); setErr('');
  };

  const actionCls = 'h-9 px-3.5 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5 hover:border-[#00A86B] hover:text-[#00A86B] transition-colors';
  const disabledCls = 'opacity-40 pointer-events-none';

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="fu-title">
      <div className="absolute inset-0 bg-[#0F172A]/40" onClick={onClose} />
      <div className="relative w-full max-w-[560px] max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.25)]">
        {/* header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-[#F1F5F9]">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#E6F9F2] flex items-center justify-center shrink-0"><Headset className="w-5 h-5 text-[#00A86B]" /></span>
            <div className="min-w-0">
              <h3 id="fu-title" className="text-[16px] font-semibold text-[#0F172A]">Contact seller</h3>
              <p className="text-[12px] text-[#64748B] truncate">{seller.name}{seller.userId ? ` · ID ${seller.userId}` : ''}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9]"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {/* what the seller said */}
          <div className="rounded-xl bg-[#F8FAFC] border border-[#F1F5F9] px-3.5 py-3">
            <div className="text-[11px] font-medium text-[#64748B] mb-1">Seller's feedback{seller.sentiment ? ` · ${seller.sentiment}` : ''}</div>
            <p className="text-[12.5px] text-[#0F172A] whitespace-pre-wrap break-words">{seller.note || <span className="text-[#94A3B8]">No comment left</span>}</p>
          </div>

          {/* reach out */}
          <div>
            <div className="text-[12px] font-semibold text-[#0F172A] mb-2">Reach out</div>
            <div className="flex flex-wrap gap-2">
              <a href={seller.phone ? `tel:${seller.phone}` : undefined} onClick={() => setMethod('call')} className={`${actionCls} ${seller.phone ? '' : disabledCls}`}><Phone className="w-3.5 h-3.5" />Call</a>
              <a href={seller.phone ? `https://wa.me/${waNumber(seller.phone)}` : undefined} target="_blank" rel="noreferrer" onClick={() => setMethod('whatsapp')} className={`${actionCls} ${seller.phone ? '' : disabledCls}`}><MessageCircle className="w-3.5 h-3.5" />WhatsApp</a>
              <a href={seller.email ? `mailto:${seller.email}?subject=${encodeURIComponent('About your QuickPost feedback')}` : undefined} onClick={() => setMethod('email')} className={`${actionCls} ${seller.email ? '' : disabledCls}`}><Mail className="w-3.5 h-3.5" />Email</a>
              {seller.phone && (
                <button type="button" onClick={copy} className={actionCls}>{copied ? <Check className="w-3.5 h-3.5 text-[#00A86B]" /> : <Copy className="w-3.5 h-3.5" />}{copied ? 'Copied' : seller.phone}</button>
              )}
            </div>
          </div>

          {/* agent remark */}
          <div className="space-y-3">
            <div className="text-[12px] font-semibold text-[#0F172A]">Agent remark</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[11.5px] font-medium text-[#64748B]">Contacted via</span>
                <select value={method} onChange={e => setMethod(e.target.value as ContactMethod)}
                  className="mt-1 w-full h-10 px-3.5 rounded-full border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]">
                  {(Object.keys(METHOD_LABEL) as ContactMethod[]).map(m => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-[11.5px] font-medium text-[#64748B]">Outcome</span>
                <select value={outcome} onChange={e => setOutcome(e.target.value as FollowUpOutcome)}
                  className="mt-1 w-full h-10 px-3.5 rounded-full border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]">
                  {(Object.keys(OUTCOME) as FollowUpOutcome[]).map(o => <option key={o} value={o}>{OUTCOME[o].label}</option>)}
                </select>
              </label>
            </div>
            {outcome === 'callback' && (
              <label className="block">
                <span className="text-[11.5px] font-medium text-[#64748B]">Call back on</span>
                <input type="datetime-local" value={next} onChange={e => setNext(e.target.value)}
                  className="mt-1 w-full h-10 px-3.5 rounded-full border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
              </label>
            )}
            <label className="block">
              <span className="text-[11.5px] font-medium text-[#64748B]">Remark</span>
              <textarea value={remark} onChange={e => { setRemark(e.target.value); if (err) setErr(''); }} rows={3} maxLength={1000}
                placeholder="What was discussed, what the seller needs, and next steps"
                className="mt-1 w-full px-3.5 py-2.5 rounded-2xl border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] resize-none focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
            </label>
            {err && <p className="text-[12px] text-[#C2410C]">{err}</p>}
          </div>

          {/* history */}
          {history.length > 0 && (
            <div>
              <div className="text-[12px] font-semibold text-[#0F172A] mb-2">Previous follow-ups</div>
              <ol className="relative border-l border-[#E2E8F0] ml-1.5 space-y-3">
                {history.map(h => (
                  <li key={h.id} className="pl-4 relative">
                    <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-[#00A86B]" />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${OUTCOME[h.outcome].cls}`}>{OUTCOME[h.outcome].label}</span>
                      <span className="text-[11px] text-[#64748B]">{METHOD_LABEL[h.method]} · {fmtWhen(h.at)}</span>
                    </div>
                    <p className="mt-1 text-[12.5px] text-[#0F172A] whitespace-pre-wrap break-words">{h.remark}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1"><UserRound className="w-3 h-3" />{h.agent}</span>
                      {h.nextFollowUpAt && <span className="inline-flex items-center gap-1 text-[#C2410C]"><CalendarClock className="w-3 h-3" />Call back {fmtWhen(h.nextFollowUpAt)}</span>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#F1F5F9] bg-white rounded-b-2xl">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-full text-[13px] font-semibold text-[#475569] hover:bg-[#F1F5F9]">Close</button>
          <button type="button" onClick={save} className="h-9 px-5 rounded-full bg-[#00A86B] text-white text-[13px] font-semibold hover:bg-[#009660] transition-colors">Save remark</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCheck, MessageSquareWarning } from 'lucide-react';
import type { Notice } from './types';
import { ago } from './config';
import { escApi } from './escApi';
import { useEscAccess } from './ui';
import { getToken } from '../../utils/session';

/* Header bell for escalation updates (Operations, Sales, KAM, Technical). Polls like the Sales bell: every 45 s, every
   2 min in a background tab, and at once when the tab comes back. TODO(backend): switch to the server's push channel
   (SSE / WebSocket) when one exists — the contract is the same Notice list. */

const POLL = 45_000; const POLL_HIDDEN = 120_000;

/* Arrival chime: plays once when the person arrives (a new login, or returning after IDLE_MS without any activity)
   and escalation messages are unread at that moment. Never on every poll. If the browser blocks autoplay, it plays
   on the first click / key press instead. */
const IDLE_MS = 15 * 60_000;
const SOUND_SRC = '/sounds/escalation-alert.mp3';
const SESSION_KEY = 'qp_esc_chime_session';
// Short fingerprint so a fresh login (new token) counts as an arrival even in the same tab. Not stored in full.
const sessionMark = () => { const t = getToken() || ''; return t ? `${t.length}:${t.slice(-8)}` : ''; };

function playChime() {
  const a = new Audio(SOUND_SRC); a.volume = 0.6;
  const retry = () => { off(); void new Audio(SOUND_SRC).play().catch(() => undefined); };
  const off = () => { window.removeEventListener('pointerdown', retry); window.removeEventListener('keydown', retry); };
  a.play().catch(() => { window.addEventListener('pointerdown', retry, { once: true }); window.addEventListener('keydown', retry, { once: true }); });
}

export function EscalationBell() {
  const { allowed, loading, owner } = useEscAccess();
  const nav = useNavigate();
  const [items, setItems] = useState<Notice[]>([]); const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // armed = this load follows an arrival, so it may chime (once) if anything is unread.
  const armed = useRef(false);
  const load = useCallback(() => {
    escApi.notices().then(r => {
      setItems(r.data);
      // Employees only; the owner/admin account never chimes.
      if (armed.current) { armed.current = false; if (!owner && r.data.some(n => !n.read)) playChime(); }
    }).catch(() => undefined);
  }, [owner]);
  useEffect(() => {
    if (loading || !allowed || owner) return;
    const mark = sessionMark();
    if (mark && sessionStorage.getItem(SESSION_KEY) !== mark) { sessionStorage.setItem(SESSION_KEY, mark); armed.current = true; load(); }
    let last = Date.now();
    const act = () => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - last > IDLE_MS) { armed.current = true; load(); }
      last = now;
    };
    const evs = ['pointerdown', 'keydown', 'mousemove', 'wheel', 'touchstart', 'visibilitychange'] as const;
    evs.forEach(e => (e === 'visibilitychange' ? document : window).addEventListener(e, act, { passive: true }));
    return () => evs.forEach(e => (e === 'visibilitychange' ? document : window).removeEventListener(e, act));
  }, [allowed, loading, load]);
  useEffect(() => {
    if (loading || !allowed) return;
    load();
    let t = window.setInterval(load, document.hidden ? POLL_HIDDEN : POLL);
    const vis = () => { window.clearInterval(t); if (!document.hidden) load(); t = window.setInterval(load, document.hidden ? POLL_HIDDEN : POLL); };
    document.addEventListener('visibilitychange', vis);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [allowed, loading, owner, load]);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  if (loading || !allowed) return null;
  const unread = items.filter(n => !n.read).length;
  const go = (n: Notice) => { setOpen(false); if (!n.read) { void escApi.markRead([n.id]); setItems(xs => xs.map(x => x.id === n.id ? { ...x, read: true } : x)); } nav(`/admin/escalations/${n.escId}`); };
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(o => !o)} aria-label={`Escalation updates${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} title="Escalation updates"
        className={`w-10 h-10 rounded-[14px] border flex items-center justify-center relative ${open ? 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A]' : 'bg-white border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'}`}>
        <MessageSquareWarning className="w-[18px] h-[18px]" />
        {unread > 0 && <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#00A86B] text-white text-[10px] font-bold leading-[18px] text-center border-2 border-white">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 z-50 w-[360px] max-w-[calc(100vw-24px)] bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_16px_40px_rgba(15,23,42,0.16)]">
          <div className="px-4 h-12 flex items-center justify-between border-b border-[#EEF2F6]">
            <span className="text-[14px] font-semibold text-[#0F172A]">Escalation updates</span>
            {unread > 0 && <button type="button" onClick={() => { void escApi.markRead('all'); setItems(xs => xs.map(x => ({ ...x, read: true }))); }} className="text-[12px] font-semibold text-[#00A86B] inline-flex items-center gap-1 hover:underline"><CheckCheck className="w-3.5 h-3.5" />Mark all read</button>}
          </div>
          <div className="max-h-[380px] overflow-y-auto divide-y divide-[#EEF2F6]">
            {!items.length ? <p className="px-4 py-8 text-center text-[12.5px] text-[#64748B]">No escalation updates yet. Updates on escalations you raised or follow appear here.</p>
              : items.map(n => (
                <button key={n.id} type="button" onClick={() => go(n)} className={`w-full text-left px-4 py-3 flex gap-2.5 hover:bg-[#F8FAFC] ${n.read ? '' : 'bg-[#F0FDF4]/50'}`}>
                  <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${n.read ? 'bg-transparent' : 'bg-[#00A86B]'}`} />
                  <span className="min-w-0">
                    <span className={`block text-[12.5px] leading-snug ${n.read ? 'text-[#475569]' : 'text-[#0F172A] font-medium'}`}>{n.text}</span>
                    <span className="block mt-0.5 text-[11px] text-[#94A3B8]">{n.code} · {ago(n.at)}</span>
                  </span>
                </button>
              ))}
          </div>
          <button type="button" onClick={() => { setOpen(false); nav('/admin/escalations?tab=mine'); }} className="w-full h-10 border-t border-[#EEF2F6] text-[12.5px] font-semibold text-[#475569] hover:text-[#0F172A]">Open Escalations</button>
        </div>
      )}
    </div>
  );
}

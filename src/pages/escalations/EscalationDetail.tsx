import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, ArrowRightLeft, Bell, BellOff, Bot, Check, ChevronDown, ChevronUp, Clock, Copy, Paperclip, RotateCcw, Send, Sparkles, Truck, UserPlus, XCircle, Flag,
} from 'lucide-react';
import type { Activity, ActivityType, EscStatus, Escalation, Priority } from './types';
import {
  CANCEL_REASONS, DEPTS, ESCALATION_CHANNELS, NEEDS_REMARKS, PRIORITIES, PRIORITY_META, RESOLUTION_CATEGORIES, STATUS_META, TERMINAL, TRANSITIONS,
  catOf, fmtDate, fmtDateTime, fmtTime, isActive, isCourierIssue, milestones, ymdIst,
} from './config';
import { errMsg, escApi, newKey } from './escApi';
import { useEscModals } from './actions';
import { CopyBtn, DotMenu, Empty, ErrorBox, EscPage, Field, Modal, PriorityMark, SlaText, Spinner, StatusBadge, amFollowing, card, fieldCls, ghostBtn, istLocal, fromLocal, labelCls, primaryBtn, tnum, useEscAccess, useLoad } from './ui';
import { useToast } from '../../hooks/useToast';
import { Toast } from '../../components/ui/Toast';

export function EscalationDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate(); const loc = useLocation(); const [sp, setSp] = useSearchParams();
  const acc = useEscAccess();
  const { toast, showToast, closeToast } = useToast();
  const [tick, setTick] = useState(0);
  const d = useLoad(() => escApi.get(id), [id, tick]);
  const reload = (msg?: string) => { if (msg) showToast('success', msg); setTick(t => t + 1); };
  const modals = useEscModals(m => reload(m), acc.canAssignAnyone);
  const [prioOpen, setPrioOpen] = useState(false); const [cancelOpen, setCancelOpen] = useState(false);
  useEffect(() => { const t = (loc.state as { toast?: string } | null)?.toast; if (t) { showToast('success', t); nav(loc.pathname + loc.search, { replace: true, state: null }); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const backTo = `/admin/escalations${sessionStorage.getItem('qp_esc_list_search') ? `?${sessionStorage.getItem('qp_esc_list_search')}` : ''}`;
  const back = <Link to={backTo} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#64748B] hover:text-[#0F172A]"><ArrowLeft className="w-3.5 h-3.5" />Back to Escalations</Link>;

  if (d.error) return <EscPage title="Escalation" back={back}><ErrorBox message={d.error} onRetry={d.reload} /></EscPage>;
  if (!d.data) return <EscPage title={<span className="inline-block w-64 h-6 rounded bg-[#F1F5F9] animate-pulse" />} back={back}><DetailSkeleton /></EscPage>;
  const { escalation: e, activity, related } = d.data;
  const following = amFollowing(e);
  const presetStatus = (sp.get('status') as EscStatus | null);

  const follow = async () => { try { await escApi.follow(e.id, !following); reload(following ? 'Stopped following' : 'Following — you will be notified of updates'); } catch (x) { showToast('error', errMsg(x)); } };
  const more = [
    { label: 'Assign employee', icon: UserPlus, onClick: () => modals.open('assign', e), hidden: !acc.canManage(e) || !isActive(e.status) },
    { label: 'Change priority', icon: Flag, onClick: () => setPrioOpen(true), hidden: !acc.canManage(e) || !isActive(e.status) },
    { label: 'Schedule follow-up', icon: Clock, onClick: () => modals.open('follow_up', e), hidden: !isActive(e.status) },
    { label: 'Send reminder', icon: Send, onClick: () => modals.open('remind', e), hidden: !isActive(e.status) || e.assignedTo?.id === 'me' },
    { label: 'View shipment', icon: Truck, onClick: () => window.open(`/admin/tracking?awb=${encodeURIComponent(e.awb!)}`, '_blank'), hidden: !e.awb },
    { label: 'Copy escalation ID', icon: Copy, onClick: () => { navigator.clipboard?.writeText(e.code); showToast('success', `${e.code} copied`); } },
    { label: 'Request reopening', icon: RotateCcw, onClick: () => modals.open('reopen_request', e), hidden: !(e.status === 'resolved' || e.status === 'closed') || acc.canReopen(e) },
    { label: 'Cancel escalation', icon: XCircle, onClick: () => setCancelOpen(true), danger: true, hidden: !TRANSITIONS[e.status].includes('cancelled') || !(acc.canManage(e) || e.raisedBy.id === 'me') },
  ];

  return (
    <EscPage back={back} sample={d.sample}
      title={<span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">{e.subcategory}<span className="text-[13px] font-medium text-[#64748B] inline-flex items-center" style={tnum}>{e.code}<CopyBtn text={e.code} label="Copy ID" /></span><StatusBadge s={e.status} /><PriorityMark p={e.priority} /></span>}
      actions={<>
        <button type="button" onClick={follow} disabled={e.raisedBy.id === 'me'} title={e.raisedBy.id === 'me' ? 'You raised this, so you always receive updates' : undefined}
          className={`${ghostBtn} ${following ? '!text-[#00A86B] !border-[#00A86B]/40' : ''}`}>{following ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}{following ? 'Following' : 'Follow'}</button>
        {acc.canTransfer(e) && <button type="button" className={ghostBtn} onClick={() => modals.open('transfer', e)}><ArrowRightLeft className="w-4 h-4" />Transfer</button>}
        <div className="h-9 rounded-full border border-[#E2E8F0] bg-white inline-flex items-center px-0.5"><DotMenu items={more} label="More actions" /></div>
      </>}>
      {e.suggestion && isActive(e.status) && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5">
          <Sparkles className="w-4 h-4 mt-0.5 text-[#047857] shrink-0" />
          <p className="flex-1 text-[12.5px] text-[#065F46]"><b>Shipment update:</b> {e.suggestion}</p>
          {acc.canManage(e) && TRANSITIONS[e.status].includes('resolved') && <button type="button" onClick={() => setSp({ status: 'resolved' }, { replace: true })} className="text-[12px] font-semibold text-[#047857] hover:underline whitespace-nowrap">Resolve</button>}
        </div>
      )}

      <ShipmentStrip e={e} />
      <Tracker e={e} activity={activity} />

      <div className="grid lg:grid-cols-2 gap-4 items-stretch">
        <Timeline items={activity} />
        <UpdatePanel key={`${e.id}-${e.status}-${presetStatus ?? ''}`} e={e} preset={presetStatus} canManage={acc.canManage(e)} canReopen={acc.canReopen(e)}
            onDone={msg => { setSp({}, { replace: true }); reload(msg); }} onError={m => showToast('error', m)} onRequestReopen={() => modals.open('reopen_request', e)} />
      </div>
          {related.length > 0 && (
            <div className={card}>
              <p className="px-4 py-2.5 text-[12px] font-semibold text-[#475569] border-b border-[#F1F5F9]">Other escalations on this AWB</p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 divide-[#F1F5F9]">
                {related.map(r => (
                  <Link key={r.id} to={`/admin/escalations/${r.id}`} className="px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-[#FAFBFC]">
                    <span className="min-w-0"><span className="block text-[12.5px] font-semibold text-[#0F172A]">{r.code}</span><span className="block text-[11.5px] text-[#64748B] truncate">{catOf(r.category).label} · {r.subcategory}</span></span>
                    <StatusBadge s={r.status} />
                  </Link>
                ))}
              </div>
            </div>
          )}

      <PriorityModal open={prioOpen} e={e} onClose={() => setPrioOpen(false)} onDone={m => { setPrioOpen(false); reload(m); }} />
      <CancelModal open={cancelOpen} e={e} onClose={() => setCancelOpen(false)} onDone={m => { setCancelOpen(false); reload(m); }} />
      {modals.modals}
      <Toast toast={toast} onClose={closeToast} />
    </EscPage>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-[74px] rounded-2xl bg-[#F1F5F9] animate-pulse" />
      <div className="h-[92px] rounded-2xl bg-[#F1F5F9] animate-pulse" />
      <div className="grid lg:grid-cols-[1.65fr_1fr] gap-4"><div className="h-80 rounded-2xl bg-[#F1F5F9] animate-pulse" /><div className="h-80 rounded-2xl bg-[#F1F5F9] animate-pulse" /></div>
    </div>
  );
}

/* ---------- shipment strip ---------- */
function Cell({ k, children, copy }: { k: string; children: ReactNode; copy?: string | null }) {
  return (
    <div className="min-w-[150px] flex-1 px-4 py-2.5 border-r border-[#F1F5F9] last:border-r-0">
      <div className="text-[11px] text-[#64748B] whitespace-nowrap">{k}</div>
      <div className="mt-0.5 flex items-center gap-0.5 text-[13px] font-semibold text-[#0F172A] min-w-0"><span className="truncate" style={tnum}>{children}</span>{copy && <CopyBtn text={copy} />}</div>
    </div>
  );
}
function ShipmentStrip({ e }: { e: Escalation }) {
  const [open, setOpen] = useState(false);
  const s = e.shipment;
  const overdue = s?.edd && s.status !== 'delivered' && ymdIst(s.edd) < ymdIst(new Date().toISOString());
  return (
    <div className={card}>
      <div className="flex flex-wrap">
        <Cell k="AWB" copy={e.awb}>{e.awb ? <Link to={`/admin/tracking?awb=${encodeURIComponent(e.awb)}`} target="_blank" className="text-[#00A86B] hover:underline">{e.awb}</Link> : (e.reference ?? 'No AWB')}</Cell>
        <Cell k="Order ID" copy={e.orderId}>{e.orderId ?? '—'}</Cell>
        <Cell k="Courier">{e.courier ?? '—'}</Cell>
        <Cell k="Shipment status">{s?.statusLabel ?? '—'}</Cell>
        <Cell k="EPD">{fmtDate(s?.epd)}</Cell>
        <Cell k="EDD"><span className={overdue ? 'text-[#B91C1C]' : ''}>{fmtDate(s?.edd)}</span></Cell>
        <Cell k="Raised by">{e.raisedBy.id === 'me' ? 'You' : e.raisedBy.name} <span className="font-normal text-[#64748B]">· {e.raisedBy.dept}</span></Cell>
        <Cell k="Assigned to">{e.assignedTo ? (e.assignedTo.id === 'me' ? 'You' : e.assignedTo.name) : <span className="italic text-[#94A3B8] font-medium">Unassigned</span>} <span className="font-normal text-[#64748B]">· {e.assignedDept}</span></Cell>
        <Cell k="Next follow-up"><span className={e.nextFollowUpAt && new Date(e.nextFollowUpAt) < new Date() && isActive(e.status) ? 'text-[#B91C1C]' : ''}>{e.nextFollowUpAt ? fmtDateTime(e.nextFollowUpAt) : '—'}</span></Cell>
      </div>
      {open && (
        <div className="px-4 py-3 border-t border-[#F1F5F9] grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3 text-[12.5px]">
          <KV k="Seller">{e.sellerName} <span className="text-[#64748B]">({e.sellerId})</span></KV>
          <KV k="Category">{catOf(e.category).label} · {e.subcategory}</KV>
          <KV k="Payment mode">{s?.paymentMode ?? '—'}</KV>
          <KV k="Booked / picked">{fmtDate(s?.createdAt)} / {fmtDate(s?.pickedAt)}</KV>
          <KV k="SLA"><SlaText e={e} /></KV>
          <KV k="Courier ticket">{e.courierTicketId ?? '—'}</KV>
          <KV k="Requested action">{e.requestedAction ?? '—'}</KV>
          <KV k="Customer availability">{e.customerAvailability ?? '—'}</KV>
          <div className="sm:col-span-2"><KV k="Complaint">{e.description}</KV></div>
          {e.sellerRemarks && <div className="sm:col-span-2"><KV k="Seller remarks">{e.sellerRemarks}</KV></div>}
          {e.courierRemarks && <div className="sm:col-span-2"><KV k="Remarks for courier (shared in courier reports)">{e.courierRemarks}</KV></div>}
          {e.resolution && <div className="sm:col-span-2"><KV k="Resolution">{e.resolution.category} — {e.resolution.summary}</KV></div>}
        </div>
      )}
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="w-full h-8 border-t border-[#F1F5F9] text-[12px] font-semibold text-[#64748B] hover:text-[#0F172A] inline-flex items-center justify-center gap-1">
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}{open ? 'Hide details' : 'Shipment & complaint details'}
      </button>
    </div>
  );
}
const KV = ({ k, children }: { k: string; children: ReactNode }) => <div className="min-w-0"><div className="text-[11px] text-[#64748B]">{k}</div><div className="text-[#0F172A] mt-0.5 break-words">{children}</div></div>;

/* ---------- milestone tracker ---------- */
function Tracker({ e, activity }: { e: Escalation; activity: Activity[] }) {
  const ms = milestones(e, activity);
  const cancelled = e.status === 'cancelled';
  return (
    <div className={`${card} px-5 py-4`}>
      {(e.reopenCount > 0 || cancelled || e.transferCount > 0) && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {e.reopenCount > 0 && <span className="h-[22px] px-2 rounded-md bg-[#FFF7ED] border border-[#FED7AA] text-[11px] font-semibold text-[#C2410C] inline-flex items-center gap-1"><RotateCcw className="w-3 h-3" />Reopened {e.reopenCount}×</span>}
          {e.transferCount > 0 && <span className="h-[22px] px-2 rounded-md bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-semibold text-[#475569] inline-flex items-center gap-1"><ArrowRightLeft className="w-3 h-3" />Transferred {e.transferCount}×</span>}
          {cancelled && <span className="h-[22px] px-2 rounded-md bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-semibold text-[#475569] inline-flex items-center gap-1"><XCircle className="w-3 h-3" />Cancelled</span>}
        </div>
      )}
      <ol className="flex items-start" aria-label="Escalation progress">
        {ms.map((m, i) => {
          const done = m.state === 'done'; const cur = m.state === 'current'; const skip = m.state === 'skipped';
          const nextDone = i < ms.length - 1 && (ms[i + 1].state === 'done' || ms[i + 1].state === 'current' || ms[i + 1].state === 'skipped');
          return (
            <li key={m.key} className="flex-1 min-w-0 relative" title={m.hint ?? (m.at ? `${m.label} · ${fmtDateTime(m.at)}` : m.label)}>
              {i < ms.length - 1 && <span className={`absolute top-[11px] left-[calc(50%+14px)] right-[calc(-50%+14px)] h-[2px] rounded-full ${nextDone ? 'bg-[#00A86B]' : 'bg-[#E2E8F0]'} ${skip ? 'bg-[repeating-linear-gradient(90deg,#00A86B_0_4px,transparent_4px_8px)]' : ''}`} />}
              <div className="flex flex-col items-center text-center px-1">
                <span className={`relative z-[1] w-6 h-6 rounded-full flex items-center justify-center ${done ? 'bg-[#00A86B] text-white' : cur ? 'bg-white border-2 border-[#00A86B]' : skip ? 'bg-white border-2 border-dashed border-[#CBD5E1]' : 'bg-white border-2 border-[#E2E8F0]'}`}>
                  {done ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : cur ? <span className="w-2 h-2 rounded-full bg-[#00A86B] animate-pulse" /> : null}
                </span>
                <span className={`mt-1.5 text-[12px] font-semibold leading-tight ${done || cur ? 'text-[#0F172A]' : 'text-[#94A3B8]'}`}>{m.label}</span>
                <span className="text-[11px] text-[#64748B] leading-tight mt-0.5 hidden sm:block" style={tnum}>{skip ? 'Skipped' : m.at ? `${fmtDate(m.at).slice(0, 6)}, ${fmtTime(m.at)}` : cur ? 'Current' : ''}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------- timeline ---------- */
const FILTERS: { key: string; label: string; test: (a: Activity) => boolean }[] = [
  { key: 'all', label: 'All activity', test: () => true },
  { key: 'updates', label: 'Updates', test: a => ['update', 'seller', 'follow_up', 'reminder', 'reopen_request'].includes(a.type) },
  { key: 'status', label: 'Status changes', test: a => ['status', 'resolution', 'reopen', 'created', 'priority'].includes(a.type) },
  { key: 'transfers', label: 'Transfers', test: a => a.type === 'transfer' || a.type === 'assign' },
  { key: 'courier', label: 'Courier responses', test: a => a.type === 'courier' || a.to === 'escalated_courier' },
  { key: 'files', label: 'Attachments', test: a => !!a.attachments?.length },
];
const TYPE_LABEL: Partial<Record<ActivityType, string>> = {
  created: 'Raised the escalation', status: 'Changed status', transfer: 'Transferred', assign: 'Assignment', courier: 'Courier response', seller: 'Seller communication',
  follow_up: 'Follow-up', reminder: 'Reminder', follow: 'Following', priority: 'Priority changed', warning: 'Warning acknowledged', resolution: 'Resolved', reopen: 'Reopened', reopen_request: 'Reopen requested',
};
function Timeline({ items }: { items: Activity[] }) {
  const [f, setF] = useState('all');
  const list = items.filter(FILTERS.find(x => x.key === f)!.test);
  const groups = useMemo(() => {
    const g: { day: string; rows: Activity[] }[] = [];
    list.forEach(a => { const d = ymdIst(a.at); const last = g[g.length - 1]; if (last?.day === d) last.rows.push(a); else g.push({ day: d, rows: [a] }); });
    return g;
  }, [list]);
  const todayKey = ymdIst(new Date().toISOString());
  return (
    <div className={`${card} h-full flex flex-col min-h-0 max-h-[560px] lg:max-h-none lg:[contain:size] lg:min-h-[480px]`}>
      <div className="shrink-0 border-b border-[#F1F5F9]">
        <div className="px-5 h-[52px] flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold text-[#0F172A]">Activity history</h2>
          <span className="text-[11.5px] text-[#64748B]" style={tnum}>{list.length} {list.length === 1 ? 'entry' : 'entries'}</span>
        </div>
        <div className="px-5 pb-3 -mt-1 flex gap-1.5 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Filter activity">
          {FILTERS.map(x => <button key={x.key} role="tab" aria-selected={f === x.key} type="button" onClick={() => setF(x.key)}
            className={`shrink-0 h-8 px-3 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors ${f === x.key ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'}`}>{x.label}</button>)}
        </div>
      </div>
      {!list.length ? <Empty title="Nothing here yet" hint="Updates, status changes and transfers appear as they happen." /> : (
        <div className="px-5 py-3 flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]">
          {groups.map(g => (
            <div key={g.day}>
              <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#94A3B8] py-1.5">{g.day === todayKey ? 'Today' : fmtDate(g.rows[0].at)}</div>
              <ol className="relative">
                {g.rows.map((a, i) => <TimelineItem key={a.id} a={a} last={i === g.rows.length - 1} />)}
              </ol>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
function TimelineItem({ a, last }: { a: Activity; last: boolean }) {
  const sys = !a.by; const warn = a.type === 'warning';
  const statusLine = (a.type === 'status' || a.type === 'resolution' || a.type === 'reopen') && a.to && STATUS_META[a.to as EscStatus];
  const initials = a.by ? a.by.name.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase() : '';
  const minor = a.type === 'follow' || a.type === 'assign' || a.type === 'priority' || a.type === 'follow_up' || a.type === 'reminder';
  return (
    <li className="relative flex gap-3 pb-4">
      {!last && <span className="absolute left-[13px] top-8 bottom-0 w-px bg-[#F1F5F9]" />}
      <span className={`relative z-[1] w-[27px] h-[27px] shrink-0 rounded-full inline-flex items-center justify-center text-[10.5px] font-semibold ${sys ? 'bg-[#EFF6FF] text-[#1D4ED8]' : warn ? 'bg-[#FFFBEB] text-[#B45309]' : a.type === 'courier' ? 'bg-[#FFF7ED] text-[#C2410C]' : 'bg-[#F1F5F9] text-[#475569]'}`}>
        {sys ? <Bot className="w-3.5 h-3.5" /> : warn ? <AlertTriangle className="w-3.5 h-3.5" /> : a.type === 'courier' ? <Truck className="w-3.5 h-3.5" /> : initials}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex flex-wrap items-baseline gap-x-1.5 text-[12.5px]">
          <span className="font-semibold text-[#0F172A]">{sys ? 'System' : a.by!.id === 'me' ? 'You' : a.by!.name}</span>
          {!sys && <span className="text-[#64748B]">· {a.by!.dept}</span>}
          <span className="text-[#94A3B8]" style={tnum}>· {fmtTime(a.at)}</span>
          {TYPE_LABEL[a.type] && a.type !== 'update' && <span className="text-[11px] font-semibold text-[#64748B] bg-[#F1F5F9] rounded px-1.5 h-[18px] inline-flex items-center">{TYPE_LABEL[a.type]}</span>}
        </div>
        {statusLine && <div className="mt-1 text-[12px] text-[#475569] flex items-center gap-1.5">{a.from && STATUS_META[a.from as EscStatus] && <><StatusBadge s={a.from as EscStatus} /><span>→</span></>}<StatusBadge s={a.to as EscStatus} /></div>}
        {a.type === 'transfer' && a.from && <div className="mt-1 text-[12px] text-[#475569]">{a.from} → <b className="text-[#0F172A]">{a.to}</b></div>}
        <p className={`mt-1 text-[13px] leading-relaxed whitespace-pre-wrap break-words ${minor ? 'text-[#475569]' : 'text-[#0F172A]'}`}>{a.text}</p>
        {a.fields && Object.keys(a.fields).length > 0 && (
          <dl className="mt-1.5 grid sm:grid-cols-2 gap-x-4 gap-y-1 rounded-lg bg-[#F8FAFC] px-3 py-2 text-[12px]">
            {Object.entries(a.fields).map(([k, v]) => <div key={k} className="flex gap-1.5 min-w-0"><dt className="text-[#64748B] shrink-0">{k}:</dt><dd className="text-[#0F172A] font-medium truncate" title={v}>{v}</dd></div>)}
          </dl>
        )}
        {a.attachments?.length ? <div className="mt-1.5 flex flex-wrap gap-1.5">{a.attachments.map(f => <span key={f} className="h-6 px-2 rounded-md border border-[#E2E8F0] text-[11.5px] text-[#334155] inline-flex items-center gap-1"><Paperclip className="w-3 h-3 text-[#94A3B8]" />{f}</span>)}</div> : null}
      </div>
    </li>
  );
}

/* ---------- update panel with status-specific fields ---------- */
type F = Record<string, string>;
function UpdatePanel({ e, preset, canManage, canReopen, onDone, onError, onRequestReopen }: { e: Escalation; preset: EscStatus | null; canManage: boolean; canReopen: boolean; onDone: (m: string) => void; onError: (m: string) => void; onRequestReopen: () => void }) {
  const allowed = TRANSITIONS[e.status].filter(s => (s === 'reopened' ? canReopen : canManage));
  const [status, setStatus] = useState<EscStatus | ''>(preset && allowed.includes(preset) ? preset : '');
  const [type, setType] = useState<'note' | 'courier' | 'seller' | 'technical'>(e.assignedDept === 'Technical' ? 'technical' : 'note');
  const [remarks, setRemarks] = useState(''); const [fu, setFu] = useState(''); const [files, setFiles] = useState<string[]>([]);
  const [f, setF] = useState<F>({ channel: ESCALATION_CHANNELS[0], escalatedAt: istLocal(new Date()), sellerInformed: 'Yes', resDate: new Date().toISOString().slice(0, 10), reopenPriority: e.priority, reopenDept: e.assignedDept, contacted: 'Yes', contactChannel: 'Phone' });
  const [busy, setBusy] = useState(false); const [tried, setTried] = useState(false);
  const key = useRef(newKey()); const fileRef = useRef<HTMLInputElement>(null);
  const setK = (k: string) => (v: string) => setF(x => ({ ...x, [k]: v }));
  const terminalAfter = status && TERMINAL.includes(status);
  const needs = status ? NEEDS_REMARKS.includes(status) : true;
  const minLen = needs ? 5 : 3;

  const errors: F = {};
  if (remarks.trim().length < minLen) errors.remarks = status ? 'Add meaningful remarks for this change' : 'Write an update';
  if (status === 'escalated_courier' && !f.ticket?.trim()) errors.ticket = 'Courier ticket ID is required';
  if ((status === 'resolved' || status === 'resolution_provided') && !f.resCategory) errors.resCategory = 'Select a resolution category';
  if ((status === 'resolved' || status === 'resolution_provided') && (f.resSummary?.trim().length ?? 0) < 10) errors.resSummary = 'Summarise the resolution';
  if (status === 'reopened' && !f.reopenReason?.trim()) errors.reopenReason = 'Reopening reason is required';
  if (status === 'cancelled' && !f.cancelReason) errors.cancelReason = 'Select a reason';
  if (status === 'awaiting_seller' && !f.infoRequired?.trim()) errors.infoRequired = 'What do you need from the seller?';
  if (fu && new Date(fu).getTime() < Date.now()) errors.fu = 'Pick a future time';
  const valid = !Object.keys(errors).length;
  const E = (k: string) => (tried ? errors[k] : undefined);

  async function post() {
    setTried(true); if (!valid || busy) return; setBusy(true);
    const fields: F = {};
    const add = (k: string, v?: string) => { if (v?.trim()) fields[k] = v.trim(); };
    if (status === 'escalated_courier') { add('Courier', e.courier ?? ''); add('Courier ticket', f.ticket); add('Channel', f.channel); add('Escalated at', f.escalatedAt ? fmtDateTime(new Date(f.escalatedAt).toISOString()) : ''); add('Expected response', f.expected ? fmtDate(new Date(f.expected).toISOString()) : ''); }
    if (status === 'awaiting_courier') { add('Latest courier response', f.courierResponse); }
    if (status === 'awaiting_seller') { add('Information required', f.infoRequired); add('Seller contacted', f.contacted); add('Contact channel', f.contactChannel); }
    if (status === 'in_progress') { add('Action taken', f.action); add('Findings', f.findings); add('Expected resolution', f.expRes ? fmtDate(new Date(f.expRes).toISOString()) : ''); }
    if (status === 'resolved' || status === 'resolution_provided') { add('Resolution', f.resCategory); add('Final shipment status', e.shipment?.statusLabel ?? ''); add('Seller informed', f.sellerInformed); add('Resolution date', f.resDate ? fmtDate(new Date(f.resDate).toISOString()) : ''); }
    if (status === 'reopened') { add('Reopening reason', f.reopenReason); add('Previous resolution', e.resolution ? `${e.resolution.category} — ${e.resolution.summary}` : ''); add('Current concern', f.concern); }
    if (status === 'cancelled') add('Cancellation reason', f.cancelReason);
    if (type === 'courier' && !status) add('Source', `${e.courier ?? 'Courier'} response`);
    try {
      await escApi.update(e.id, {
        status: status || undefined, type, remarks: remarks.trim(), fields, attachments: files, idempotencyKey: key.current,
        courierTicketId: status === 'escalated_courier' ? f.ticket?.trim() : undefined, courierRemarks: f.courierRemarks?.trim() || undefined,
        nextFollowUpAt: terminalAfter ? undefined : fu ? fromLocal(fu) : undefined,
        resolution: status === 'resolved' || status === 'resolution_provided' ? { category: f.resCategory, summary: f.resSummary.trim() } : undefined,
        priority: status === 'reopened' ? f.reopenPriority as Priority : undefined, assignedDept: status === 'reopened' ? f.reopenDept as Escalation['assignedDept'] : undefined,
      });
      key.current = newKey(); onDone(status ? `Status changed to ${STATUS_META[status].label}` : 'Update posted');
    } catch (x) { onError(errMsg(x)); } finally { setBusy(false); }
  }

  return (
    <div className={`${card} h-full flex flex-col`}>
      <div className="px-5 h-[52px] shrink-0 border-b border-[#F1F5F9] flex items-center justify-between"><h2 className="text-[14px] font-semibold text-[#0F172A]">Add update</h2><span className="text-[11.5px] text-[#64748B]">Notifies raiser & followers</span></div>
      <div className="p-5 space-y-3 flex-1 flex flex-col [&>*:last-child]:mt-auto">
        <div>
          <span className={labelCls}>Status</span>
          <div className="flex items-center gap-2">
            <StatusBadge s={e.status} />
            {allowed.length > 0 && <><span className="text-[#94A3B8] text-[12px]">→</span>
              <select aria-label="Change status" className={`${fieldCls} !h-9 flex-1`} value={status} onChange={x => { setStatus(x.target.value as EscStatus); setTried(false); }}>
                <option value="">Keep current status</option>{allowed.map(s => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
              </select></>}
          </div>
          {!canManage && isActive(e.status) && <p className="mt-1 text-[11.5px] text-[#64748B]">{e.assignedDept} manages the status. You can add updates and evidence.</p>}
          {(e.status === 'resolved' || e.status === 'closed') && !canReopen && <button type="button" onClick={onRequestReopen} className="mt-1 text-[12px] font-semibold text-[#C2410C] hover:underline">Request reopening</button>}
        </div>

        {!status && (
          <Field label="Update type">
            <select className={fieldCls} value={type} onChange={x => setType(x.target.value as typeof type)}>
              <option value="note">Internal update</option><option value="seller">Seller communication</option>{isCourierIssue(e) && <option value="courier">Courier response</option>}<option value="technical">Technical investigation</option>
            </select>
          </Field>
        )}

        {status === 'escalated_courier' && <Group>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Courier partner"><input className={`${fieldCls} bg-[#F8FAFC]`} readOnly value={e.courier ?? '—'} /></Field>
            <Field label="Courier ticket ID" required error={E('ticket')}><input className={fieldCls} value={f.ticket ?? ''} onChange={x => setK('ticket')(x.target.value)} /></Field>
            <Field label="Escalation channel"><select className={fieldCls} value={f.channel} onChange={x => setK('channel')(x.target.value)}>{ESCALATION_CHANNELS.map(c => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Escalated at"><input type="datetime-local" className={fieldCls} value={f.escalatedAt} max={istLocal(new Date())} onChange={x => setK('escalatedAt')(x.target.value)} /></Field>
            <div className="col-span-2"><Field label="Expected response date"><input type="date" className={fieldCls} value={f.expected ?? ''} min={new Date().toISOString().slice(0, 10)} onChange={x => setK('expected')(x.target.value)} /></Field></div>
          </div>
          <Field label="Remarks for the courier (shared in courier CSV)"><textarea className={`${fieldCls} !h-16 py-2`} value={f.courierRemarks ?? e.courierRemarks ?? ''} onChange={x => setK('courierRemarks')(x.target.value)} maxLength={500} /></Field>
        </Group>}
        {status === 'awaiting_courier' && <Group><Field label="Latest courier response"><textarea className={`${fieldCls} !h-16 py-2`} value={f.courierResponse ?? ''} onChange={x => setK('courierResponse')(x.target.value)} /></Field></Group>}
        {status === 'awaiting_seller' && <Group>
          <Field label="Information required" required error={E('infoRequired')}><input className={fieldCls} value={f.infoRequired ?? ''} onChange={x => setK('infoRequired')(x.target.value)} placeholder="e.g. Customer's alternate number" /></Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Seller contacted"><select className={fieldCls} value={f.contacted} onChange={x => setK('contacted')(x.target.value)}><option>Yes</option><option>No</option></select></Field>
            <Field label="Contact channel"><select className={fieldCls} value={f.contactChannel} onChange={x => setK('contactChannel')(x.target.value)}>{['Phone', 'WhatsApp', 'Email', 'Support ticket'].map(c => <option key={c}>{c}</option>)}</select></Field>
          </div>
        </Group>}
        {status === 'in_progress' && <Group>
          <Field label="Action taken"><input className={fieldCls} value={f.action ?? ''} onChange={x => setK('action')(x.target.value)} /></Field>
          <Field label="Current findings"><input className={fieldCls} value={f.findings ?? ''} onChange={x => setK('findings')(x.target.value)} /></Field>
          <Field label="Expected resolution"><input type="date" className={fieldCls} value={f.expRes ?? ''} min={new Date().toISOString().slice(0, 10)} onChange={x => setK('expRes')(x.target.value)} /></Field>
        </Group>}
        {(status === 'resolved' || status === 'resolution_provided') && <Group>
          <Field label="Resolution category" required error={E('resCategory')}><select className={fieldCls} value={f.resCategory ?? ''} onChange={x => setK('resCategory')(x.target.value)}><option value="">Select</option>{RESOLUTION_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Resolution summary" required error={E('resSummary')}><textarea className={`${fieldCls} !h-16 py-2`} value={f.resSummary ?? ''} onChange={x => setK('resSummary')(x.target.value)} maxLength={1000} /></Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Final shipment status"><input className={`${fieldCls} bg-[#F8FAFC]`} readOnly value={e.shipment?.statusLabel ?? '—'} /></Field>
            <Field label="Seller informed"><select className={fieldCls} value={f.sellerInformed} onChange={x => setK('sellerInformed')(x.target.value)}><option>Yes</option><option>No</option></select></Field>
            <div className="col-span-2"><Field label="Resolution date"><input type="date" className={fieldCls} value={f.resDate} max={new Date().toISOString().slice(0, 10)} onChange={x => setK('resDate')(x.target.value)} /></Field></div>
          </div>
          {e.category === 'pod' && e.subcategory === 'Delivered but Not Received' && <p className="text-[11.5px] text-[#92400E]">Confirm the investigation outcome — tracking showing “Delivered” is not enough for this issue.</p>}
        </Group>}
        {status === 'reopened' && <Group>
          <Field label="Reopening reason" required error={E('reopenReason')}><input className={fieldCls} value={f.reopenReason ?? ''} onChange={x => setK('reopenReason')(x.target.value)} /></Field>
          {e.resolution && <p className="text-[12px] text-[#475569] bg-white border border-[#EEF2F6] rounded-lg px-3 py-2"><span className="text-[#64748B]">Previous resolution:</span> {e.resolution.category} — {e.resolution.summary}</p>}
          <Field label="Current concern"><input className={fieldCls} value={f.concern ?? ''} onChange={x => setK('concern')(x.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Priority"><select className={fieldCls} value={f.reopenPriority} onChange={x => setK('reopenPriority')(x.target.value)}>{PRIORITIES.map(p => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}</select></Field>
            <Field label="Assign department"><select className={fieldCls} value={f.reopenDept} onChange={x => setK('reopenDept')(x.target.value)}>{DEPTS.map(d => <option key={d}>{d}</option>)}</select></Field>
          </div>
        </Group>}
        {status === 'cancelled' && <Group><Field label="Cancellation reason" required error={E('cancelReason')}><select className={fieldCls} value={f.cancelReason ?? ''} onChange={x => setK('cancelReason')(x.target.value)}><option value="">Select</option>{CANCEL_REASONS.map(c => <option key={c}>{c}</option>)}</select></Field></Group>}

        <Field label="Remarks" required error={E('remarks')}>
          <textarea className={`${fieldCls} !h-24 py-2`} value={remarks} onChange={x => setRemarks(x.target.value)} maxLength={3000}
            placeholder={status ? 'What changed and why?' : type === 'courier' ? 'Paste or summarise the courier’s reply' : 'Add an update for everyone on this escalation'} />
        </Field>
        {!terminalAfter && isActive(e.status) && <Field label="Next follow-up" error={E('fu')}><input type="datetime-local" className={fieldCls} value={fu} min={istLocal(new Date())} onChange={x => setFu(x.target.value)} /></Field>}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <input ref={fileRef} type="file" multiple className="hidden" accept="image/*,.pdf,.csv,.xlsx" onChange={x => setFiles([...(x.target.files ?? [])].map(fl => fl.name))} />
            <button type="button" onClick={() => fileRef.current?.click()} className="h-9 px-3 rounded-full text-[12.5px] font-semibold text-[#475569] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 max-w-full"><Paperclip className="w-4 h-4 shrink-0" /><span className="truncate">{files.length ? `${files.length} file${files.length > 1 ? 's' : ''}` : 'Attach'}</span></button>
          </div>
          <button type="button" className={primaryBtn} onClick={post} disabled={busy || (tried && !valid)}>{busy && <Spinner />}{status ? `Post & ${STATUS_META[status].label}` : 'Post update'}</button>
        </div>
      </div>
    </div>
  );
}
const Group = ({ children }: { children: ReactNode }) => <div className="space-y-2.5 rounded-xl bg-[#F8FAFC] p-3">{children}</div>;

function PriorityModal({ open, e, onClose, onDone }: { open: boolean; e: Escalation; onClose: () => void; onDone: (m: string) => void }) {
  const [p, setP] = useState<Priority>(e.priority); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const key = useRef(newKey());
  useEffect(() => { if (open) { setP(e.priority); setReason(''); setErr(''); key.current = newKey(); } }, [open, e.priority]);
  return (
    <Modal open={open} onClose={onClose} title="Change priority"
      footer={<><button className={ghostBtn} onClick={onClose}>Cancel</button><button className={primaryBtn} disabled={p === e.priority || reason.trim().length < 5 || busy}
        onClick={async () => { setBusy(true); try { await escApi.update(e.id, { type: 'note', remarks: reason.trim(), priority: p, idempotencyKey: key.current }); onDone('Priority updated'); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } }}>{busy && <Spinner />}Save</button></>}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">{PRIORITIES.map(x => <button key={x} type="button" onClick={() => setP(x)} className={`h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 ${p === x ? 'border-[#0F172A] bg-[#0F172A] text-white' : 'border-[#E2E8F0] text-[#475569]'}`}><span className="w-1.5 h-1.5 rounded-full" style={{ background: PRIORITY_META[x].dot }} />{PRIORITY_META[x].label}</button>)}</div>
        <Field label="Reason" required><input className={fieldCls} value={reason} onChange={x => setReason(x.target.value)} maxLength={300} /></Field>
        <p className="text-[11.5px] text-[#64748B]">The SLA target is recalculated by the server for the new priority.</p>
        {err && <p className="text-[12px] text-[#B91C1C]">{err}</p>}
      </div>
    </Modal>
  );
}
function CancelModal({ open, e, onClose, onDone }: { open: boolean; e: Escalation; onClose: () => void; onDone: (m: string) => void }) {
  const [reason, setReason] = useState(''); const [remarks, setRemarks] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const key = useRef(newKey());
  useEffect(() => { if (open) { setReason(''); setRemarks(''); setErr(''); key.current = newKey(); } }, [open]);
  return (
    <Modal open={open} onClose={onClose} title={`Cancel ${e.code}?`}
      footer={<><button className={ghostBtn} onClick={onClose}>Keep it</button><button className="h-9 px-4 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[13px] font-semibold disabled:opacity-50 inline-flex items-center gap-1.5" disabled={!reason || remarks.trim().length < 5 || busy}
        onClick={async () => { setBusy(true); try { await escApi.update(e.id, { status: 'cancelled', type: 'note', remarks: remarks.trim(), fields: { 'Cancellation reason': reason }, idempotencyKey: key.current }); onDone('Escalation cancelled'); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } }}>{busy && <Spinner />}Cancel escalation</button></>}>
      <div className="space-y-3">
        <Field label="Reason" required><select className={fieldCls} value={reason} onChange={x => setReason(x.target.value)}><option value="">Select</option>{CANCEL_REASONS.map(c => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Remarks" required><textarea className={`${fieldCls} !h-20 py-2`} value={remarks} onChange={x => setRemarks(x.target.value)} /></Field>
        <p className="text-[11.5px] text-[#64748B]">History is kept. The raiser and followers are notified.</p>
        {err && <p className="text-[12px] text-[#B91C1C]">{err}</p>}
      </div>
    </Modal>
  );
}

import { TicketNotice, noticeKindFromCode, type NoticeWhen } from '../../components/support/TicketNotice';
import { TicketCategoryStrip } from '../../components/support/TicketCategoryStrip';
import { TicketChat } from '../../components/support/TicketChat';
import { TicketImagePicker, TicketAttachments } from '../../components/support/TicketImages';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { useAdminTab } from '../../context/AdminUserContext';
import { usePagination, DesktopPagination } from '../../hooks/usePagination';
import { useTableLoader } from '../../hooks/useTableLoader';
import {
  Search, RefreshCcw, User, Package, FileText, Calendar, X,
  MessageSquare, CheckCircle2, Tag, ArrowUpDown, Send, Plus,
  Filter, MoreHorizontal, Wrench, Headphones, StickyNote, ArrowLeftRight, Target, Undo2,
  Loader2,
  ChevronDown,
  BookOpen,
} from 'lucide-react';
import { TicketSopHint } from '../../components/support/TicketSopHint';
import { motion, AnimatePresence } from 'framer-motion';
import { GlassDropdown } from '../../components/ui/GlassDropdown';
import { GlassSingleSelect } from '../../components/ui/GlassSingleSelect';
import { GlassDateFilter } from '../../components/ui/GlassDateFilter';
import { useDateRangeFilter } from '../../hooks/filters/useDateRangeFilter';
import { useFilterApplyState } from '../../hooks/filters/useFilterApplyState';
import { SupportEmptyState } from '../../components/support/SupportEmptyState';
import { TableLoader } from '../../components/ui/TableLoader';
import { TruncatedText } from '../../components/ui/TruncatedText';
import { StatusRibbon } from '../../components/ui/StatusRibbon';
import { apiClient } from '../../services/apiClient';
import {
  getAllTickets, getUserTickets, viewTicket, replyToTicket, closeTicket, createTicket,
  transferTicket, addInternalNote, handbackTicket, teamOf, salesOwnerName, TEAM_LABEL,
  TICKET_MESSAGE_MAX, STAFF_REPLY_MAX,
  type Ticket, type SupportTeam, type TicketInternalNote
} from '../../services/api/supportService';

// A ticket a sales person raised for a seller (Sales panel → Create ticket)
const fromSales = (t: Pick<Ticket, 'raisedBy'>) => t.raisedBy?.kind === 'sales';
// Where a ticket can be moved from its current queue (the tech team never hands tickets to Sales directly)
const transferTargets = (t: Ticket, techOnly: boolean): SupportTeam[] => {
  const team = teamOf(t);
  return (['tech', 'sales', 'support'] as SupportTeam[]).filter(to => to !== team && !(techOnly && to === 'sales'));
};
const TRANSFER_STYLE: Record<SupportTeam, string> = {
  tech: 'bg-violet-600 text-white hover:bg-violet-700',
  sales: 'bg-[#047857] text-white hover:bg-[#065F46]',
  support: 'border border-sky-200 bg-white text-sky-700 hover:bg-sky-50',
};
const TEAM_BADGE: Record<SupportTeam, string> = {
  support: 'bg-sky-50 text-sky-700',
  tech: 'bg-violet-50 text-violet-700',
  sales: 'bg-[#ECFDF5] text-[#047857]',
};
// Heading of one staff note
const noteHeading = (n: TicketInternalNote) =>
  n.kind === 'transfer' ? `${n.byName || 'Staff'} moved it ${n.fromTeam ? TEAM_LABEL[n.fromTeam] : ''} → ${n.toTeam ? TEAM_LABEL[n.toTeam] : ''}`
  : n.kind === 'handback' ? `${n.byName || 'Staff'} sent it back to the sales person`
  : n.kind === 'sales' ? `${n.byName || 'Sales person'} · sales note`
  : n.kind === 'claim' ? `${n.byName || 'Sales person'} took it from the sales queue`
  : `${n.byName || 'Staff'} · note`;

// ─── Status helpers ───────────────────────────────────────────────────────────

const STATUS_BADGE: Record<string, string> = {
  new:                'bg-slate-50 text-slate-700 border-slate-200',
  open:               'bg-blue-50 text-blue-700 border-blue-200',
  awaiting_response:  'bg-amber-50 text-amber-700 border-amber-200',
  closed:             'bg-slate-100 text-slate-500 border-slate-200',
  active:             'bg-blue-50 text-blue-700 border-blue-200',
  resolved:           'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const STATUS_LABEL: Record<string, string> = {
  new:               'New',
  open:              'Open',
  awaiting_response: 'Awaiting Response',
  closed:            'Closed',
  active:            'Active',
  resolved:          'Resolved',
};

function statusTab(s: string): string {
  switch (s) {
    case 'new':               return 'New';
    case 'open':
    case 'active':            return 'Open';
    case 'awaiting_response': return 'Awaiting Response';
    case 'closed':
    case 'resolved':          return 'Closed';
    default:                  return 'All';
  }
}

function formatDate(iso: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    + ' | ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function formatDateShort(iso: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function timeAgo(iso: string) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? 's' : ''} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

// ─── Categories & subcategories (matches old frontend) ───────────────────────

const CATEGORIES = [
  'Shipment Dispute', 'Finance', 'Pickup & Delivery', 'Shipment NDR & RTO',
  'KYC & Bank Verification', 'Technical Support', 'Billing & Taxation', 'Claims', 'Others',
];

const SUBCATEGORIES: Record<string, string[]> = {
  'Shipment Dispute': ['Issue Over Weight Discrepancy', 'Issues with Delivered Shipment', 'Status Mismatch Issues', 'Delivered Not Received', 'Wrong/Damaged/Partial/Empty Package Delivered'],
  'Finance': ['Delay in COD Remittance', 'Request to Hold COD Remittance', 'Transfer Wallet Amount into My Bank Account', 'Issue in Recharging Wallet', 'Request to Revise shipping charges', 'Wallet Showing Negative Balance'],
  'Pickup & Delivery': ['Delay in Forward Delivery', 'Delay in RTO Delivery', 'Delay in Pickup', 'Shipment Showing as Lost/Damaged in Tracking', 'Shipment picked up but status is incorrect'],
  'Shipment NDR & RTO': ['Issue Over Undelivered Shipment', 'Request to Mark Shipment as RTO'],
  'KYC & Bank Verification': ['Issues with KYC Verification', 'Request to Unfreeze KYC', 'Request to Unfreeze Bank Details'],
  'Technical Support': ['Issues with Channel & API Integration', 'Request to Managing Orders', 'Order/Shipment Cancellation'],
  'Billing & Taxation': ['Account Ledger Statement Needed', 'TDS Form Required for Tax Return', 'Issue with Invoice', 'Need Help with GST'],
  'Claims': ['Issues with Lost/Damaged/Wrong delivery etc claim amount', 'Credit Note Details Required'],
  'Others': ['Issues with WhatsApp Communication', 'Issues with Tracking page', 'Issues with COD Remmitance terms', 'My Issue is Not Listed', 'Enable/Disable Click to Call Service'],
};

// Subcategories that need the AWB — same list as the server's (backend services/ticketRules.js AWB_REQUIRED),
// which also checks the rest: no second open ticket of the same kind or for the same AWB, pickup / delivery only
// once late, weight disputes / claims only in their windows (24 hours for QuickPost). Its message is shown as is.
const AWB_REQUIRED: Record<string, string[]> = {
  'Shipment Dispute': ['Issue Over Weight Discrepancy', 'Issues with Delivered Shipment', 'Status Mismatch Issues', 'Delivered Not Received', 'Wrong/Damaged/Partial/Empty Package Delivered'],
  'Pickup & Delivery': ['Delay in Forward Delivery', 'Delay in RTO Delivery', 'Delay in Pickup', 'Shipment Showing as Lost/Damaged in Tracking', 'Shipment picked up but status is incorrect'],
  'Shipment NDR & RTO': ['Issue Over Undelivered Shipment', 'Request to Mark Shipment as RTO'],
  'Technical Support': ['Order/Shipment Cancellation'],
  'Finance': ['Request to Revise shipping charges'],
  'Claims': ['Issues with Lost/Damaged/Wrong delivery etc claim amount'],
};
// Documents the SOPs make mandatory for a seller's ticket — same list as the server's (backend
// services/ticketSopRules.js ATTACHMENT_REQUIRED). The server also sends lost / damage claims to Support › Claims
// (refusal code CLAIM_FORM), COD / wallet requests only when there is something to ask about, etc.
const ATTACHMENT_REQUIRED: Record<string, string> = {
  'Shipment picked up but status is incorrect': "the signed pickup manifest (pickup executive's signature, date and piece count)",
  'Issues with Delivered Shipment': "the POD copy or the consignee's statement",
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const isAwbRequired = (category: string, subcategory: string) => (AWB_REQUIRED[category] || []).includes(subcategory);
// When a ticket of this kind is accepted and what to attach: the Customer Operational SOPs per subcategory
// (config/sellerSop.ts TICKET_SOP), shown by TicketSopHint under the subcategory and in the ticket details.
const SELLER_SOP_PATH = '/user/support/sop';
const STAFF_SOP_PATH = '/admin/support/sop';

// ─── Create Ticket Modal ──────────────────────────────────────────────────────

export interface TicketPrefill { awb?: string; orderId?: string }

interface CreateTicketModalProps {
  onClose: () => void;
  onCreated: (ticket: Ticket) => void;
  prefill?: TicketPrefill | null;
  /** Set when opened from a category card: the category is fixed. */
  presetCategory?: string | null;
  /** Staff: the server does not check the SOP rules for them, so neither does the form. */
  staff?: boolean;
}

const useIsDesktopMQ = () => {
  const [d, setD] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => { const m = window.matchMedia('(min-width: 768px)'); const on = () => setD(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);
  return d;
};

function CreateTicketModal({ onClose, onCreated, prefill, presetCategory, staff }: CreateTicketModalProps) {
  const desktop = useIsDesktopMQ();
  const navigate = useNavigate();
  const [category, setCategory]       = useState(presetCategory || '');
  const [subcategory, setSubcategory] = useState('');
  const [awbNumbers, setAwbNumbers]   = useState(prefill?.awb || '');
  // Orders without an AWB are referenced by order ID (sent as part of the message).
  const [orderRef, setOrderRef]       = useState(!prefill?.awb && prefill?.orderId ? prefill.orderId : '');
  const [message, setMessage]         = useState('');
  // optional: where our replies are emailed (empty = the registered email)
  const [replyEmail, setReplyEmail]   = useState('');
  const [images, setImages]           = useState<File[]>([]);
  const [submitting, setSubmitting]   = useState(false);
  const [error, setError]             = useState('');
  // a server refusal's reason code + dates (only "not late yet" refusals carry one)
  const [refusal, setRefusal]         = useState<{ code: string; when: NoticeWhen[] } | null>(null);
  const [awbWarning, setAwbWarning]   = useState('');
  const [awbValidating, setAwbValidating] = useState(false);

  // Auto-fetched from token — not shown to user
  const [userInfo, setUserInfo] = useState<{
    fullname: string; phoneNumber: string; email: string; company: string; userId: string;
  } | null>(null);

  useEffect(() => {
    apiClient.get('/user/getUserDetails')
      .then(res => {
        const u = res.data.user;
        setUserInfo({
          fullname:    u.fullname    || '',
          phoneNumber: u.phoneNumber || '',
          email:       u.email       || '',
          company:     u.company     || '',
          userId:      u._id         || '',
        });
      })
      .catch(() => {});
  }, []);

  const validateAwbs = async (rawInput: string) => {
    const awbs = rawInput.split(',').map(s => s.trim()).filter(Boolean);
    if (awbs.length === 0 || !userInfo?.userId) { setAwbWarning(''); return; }
    setAwbValidating(true);
    const invalid: string[] = [];
    for (const awb of awbs) {
      try {
        const { data } = await apiClient.get(`/order/GetTrackingByAwb/${awb}`);
        const orderId = data.userId?._id ?? data.userId;
        if (orderId && String(orderId) !== String(userInfo.userId)) invalid.push(awb);
      } catch (err: any) {
        if (err?.response?.status === 404) invalid.push(awb);
      }
    }
    setAwbValidating(false);
    if (invalid.length > 0) {
      setAwbWarning(`AWB(s) not found or not linked to your account: ${invalid.join(', ')}`);
    } else {
      setAwbWarning('');
    }
  };

  const subcategoryOptions = category ? (SUBCATEGORIES[category] || []) : [];
  const awbNeeded = isAwbRequired(category, subcategory);
  const fileNeeded = staff ? undefined : ATTACHMENT_REQUIRED[subcategory];
  // the order reference goes in front of the message, so it counts towards the length
  const refPrefix = orderRef.trim() ? `Order ID: #${orderRef.trim().replace(/^#/, '')}\n\n` : '';
  const messageMax = TICKET_MESSAGE_MAX - refPrefix.length;
  const replyEmailBad = !!replyEmail.trim() && !EMAIL_RE.test(replyEmail.trim());

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setRefusal(null); // the notice kind comes only from a server refusal's code
    if (!category || !subcategory || !message.trim()) {
      setError('Category, subcategory and message are required.');
      return;
    }
    if (message.length > messageMax) {
      setError(`The message is too long: ${message.length} characters, at most ${messageMax}.`);
      return;
    }
    if (replyEmailBad) {
      setError(`"${replyEmail.trim()}" is not a valid email address. Correct it, or leave it empty to get replies at your registered email.`);
      return;
    }
    if (awbNeeded && !awbNumbers.trim()) {
      setError(`Please enter the AWB number for "${subcategory}".`);
      return;
    }
    if (fileNeeded && images.length === 0) {
      setError(`Please attach ${fileNeeded} — the SOP needs it for "${subcategory}".`);
      return;
    }
    if (!userInfo) {
      setError('Could not load your account details. Please try again.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const ticket = await createTicket(
        { ...userInfo, category, subcategory, awbNumbers, message: refPrefix + message, replyEmail: replyEmail.trim() },
        images,
      );
      onCreated(ticket);
      onClose();
    } catch (err: any) {
      const data = err?.response?.data || {};
      // PICKUP_NOT_DUE / DELIVERY_NOT_DUE + dates (backend services/ticketRules.js) → the pickup / delivery card
      setRefusal(data.code ? { code: String(data.code), when: Array.isArray(data.details) ? data.details : [] } : null);
      setError(data.message || 'Failed to create ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex justify-end md:items-center md:justify-center md:p-6">
      <motion.div
        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
      />
      <motion.div
        role="dialog" aria-modal="true" aria-label="Create support ticket"
        className="relative bg-white shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-[720px] md:rounded-2xl md:overflow-hidden z-10 flex flex-col"
        initial={desktop ? { opacity: 0, y: 16, scale: 0.98 } : { x: '100%' }}
        animate={desktop ? { opacity: 1, y: 0, scale: 1 } : { x: 0 }}
        exit={desktop ? { opacity: 0, y: 10, scale: 0.98 } : { x: '100%' }}
        transition={desktop ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] } : { type: 'spring', stiffness: 300, damping: 32, mass: 0.9 }}
      >
        <div className="bg-white z-10 px-5 md:px-7 py-4 md:py-5 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-[14px] md:text-[20px] font-bold text-[#0F172A]">{presetCategory ? 'Raise a Ticket' : 'Create Support Ticket'}</h2>
            <p className="hidden md:block text-[12.5px] text-[#64748B] mt-0.5">Share the details and our support team will get back to you.</p>
          </div>
          <button onClick={onClose} className="w-7 h-7 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors shrink-0"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto p-5 md:p-7 space-y-5">
          {/* Server refusals: pickup / delivery not delayed yet get their own card; anything else the plain notice */}
          {error && (() => {
            const kind = noticeKindFromCode(refusal?.code);
            const when = refusal?.when || [];
            return (
              <TicketNotice kind={kind} message={error}
                awb={kind !== 'error' ? when.map(w => w.awb).filter(Boolean).join(', ') || undefined : undefined}
                when={when}
                onClose={() => { setError(''); setRefusal(null); }} />
            );
          })()}
          {/* A lost / damage claim the shipment qualifies for: raised from Support › Claims with its proofs */}
          {error && refusal?.code === 'CLAIM_FORM' && !staff && (
            <div className="flex flex-wrap gap-2 -mt-2">
              {refusal.when.map(w => w.awb).filter((a): a is string => !!a).map(awb => (
                <button key={awb} type="button"
                  onClick={() => { onClose(); navigate(`/user/claims?new=1&awb=${encodeURIComponent(awb)}`); }}
                  className="h-9 px-4 rounded-full bg-[#00A86B] hover:bg-[#009660] text-white text-[12px] font-semibold transition-colors">
                  Raise a claim for AWB {awb}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-4">
          {/* Category */}
          <div>
            <label className="block text-[12px] font-semibold text-[#475569] mb-1.5">Category *</label>
            <GlassSingleSelect
              value={category}
              onChange={v => { setCategory(v); setSubcategory(''); }}
              options={CATEGORIES.map(c => ({ label: c, value: c }))}
              placeholder="Select category"
              className={presetCategory ? 'opacity-70 pointer-events-none' : ''}
            />
          </div>

          {/* Subcategory */}
          <div>
            <label className="block text-[12px] font-semibold text-[#475569] mb-1.5">Subcategory *</label>
            <GlassSingleSelect
              value={subcategory}
              onChange={setSubcategory}
              options={subcategoryOptions.map(s => ({ label: s, value: s }))}
              placeholder={category ? 'Select subcategory' : 'Select a category first'}
              className={!category ? 'opacity-50 pointer-events-none' : ''}
            />
          </div>
          </div>

          {/* What the SOPs ask for this kind of ticket: when, what to attach */}
          {subcategory && <TicketSopHint subcategory={subcategory} sopPath={SELLER_SOP_PATH} awb={awbNumbers} />}

          {/* Order ID — shown when ticket was raised from an order without an AWB */}
          {!!prefill?.orderId && !prefill?.awb && (
            <div>
              <label className="block text-[12px] font-semibold text-[#475569] mb-1.5">Order ID</label>
              <input
                value={orderRef}
                onChange={e => setOrderRef(e.target.value)}
                placeholder="Order ID"
                className="w-full h-10 px-3.5 rounded-xl border border-[#E2E8F0] text-[12px] font-medium focus:outline-none focus:ring-2 focus:ring-[#00A86B]/15 focus:border-[#00A86B] transition-colors"
              />
            </div>
          )}

          {/* AWB */}
          <div>
            <label className="block text-[12px] font-semibold text-[#475569] mb-1.5">
              AWB Number(s) {awbNeeded
                ? <span className="text-red-500">*</span>
                : <span className="font-normal text-slate-400">(optional, comma-separated)</span>}
            </label>
            <input
              value={awbNumbers}
              onChange={e => { setAwbNumbers(e.target.value); setAwbWarning(''); }}
              onBlur={e => { if (e.target.value.trim()) validateAwbs(e.target.value); }}
              placeholder="AWB123, AWB456"
              className={`w-full h-10 px-3.5 rounded-xl border text-[12px] font-medium focus:outline-none focus:ring-2 focus:ring-[#00A86B]/15 focus:border-[#00A86B] transition-colors ${awbWarning ? 'border-amber-400 bg-amber-50' : 'border-[#E2E8F0]'}`}
            />
            {awbValidating && (
              <p className="text-[12px] text-[#64748B] mt-1">Validating AWB(s)…</p>
            )}
            {awbWarning && !awbValidating && (
              <p className="text-[12px] text-amber-600 font-semibold mt-1 flex items-center gap-1">
                <span>⚠</span> {awbWarning}
              </p>
            )}
          </div>

          {/* Message */}
          <div>
            <label className="block text-[12px] font-semibold text-[#475569] mb-1.5">Message *</label>
            {/* drag the bottom-right corner to make it taller */}
            <textarea value={message} onChange={e => setMessage(e.target.value.slice(0, messageMax))} maxLength={messageMax}
              placeholder="Describe the issue in detail..." rows={6}
              className="w-full min-h-[120px] max-h-[60vh] px-3.5 py-3 rounded-xl border border-[#E2E8F0] text-[12.5px] leading-5 font-medium focus:outline-none focus:ring-2 focus:ring-[#00A86B]/15 focus:border-[#00A86B] transition-colors resize-y" />
            <p className={`text-[11px] mt-1 text-right ${message.length >= messageMax ? 'text-red-600 font-semibold' : message.length > messageMax * 0.9 ? 'text-amber-600' : 'text-[#94A3B8]'}`}>
              {message.length}/{messageMax} characters
            </p>
          </div>

          {/* Email for replies (optional) */}
          <div>
            <label className="block text-[12px] font-semibold text-[#475569] mb-1.5">
              Email for replies <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input type="email" value={replyEmail} onChange={e => setReplyEmail(e.target.value)} maxLength={254} autoComplete="email"
              placeholder={userInfo?.email || 'name@example.com'}
              className={`w-full h-10 px-3.5 rounded-xl border text-[12px] font-medium focus:outline-none focus:ring-2 focus:ring-[#00A86B]/15 focus:border-[#00A86B] transition-colors ${replyEmailBad ? 'border-red-400 bg-red-50' : 'border-[#E2E8F0]'}`} />
            <p className={`text-[11px] mt-1 ${replyEmailBad ? 'text-red-600 font-semibold' : 'text-[#64748B]'}`}>
              {replyEmailBad
                ? 'This is not a valid email address.'
                : `Our replies to this ticket are emailed here. Leave it empty to get them at your registered email${userInfo?.email ? ` (${userInfo.email})` : ''}.`}
            </p>
          </div>

          {fileNeeded && (
            <p className="text-[12px] font-semibold text-[#B45309] -mb-3">
              Required: attach {fileNeeded}.
            </p>
          )}
          <TicketImagePicker files={images} onChange={setImages} />
        </div>

        <div className="bg-white border-t border-[#E2E8F0] px-5 md:px-7 py-4 flex gap-3 md:justify-end shrink-0">
          <button type="button" onClick={onClose} className="flex-1 md:flex-none md:w-[140px] h-11 md:h-10 rounded-full border border-[#E2E8F0] text-[#475569] text-[12px] font-semibold hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors">Cancel</button>
          <button type="submit" disabled={submitting || !userInfo} className="flex-1 md:flex-none md:w-[160px] h-11 md:h-10 rounded-full bg-[#00A86B] text-white text-[12px] font-bold hover:bg-[#009B63] transition-colors disabled:opacity-50 disabled:pointer-events-none">
            {submitting ? 'Creating...' : 'Create Ticket'}
          </button>
        </div>
        </form>
      </motion.div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

const TABS = ['New', 'Open', 'Awaiting Response', 'Closed', 'All'] as const;

// ── Filter persistence — survives navigating away and back within the tab session ──
const FILTERS_KEY = 'adminSupport.filters';

interface PersistedFilters {
  activeTab: string;
  searchTerm: string;
  selectedSubcategories: string[];
  selectedStatuses: string[];
  dateStart: string;
  dateEnd: string;
  selectedSort: string[];
}

function loadPersistedFilters(): PersistedFilters | null {
  try {
    const raw = sessionStorage.getItem(FILTERS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function AdminSupport() {
  const navigate = useNavigate();
  const location = useLocation();
  const { tabSlug } = useParams<{ tabSlug?: string }>();
  const { isAdmin, adminTab, isTechSupport } = useAdminTab();
  const isAdminView = isAdmin && adminTab;
  // Team queues (staff only): the support desk / admin can show one team; the tech team only ever gets Tech tickets
  const [teamFilter, setTeamFilter] = useState<'all' | SupportTeam>('all');
  // Staff panel in the ticket drawer: move to the other team (with a note), staff-only notes
  // the team the open ticket is being moved to (null = not moving it)
  const [transferTo, setTransferTo] = useState<SupportTeam | null>(null);
  const [transferNote, setTransferNote] = useState('');
  const [noteText, setNoteText] = useState('');
  const [staffBusy, setStaffBusy] = useState<'' | 'transfer' | 'note' | 'handback'>('');
  const [staffError, setStaffError] = useState('');
  // Send a sales-raised ticket back to the sales person
  const [showHandback, setShowHandback] = useState(false);
  const [handbackNote, setHandbackNote] = useState('');
  const [handbackClose, setHandbackClose] = useState(true);

  const persisted = loadPersistedFilters();

  const [activeTab, setActiveTab]       = useState<string>(persisted?.activeTab || 'New');
  const [tickets, setTickets]           = useState<Ticket[]>([]);
  const { isLoading: loading, setIsLoading: setLoading, startLoading } = useTableLoader(0);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  // Opened directly when arriving from the navbar's "Create a Ticket" quick action.
  const [presetCategory, setPresetCategory] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(() => !!(location.state as { openCreateTicket?: boolean } | null)?.openCreateTicket);
  // Prefill handed over from Order Details → Get Help (AWB, else order ID).
  const [ticketPrefill, setTicketPrefill] = useState<TicketPrefill | null>(() => (location.state as { ticketPrefill?: TicketPrefill } | null)?.ticketPrefill || null);
  // Thin top progress bar on arrival from Get Help — purely visual, never delays the form.
  const [showArrivalProgress, setShowArrivalProgress] = useState(() => !!(location.state as { showProgress?: boolean } | null)?.showProgress);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  // Consume the one-shot flag so a refresh or back-navigation doesn't reopen the modal.
  useEffect(() => {
    if ((location.state as { openCreateTicket?: boolean } | null)?.openCreateTicket) {
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [mobileActionMenuId, setMobileActionMenuId] = useState<string | null>(null);

  // Drawer state
  const [replyText, setReplyText]       = useState('');
  const replyMax = isAdminView ? STAFF_REPLY_MAX : TICKET_MESSAGE_MAX;
  const [replying, setReplying]         = useState(false);
  const [closing, setClosing]           = useState(false);

  // Filters — initialized from sessionStorage so they persist across navigation.
  // The dropdown/date/sort filters use a draft/applied split: changing them in the
  // UI only updates the draft, the table keeps using the last *applied* values
  // until "Apply Filters" is clicked (or "Clear All" resets everything).
  const [searchTerm, setSearchTerm]     = useState(persisted?.searchTerm || '');

  const [draftSubcategories, setDraftSubcategories] = useState<string[]>(persisted?.selectedSubcategories || []);
  const [draftStatuses, setDraftStatuses]           = useState<string[]>(persisted?.selectedStatuses || []);
  const [draftSort, setDraftSort]                   = useState<string[]>(persisted?.selectedSort || ['Most Recently Created']);
  const { dateStart: draftDateStart, dateEnd: draftDateEnd, onDateChange: onDraftDateChange, clearDateRange: clearDraftDateRange, defStart, defEnd } =
    useDateRangeFilter(persisted?.dateStart || undefined, persisted?.dateEnd || undefined);

  const [selectedSubcategories, setSelectedSubcategories] = useState<string[]>(persisted?.selectedSubcategories || []);
  const [selectedStatuses, setSelectedStatuses]           = useState<string[]>(persisted?.selectedStatuses || []);
  const [selectedSort, setSelectedSort]                   = useState<string[]>(persisted?.selectedSort || ['Most Recently Created']);
  const [dateStart, setDateStart]                         = useState(persisted?.dateStart || draftDateStart || defStart);
  const [dateEnd, setDateEnd]                             = useState(persisted?.dateEnd || draftDateEnd || defEnd);

  const [globalSearchQuery, setGlobalSearchQuery] = useState(
    ((window as any).__adminSearchQuery || '').toLowerCase()
  );

  const hasDraftFilters = draftSubcategories.length > 0 || draftStatuses.length > 0
    || (!!draftDateStart && draftDateStart !== defStart) || (!!draftDateEnd && draftDateEnd !== defEnd)
    || (draftSort[0] && draftSort[0] !== 'Most Recently Created');
  const hasDraftFiltersUi = useFilterApplyState(JSON.stringify([draftSubcategories, draftStatuses, draftDateStart, draftDateEnd, draftSort]), !!hasDraftFilters);

  const handleApplyFilters = () => {
    setSelectedSubcategories(draftSubcategories);
    setSelectedStatuses(draftStatuses);
    setSelectedSort(draftSort);
    setDateStart(draftDateStart);
    setDateEnd(draftDateEnd);
    setCurrentPage(1);
    startLoading(300);
  };

  const handleClearAllFilters = () => {
    setDraftSubcategories([]); setSelectedSubcategories([]);
    setDraftStatuses([]); setSelectedStatuses([]);
    setDraftSort(['Most Recently Created']); setSelectedSort(['Most Recently Created']);
    onDraftDateChange(defStart, defEnd); setDateStart(defStart); setDateEnd(defEnd);
    setSearchTerm('');
    setCurrentPage(1);
  };

  // Persist the *applied* filters to sessionStorage whenever they change
  useEffect(() => {
    const toSave: PersistedFilters = {
      activeTab, searchTerm, selectedSubcategories, selectedStatuses, dateStart, dateEnd, selectedSort,
    };
    try { sessionStorage.setItem(FILTERS_KEY, JSON.stringify(toSave)); } catch { /* ignore */ }
  }, [activeTab, searchTerm, selectedSubcategories, selectedStatuses, dateStart, dateEnd, selectedSort]);

  // Global admin search event
  useEffect(() => {
    const handler = (e: Event) => setGlobalSearchQuery(((e as CustomEvent).detail || '').toLowerCase());
    window.addEventListener('admin-search', handler);
    return () => window.removeEventListener('admin-search', handler);
  }, []);

  // Fetch tickets — all tickets for admin, own tickets for user
  const fetchTickets = useCallback(async () => {
    setLoading(true);
    try {
      const data = isAdminView ? await getAllTickets() : await getUserTickets();
      setTickets(data);
    } catch {
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }, [isAdminView]);

  useEffect(() => { fetchTickets(); }, [fetchTickets]);

  // Filtered + sorted tickets
  const filteredTickets = useMemo(() => {
    let result = tickets.filter(ticket => {
      // Tab filter
      if (activeTab !== 'All' && statusTab(ticket.status) !== activeTab) return false;

      // Team queue (staff)
      if (isAdminView && teamFilter !== 'all' && teamOf(ticket) !== teamFilter) return false;

      // Local search (ticket number, AWB, name, email)
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const match =
          ticket.ticketNumber.toLowerCase().includes(q) ||
          ticket.awbNumbers.some(a => a.toLowerCase().includes(q)) ||
          ticket.fullname.toLowerCase().includes(q) ||
          ticket.email.toLowerCase().includes(q);
        if (!match) return false;
      }

      // Global search
      if (globalSearchQuery) {
        const q = globalSearchQuery;
        const match =
          ticket.ticketNumber.toLowerCase().includes(q) ||
          ticket.awbNumbers.some(a => a.toLowerCase().includes(q)) ||
          ticket.fullname.toLowerCase().includes(q) ||
          ticket.email.toLowerCase().includes(q) ||
          ticket.category.toLowerCase().includes(q) ||
          ticket.subcategory.toLowerCase().includes(q) ||
          ticket.message.toLowerCase().includes(q);
        if (!match) return false;
      }

      // Subcategory dropdown
      if (selectedSubcategories.length > 0 && !selectedSubcategories.includes(ticket.subcategory)) return false;

      // Status dropdown
      if (selectedStatuses.length > 0 && !selectedStatuses.some(s => s.toLowerCase() === ticket.status.toLowerCase())) return false;

      // Date range
      if (dateStart && ticket.createdAt.slice(0, 10) < dateStart) return false;
      if (dateEnd   && ticket.createdAt.slice(0, 10) > dateEnd)   return false;

      return true;
    });

    // Sort
    const sortVal = selectedSort[0] || 'Most Recently Created';
    if (sortVal === 'Oldest First') {
      result.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    } else if (sortVal === 'Last Updated') {
      result.sort((a, b) => {
        const aDate = a.lastRepliedAt || a.createdAt;
        const bDate = b.lastRepliedAt || b.createdAt;
        return bDate.localeCompare(aDate);
      });
    } else {
      result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    return result;
  }, [tickets, activeTab, teamFilter, isAdminView, searchTerm, globalSearchQuery, selectedSubcategories, selectedStatuses, dateStart, dateEnd, selectedSort]);

  // Open (not closed) tickets in each team's queue, for the team switch
  const teamCounts = useMemo(() => {
    const open = tickets.filter(t => t.status !== 'closed' && t.status !== 'resolved');
    return { support: open.filter(t => teamOf(t) === 'support').length, tech: open.filter(t => teamOf(t) === 'tech').length, sales: open.filter(t => teamOf(t) === 'sales').length };
  }, [tickets]);

  const {
    page: currentPage,
    setPage: setCurrentPage,
    totalPages,
    paginatedData: paginatedTickets,
    startIndex,
    endIndex,
    rowsPerPage,
    setRowsPerPage,
  } = usePagination({ data: filteredTickets, perPage: 10 });

  // Open ticket in drawer — only admin viewing transitions new → open
  const handleViewTicket = async (ticket: Ticket) => {
    setSelectedTicket(ticket);
    setReplyText('');
    setTransferTo(null); setTransferNote(''); setNoteText(''); setStaffError('');
    setShowHandback(false); setHandbackNote('');
    if (isAdminView && (ticket.status === 'new' || ticket.status === 'active')) {
      try {
        const updated = await viewTicket(ticket._id);
        setTickets(prev => prev.map(t => t._id === updated._id ? updated : t));
        setSelectedTicket(updated);
      } catch { /* non-fatal */ }
    }
  };

  // Send reply — admin replies as 'admin', user replies as 'user'
  const handleReply = async () => {
    if (!selectedTicket || !replyText.trim()) return;
    setReplying(true);
    try {
      const role = isAdminView ? 'admin' : 'user';
      const name = isAdminView ? (isTechSupport ? 'Technical Team' : 'Support Team') : selectedTicket.fullname;
      const updated = await replyToTicket(selectedTicket._id, replyText.trim(), role, name);
      setTickets(prev => prev.map(t => t._id === updated._id ? updated : t));
      setSelectedTicket(updated);
      setReplyText('');
    } catch { /* silent */ }
    setReplying(false);
  };

  // A ticket changed by a staff action: refreshed in the list; one the tech team just sent back to Support leaves
  // their list (they no longer see it)
  const applyStaffUpdate = (updated: Ticket) => {
    if (isTechSupport && teamOf(updated) !== 'tech') {
      setTickets(prev => prev.filter(t => t._id !== updated._id));
      setSelectedTicket(null);
      return;
    }
    setTickets(prev => prev.map(t => t._id === updated._id ? updated : t));
    setSelectedTicket(updated);
  };

  // Move the open ticket to another team's queue (Tech / Sales / back to Support), with a note for that team
  const handleTransfer = async () => {
    if (!selectedTicket || !transferTo) return;
    const to = transferTo;
    if (transferNote.trim().length < 5) { setStaffError('Write a short note for the other team (what is the issue / what was done).'); return; }
    setStaffBusy('transfer'); setStaffError('');
    try {
      const updated = await transferTicket(selectedTicket._id, to, transferNote.trim());
      setTransferTo(null); setTransferNote('');
      applyStaffUpdate(updated);
    } catch (err: any) {
      setStaffError(err?.response?.data?.message || 'Could not move the ticket');
    } finally { setStaffBusy(''); }
  };

  // Tell the sales person who raised the ticket what was done, so they call the seller again (optionally closing it)
  const handleHandback = async () => {
    if (!selectedTicket) return;
    if (handbackNote.trim().length < 5) { setStaffError('Write what was done / what the sales person should tell the seller.'); return; }
    setStaffBusy('handback'); setStaffError('');
    try {
      const updated = await handbackTicket(selectedTicket._id, handbackNote.trim(), handbackClose);
      setShowHandback(false); setHandbackNote('');
      applyStaffUpdate(updated);
    } catch (err) {
      setStaffError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Could not send the ticket back');
    } finally { setStaffBusy(''); }
  };

  const handleAddNote = async () => {
    if (!selectedTicket || !noteText.trim()) return;
    setStaffBusy('note'); setStaffError('');
    try {
      const updated = await addInternalNote(selectedTicket._id, noteText.trim());
      setNoteText('');
      applyStaffUpdate(updated);
    } catch (err: any) {
      setStaffError(err?.response?.data?.message || 'Could not add the note');
    } finally { setStaffBusy(''); }
  };

  // Close ticket
  const handleClose = async () => {
    if (!selectedTicket) return;
    setClosing(true);
    try {
      const updated = await closeTicket(selectedTicket._id);
      setTickets(prev => prev.map(t => t._id === updated._id ? updated : t));
      setSelectedTicket(updated);
    } catch { /* silent */ }
    setClosing(false);
  };

  // Build subcategory filter options from real data
  const subcategoryOptions = useMemo(() => {
    const unique = Array.from(new Set(tickets.map(t => t.subcategory)));
    return unique.map(s => ({ label: s, value: s }));
  }, [tickets]);

  const STATUS_OPTIONS = [
    { label: 'New', value: 'new' },
    { label: 'Open', value: 'open' },
    { label: 'Awaiting Response', value: 'awaiting_response' },
    { label: 'Closed', value: 'closed' },
    { label: 'Resolved', value: 'resolved' },
  ];

  const SORT_OPTIONS = [
    { label: 'Most Recently Created', value: 'Most Recently Created' },
    { label: 'Oldest First',          value: 'Oldest First' },
    { label: 'Last Updated',          value: 'Last Updated' },
  ];

  return (
    <AdminLayout>
      <div className="flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-white">
        <div className="bg-white relative z-50 shrink-0">

          {/* ── Mobile Search + Filter + Create Row (matches Orders page) ── */}
          <div className="md:hidden relative z-[60] px-3 py-2.5 border-b border-[#E2E8F0] flex items-center gap-2 bg-white shrink-0">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                placeholder="Search tickets..."
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                className="w-full h-9 pl-9 pr-3 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 transition-all"
              />
            </div>
            {/* Filter icon */}
            <button
              onClick={() => setIsMobileFiltersOpen(true)}
              className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#475569] bg-white shrink-0"
            >
              <Filter className="w-4 h-4" />
            </button>
            {/* Customer Operational SOPs */}
            <button
              onClick={() => navigate(isAdminView ? STAFF_SOP_PATH : SELLER_SOP_PATH)}
              className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#475569] bg-white shrink-0"
              title="Operational SOPs" aria-label="Operational SOPs"
            >
              <BookOpen className="w-4 h-4" />
            </button>
            {/* Create Ticket icon */}
            {!isAdminView && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="w-9 h-9 rounded-full bg-[#00A86B] flex items-center justify-center text-white shadow-sm active:bg-[#009B63] transition-colors shrink-0"
                title="Create Ticket"
              >
                <Plus className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* ── Tabs ── */}
          <div className="flex justify-between items-center px-4 md:px-6 py-2 border-b border-[#E2E8F0] bg-white">
            <div className="flex gap-1 items-center min-w-0 bg-[#F7FEFC] rounded-full p-1.5">
              <div className="flex gap-1 items-center overflow-x-auto no-scrollbar min-w-0">
                {TABS.map(s => (
                  <button
                    key={s}
                    onClick={() => { setActiveTab(s); setCurrentPage(1); startLoading(300); }}
                    ref={(el) => { if (el && activeTab === s) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
                    className={`relative px-4 py-2 text-[14px] md:text-[13px] font-semibold md:font-bold rounded-full transition-colors whitespace-nowrap cursor-pointer ${activeTab === s ? 'text-[#00A86B] underline underline-offset-4 decoration-2' : 'text-[#64748B] hover:text-[#0F172A]'}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="hidden md:flex items-center gap-3 shrink-0 ml-4">
              {isAdminView && (isTechSupport ? (
                <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-violet-50 text-violet-700 text-[12px] font-bold"><Wrench className="w-3.5 h-3.5" />Tech queue</span>
              ) : (
                <div className="flex items-center gap-1 bg-[#F1F5F9] rounded-full p-1">
                  {([['all', 'All teams'], ['support', `Support · ${teamCounts.support}`], ['tech', `Tech · ${teamCounts.tech}`], ['sales', `Sales · ${teamCounts.sales}`]] as ['all' | SupportTeam, string][]).map(([k, label]) => (
                    <button key={k} onClick={() => { setTeamFilter(k); setCurrentPage(1); }}
                      className={`h-7 px-3 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors ${teamFilter === k ? (k === 'tech' ? 'bg-violet-600 text-white' : k === 'sales' ? 'bg-[#047857] text-white' : 'bg-white text-[#0F172A] shadow-sm') : 'text-[#64748B] hover:text-[#0F172A]'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              ))}
              <button
                onClick={() => navigate(isAdminView ? STAFF_SOP_PATH : SELLER_SOP_PATH)}
                className="h-8 px-3 rounded-full border border-[#E2E8F0] inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#475569] hover:border-[#00A86B] hover:text-[#00A86B] transition-colors"
              >
                <BookOpen className="w-4 h-4" /> Operational SOPs
              </button>
              <button
                onClick={fetchTickets}
                className={`w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] ${loading ? 'animate-spin' : ''}`}
              >
                <RefreshCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* ── Sellers (desktop): "How can we help?" — a card per category; Raise Ticket opens the form with it chosen ── */}
          {!isAdminView && (
            <div className="hidden md:block">
              <TicketCategoryStrip onRaise={(c) => { setPresetCategory(c); setShowCreateModal(true); }} />
            </div>
          )}

          {/* ── Filter Row (desktop) ── */}
          <div className="hidden md:flex py-3 px-6 border-b border-[#CBD5F5] flex-wrap justify-between items-center gap-3 bg-[#F8FAFC]/50">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative shrink-0">
                <input
                  type="text"
                  placeholder="Search tickets..."
                  value={searchTerm}
                  onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                  className="glass-search-input w-[180px]"
                  style={{ paddingLeft: '2rem' }}
                />
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <GlassDropdown
                label="Subcategory"
                options={subcategoryOptions}
                selected={draftSubcategories}
                onChange={setDraftSubcategories}
                placeholder="Search category..."
                icon={<Tag className="w-3.5 h-3.5" />}
              />

              <GlassDropdown
                label="Status"
                options={STATUS_OPTIONS}
                selected={draftStatuses}
                onChange={setDraftStatuses}
                placeholder="Search status..."
                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />

              <GlassDateFilter
                align="right"
                startDate={draftDateStart}
                endDate={draftDateEnd}
                onDateChange={onDraftDateChange}
                defaultStart={defStart}
                defaultEnd={defEnd}
              />

              <GlassDropdown
                label="Sort By"
                options={SORT_OPTIONS}
                selected={draftSort}
                onChange={setDraftSort}
                placeholder="Sort by..."
                icon={<ArrowUpDown className="w-3.5 h-3.5" />}
              />

              {/* Seller side: "Apply Filters" while changes are pending, then "Clear All" once applied */}
              {(isAdminView || hasDraftFiltersUi.showApply) && (
                <button onClick={() => { (handleApplyFilters)(); hasDraftFiltersUi.markApplied(); }} className="h-9 px-4 shrink-0 rounded-full bg-[#009D64] border border-[#009D64] text-white text-xs font-medium hover:bg-[#008a57] transition-colors cursor-pointer">
                  Apply Filters
                </button>
              )}
              {(isAdminView ? hasDraftFilters : hasDraftFiltersUi.showClear) && (
                <button onClick={handleClearAllFilters} className="h-9 px-4 shrink-0 rounded-full border border-red-200 text-red-500 text-xs font-medium hover:bg-red-50 transition-colors cursor-pointer">
                  Clear All
                </button>
              )}
            </div>

            {!isAdminView && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="h-9 px-5 rounded-full bg-[#00A86B] text-white text-[11px] font-bold hover:bg-[#009B63] transition-colors shadow-sm whitespace-nowrap flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Create Ticket
              </button>
            )}
          </div>
        </div>

        {/* ── Table (desktop) ── */}
        <div className="hidden md:flex bg-white flex-col flex-1 min-h-0 overflow-hidden border-t border-[#E2E8F0]">
          <div className="flex-1 overflow-y-auto overflow-x-hidden w-full relative">
            {loading && <TableLoader />}
            <table className="w-full text-left border-collapse min-w-full">
                <thead className="sticky top-0 z-10 bg-[#E6F9F2] shadow-sm">
                  <tr className="text-xs leading-[18px] font-medium text-[#64748B] uppercase tracking-wider border border-[#B9EFDB]">
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><User className="w-3.5 h-3.5 shrink-0" /><span>Ticket ID</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><FileText className="w-3.5 h-3.5 shrink-0" /><span>Raised By</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><Package className="w-3.5 h-3.5 shrink-0" /><span>AWB(s)</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><Tag className="w-3.5 h-3.5 shrink-0" /><span>Category</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /><span>Status</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><MessageSquare className="w-3.5 h-3.5 shrink-0" /><span>Messages</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 shrink-0" /><span>Created</span></div></th>
                    <th className="py-2 px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? null : paginatedTickets.length > 0 ? (
                    paginatedTickets.map((ticket, i) => (
                      <tr
                        key={ticket._id}
                        className={`border-b border-[#E2E8F0] transition-colors group ${i % 2 === 0 ? 'bg-white' : 'bg-[#E6EDF7]/20'}`}
                      >
                        <td className="p-3 align-top">
                          <div className="text-[12px] font-semibold text-[#00A86B] mb-0.5">#{ticket.ticketNumber}</div>
                          <div className="text-[12px] font-normal text-[#94A3B8]">{formatDate(ticket.createdAt)}</div>
                        </td>
                        <td className="p-3 align-top max-w-[180px]">
                          <TruncatedText text={ticket.fullname} maxLength={22} className="text-[14px] leading-[20px] font-semibold text-[#0F172A]" />
                          <TruncatedText text={ticket.email} maxLength={26} className="text-[12px] leading-[18px] font-normal text-[#94A3B8]" />
                        </td>
                        <td className="p-3 align-top text-[12px] font-normal text-[#475569]">
                          {ticket.awbNumbers.length > 0 ? ticket.awbNumbers.slice(0, 2).join(', ') + (ticket.awbNumbers.length > 2 ? ` +${ticket.awbNumbers.length - 2}` : '') : '—'}
                        </td>
                        <td className="p-3 align-top">
                          <div className="text-[12px] font-normal text-[#0F172A]">{ticket.category}</div>
                          <div className="text-[12px] font-normal text-[#94A3B8]">{ticket.subcategory}</div>
                        </td>
                        <td className="p-3 align-top">
                          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap shadow-sm ${STATUS_BADGE[ticket.status] || 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                            {STATUS_LABEL[ticket.status] || ticket.status}
                          </span>
                          {isAdminView && teamOf(ticket) === 'tech' && (
                            <div className="mt-1"><span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 text-[10px] font-bold"><Wrench className="w-3 h-3" />Tech</span></div>
                          )}
                          {isAdminView && (salesOwnerName(ticket) || teamOf(ticket) === 'sales') && (
                            <div className="mt-1"><span title={salesOwnerName(ticket) ? `${fromSales(ticket) ? 'Raised' : 'Taken'} by sales person ${salesOwnerName(ticket)}` : "Waiting in the sales team's queue"} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F0FDF4] text-[#0F6B38] text-[10px] font-bold whitespace-nowrap"><Target className="w-3 h-3" />Sales · {salesOwnerName(ticket)?.split(' ')[0] || 'queue'}</span></div>
                          )}
                        </td>
                        <td className="p-3 align-top">
                          <span className="flex items-center gap-1 text-[12px] font-normal text-[#64748B]">
                            <MessageSquare className="w-3 h-3" />
                            {ticket.messages.length + 1}
                          </span>
                          {ticket.lastRepliedAt && (
                            <div className="text-[12px] font-normal text-[#94A3B8] mt-0.5">{timeAgo(ticket.lastRepliedAt)}</div>
                          )}
                        </td>
                        <td className="p-3 align-top text-[12px] font-normal text-[#94A3B8]">{formatDateShort(ticket.createdAt)}</td>
                        <td className="p-3 align-top text-right pr-6">
                          <button
                            onClick={() => handleViewTicket(ticket)}
                            className="px-4 py-1.5 rounded-full bg-[#1e3a8a] text-white font-bold text-[10px] hover:bg-[#1e40af] transition-colors shadow-sm"
                          >
                            {ticket.status === 'new' ? 'Open' : 'View'}
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8}>
                        <SupportEmptyState filtered={tickets.length > 0} onCreate={isAdminView ? undefined : () => setShowCreateModal(true)} />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
          </div>

          {totalPages > 0 && (
            <DesktopPagination
              page={currentPage}
              setPage={setCurrentPage}
              totalPages={totalPages}
              rowsPerPage={rowsPerPage}
              setRowsPerPage={setRowsPerPage}
              startIndex={startIndex}
              endIndex={endIndex}
              totalItems={filteredTickets.length}
            />
          )}
        </div>

        {/* ── Ticket Cards (mobile) ── */}
        <div className="md:hidden bg-[#F8FAFC] flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto overflow-x-hidden w-full relative p-2 space-y-2">
            {loading && <TableLoader />}
            {!loading && paginatedTickets.length === 0 && (
              <SupportEmptyState filtered={tickets.length > 0} onCreate={isAdminView ? undefined : () => setShowCreateModal(true)} />
            )}
            {!loading && paginatedTickets.map((ticket) => {
              const statusKey = ticket.status;
              const ribbonColor =
                statusKey === 'resolved' || statusKey === 'closed' ? '#94A3B8' :
                statusKey === 'awaiting_response' ? '#F59E0B' :
                statusKey === 'new' ? '#64748B' : '#00A86B';
              return (
                <div key={ticket._id} className="relative bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                  <StatusRibbon label={STATUS_LABEL[statusKey] || statusKey} color={ribbonColor} />

                  <div className="pt-7 px-3 pb-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[12px] font-semibold text-[#64748B]">Ticket ID</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[12px] font-semibold text-[#00A86B]">{ticket.ticketNumber}</span>
                        <span className="text-[12px] font-normal text-[#94A3B8]">{formatDate(ticket.createdAt)}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[12px] font-normal text-[#64748B] truncate flex-1">
                        AWB(s): {ticket.awbNumbers.length > 0 ? ticket.awbNumbers.slice(0, 2).join(', ') + (ticket.awbNumbers.length > 2 ? ` +${ticket.awbNumbers.length - 2}` : '') : 'N/A'}
                      </span>
                      <TruncatedText
                        text={ticket.subcategory}
                        maxLength={18}
                        tooltipAlign="right"
                        className="text-[12px] font-normal text-[#64748B] shrink-0"
                      />
                    </div>

                    {isAdminView && teamOf(ticket) === 'tech' && (
                      <div className="mb-1"><span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 text-[10px] font-bold"><Wrench className="w-3 h-3" />With Tech team</span></div>
                    )}
                    {isAdminView && (salesOwnerName(ticket) || teamOf(ticket) === 'sales') && (
                      <div className="mb-1"><span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F0FDF4] text-[#0F6B38] text-[10px] font-bold"><Target className="w-3 h-3" />{salesOwnerName(ticket) ? `${fromSales(ticket) ? 'Raised' : 'Taken'} by sales · ${salesOwnerName(ticket)}` : "In the sales team's queue"}</span></div>
                    )}
                    <div className="text-[12px] font-normal text-[#94A3B8] mb-0.5">
                      Resolution Due By: {formatDate(new Date(new Date(ticket.createdAt).getTime() + 24 * 60 * 60 * 1000).toISOString())}
                    </div>
                    <div className="text-[12px] font-normal text-[#94A3B8] mb-2">
                      Last Updated: {formatDate(ticket.lastRepliedAt || ticket.createdAt)}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleViewTicket(ticket)}
                        className="flex-1 h-8 rounded-full bg-[#1e3a8a] hover:bg-[#1e40af] text-white text-[11px] font-bold transition-colors"
                      >
                        {ticket.status === 'new' ? 'Open' : 'Update'}
                      </button>
                      <button
                        onClick={() => handleViewTicket(ticket)}
                        className="flex-1 h-8 rounded-full border border-[#E2E8F0] text-[#475569] text-[11px] font-bold hover:bg-[#F8FAFC] transition-colors"
                      >
                        View
                      </button>
                      <div className="relative shrink-0">
                        <button
                          onClick={() => setMobileActionMenuId(mobileActionMenuId === ticket._id ? null : ticket._id)}
                          className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] transition-colors"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {mobileActionMenuId === ticket._id && (
                          <>
                            <div className="fixed inset-0 z-40" onClick={() => setMobileActionMenuId(null)} />
                            <div className="absolute right-0 bottom-full mb-2 w-40 bg-white rounded-xl shadow-xl border border-[#E2E8F0] py-1.5 z-50">
                              <button
                                onClick={() => { setMobileActionMenuId(null); handleViewTicket(ticket); }}
                                className="w-full text-left px-4 py-2 text-[12px] font-medium text-[#475569] hover:bg-[#F8FAFC]"
                              >
                                View Details
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile pagination */}
          {totalPages > 1 && (
            <div className="md:hidden shrink-0 px-4 py-3 border-t border-[#E2E8F0] bg-white flex items-center justify-between gap-2">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="h-9 px-4 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="text-[12px] font-semibold text-[#64748B]">Page {currentPage} of {totalPages}</span>
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="h-9 px-4 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile Filters Bottom Sheet ── */}
      <AnimatePresence>
        {isMobileFiltersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[140] md:hidden flex items-end justify-center"
            onClick={() => setIsMobileFiltersOpen(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="bg-white rounded-t-3xl border-t border-[#E2E8F0] shadow-2xl w-full max-h-[85vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between sticky top-0 bg-white z-10">
                <h3 className="font-bold text-slate-800 text-base">Filters</h3>
                <button onClick={() => setIsMobileFiltersOpen(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-3">
                {/* Date range — pill style, matches reference */}
                <GlassDateFilter
                  className="w-full [&_.glass-dropdown-trigger]:!w-full [&_.glass-dropdown-trigger]:!h-11 [&_.glass-dropdown-trigger]:!min-w-0 [&_.glass-dropdown-trigger]:!rounded-full"
                  startDate={draftDateStart}
                  endDate={draftDateEnd}
                  onDateChange={onDraftDateChange}
                  defaultStart={defStart}
                  defaultEnd={defEnd}
                />

                {/* Search */}
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search by name, email, or contact..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="w-full h-11 pl-4 pr-10 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] placeholder:text-slate-400"
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {/* Subcategory */}
                <GlassDropdown
                  label="Subcategory"
                  options={subcategoryOptions}
                  selected={draftSubcategories}
                  onChange={setDraftSubcategories}
                  placeholder="Choose Subcategory"
                  className="w-full [&_.glass-dropdown-trigger]:!w-full [&_.glass-dropdown-trigger]:!h-11 [&_.glass-dropdown-trigger]:!min-w-0 [&_.glass-dropdown-trigger]:!rounded-full"
                />

                {/* Status */}
                <GlassDropdown
                  label="Status"
                  options={STATUS_OPTIONS}
                  selected={draftStatuses}
                  onChange={setDraftStatuses}
                  placeholder="Select Status"
                  className="w-full [&_.glass-dropdown-trigger]:!w-full [&_.glass-dropdown-trigger]:!h-11 [&_.glass-dropdown-trigger]:!min-w-0 [&_.glass-dropdown-trigger]:!rounded-full"
                />

                {/* Sort By */}
                <GlassDropdown
                  label="Sort By"
                  options={SORT_OPTIONS}
                  selected={draftSort}
                  onChange={setDraftSort}
                  placeholder="Sort By"
                  className="w-full [&_.glass-dropdown-trigger]:!w-full [&_.glass-dropdown-trigger]:!h-11 [&_.glass-dropdown-trigger]:!min-w-0 [&_.glass-dropdown-trigger]:!rounded-full"
                />
              </div>

              <div className="px-6 py-4 border-t border-[#E2E8F0] flex items-center gap-3 sticky bottom-0 bg-white">
                <button
                  onClick={() => { handleClearAllFilters(); setIsMobileFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full border border-[#00A86B] text-[#00A86B] text-sm font-bold hover:bg-[#F0FDF4] transition-colors"
                >
                  Reset All
                </button>
                <button
                  onClick={() => { handleApplyFilters(); setIsMobileFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full bg-[#009D64] text-white text-sm font-bold hover:bg-[#009B63] transition-colors shadow-sm"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Ticket Detail Drawer ── */}
      {selectedTicket && (
        <div className="fixed inset-0 z-[110] flex items-end md:items-center justify-center md:p-6">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => setSelectedTicket(null)} />
          <motion.div role="dialog" aria-modal="true" aria-label={`Ticket ${selectedTicket.ticketNumber}`}
            initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full md:max-w-[780px] h-full md:h-[88vh] bg-white md:rounded-2xl shadow-[0_30px_80px_-20px_rgba(15,23,42,0.45)] overflow-y-auto flex flex-col">
            {/* Drawer header */}
            <div className="sticky top-0 bg-white z-20 px-5 md:px-7 py-4 md:py-5 border-b border-[#E2E8F0] flex justify-between items-start">
              <div>
                <div className="flex items-center gap-2.5 mb-1 flex-wrap">
                  <h3 className="text-[17px] md:text-[20px] font-bold text-[#0F172A]">Ticket #{selectedTicket.ticketNumber}</h3>
                  <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${STATUS_BADGE[selectedTicket.status] || ''}`}>
                    {STATUS_LABEL[selectedTicket.status] || selectedTicket.status}
                  </span>
                  {isAdminView && (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${TEAM_BADGE[teamOf(selectedTicket)]}`}>
                      {teamOf(selectedTicket) === 'tech' ? <Wrench className="w-3 h-3" /> : teamOf(selectedTicket) === 'sales' ? <Target className="w-3 h-3" /> : <Headphones className="w-3 h-3" />}{TEAM_LABEL[teamOf(selectedTicket)]}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#64748B]">
                  {fromSales(selectedTicket)
                    ? isAdminView
                      ? <>Raised by sales person <b className="text-[#0F6B38]">{selectedTicket.raisedBy?.name}</b>{selectedTicket.raisedBy?.employeeId ? ` (${selectedTicket.raisedBy.employeeId})` : ''} for {selectedTicket.fullname}</>
                      : <>Raised for you by {selectedTicket.raisedBy?.name || 'our sales team'} (sales team)</>
                    : isAdminView ? <>Raised by {selectedTicket.fullname}</> : <>Raised</>} · {formatDate(selectedTicket.createdAt)}
                </p>
              </div>
              <button onClick={() => setSelectedTicket(null)} aria-label="Close" className="w-9 h-9 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 flex flex-col px-5 md:px-7 pt-5 space-y-5">
              {/* Ticket meta */}
              {isAdminView && (
              <details className="group rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] open:bg-white transition-colors">
                <summary className="list-none cursor-pointer select-none px-4 py-3 flex items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-[#0F172A]">Ticket &amp; seller details</span>
                    <span className="block text-[11.5px] text-[#64748B] truncate">{selectedTicket.category} · {selectedTicket.subcategory}</span>
                  </span>
                  <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0 transition-transform group-open:rotate-180" />
                </summary>
              <div className="px-4 pb-4 pt-1 space-y-2 text-xs border-t border-[#EEF2F6]">
                <div className="flex justify-between"><span className="text-[#64748B]">Category</span><span className="text-[12px] font-normal md:font-semibold text-[#0F172A]">{selectedTicket.category}</span></div>
                <div className="flex justify-between"><span className="text-[#64748B]">Subcategory</span><span className="text-[12px] font-normal md:font-semibold text-[#0F172A] text-right max-w-[60%]">{selectedTicket.subcategory}</span></div>
                <div className="flex justify-between"><span className="text-[#64748B]">Email</span><span className="text-[12px] font-normal md:font-semibold text-[#0F172A]">{selectedTicket.email}</span></div>
                <div className="flex justify-between gap-3"><span className="text-[#64748B]">Replies emailed to</span><span className="text-[12px] font-normal md:font-semibold text-[#0F172A] text-right break-all">{selectedTicket.replyEmail || 'Registered email'}</span></div>
                <div className="flex justify-between"><span className="text-[#64748B]">Phone</span><span className="text-[12px] font-normal md:font-semibold text-[#0F172A]">{selectedTicket.phoneNumber}</span></div>
                <div className="flex justify-between"><span className="text-[#64748B]">Company</span><span className="text-[12px] font-normal md:font-semibold text-[#0F172A]">{selectedTicket.company}</span></div>
                {selectedTicket.awbNumbers.length > 0 && (
                  <div className="flex justify-between"><span className="text-[#64748B]">AWB(s)</span><span className="text-[12px] font-normal md:font-semibold text-[#0F172A]">{selectedTicket.awbNumbers.join(', ')}</span></div>
                )}
              </div>
              </details>
              )}

              {/* Staff: what the SOPs require for this kind of ticket, to check the seller sent it */}
              {isAdminView && <TicketSopHint subcategory={selectedTicket.subcategory} sopPath={STAFF_SOP_PATH} staff />}

              {/* Conversation — WhatsApp-style thread */}
              <div>
                <h4 className="text-xs font-bold text-[#64748B] uppercase tracking-wide mb-3">Conversation</h4>
                <TicketChat
                  viewer={isAdminView ? 'admin' : 'user'}
                  opening={{
                    name: selectedTicket.fullname, at: selectedTicket.createdAt, message: selectedTicket.message,
                    category: selectedTicket.category, subcategory: selectedTicket.subcategory,
                    reference: (selectedTicket.awbNumbers || []).join(', ') || undefined,
                    extra: selectedTicket.attachments?.length
                      ? <TicketAttachments key={selectedTicket._id} ticketId={selectedTicket._id} attachments={selectedTicket.attachments} />
                      : undefined,
                  }}
                  messages={selectedTicket.messages} />
              </div>

              {/* Staff only: team queue, move to the other team, internal notes (the seller never sees this part) */}
              {isAdminView && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-amber-800 uppercase tracking-wide flex items-center gap-1.5"><StickyNote className="w-3.5 h-3.5" />Internal · only staff see this</h4>
                  </div>
                  {/* Move it to another team's queue */}
                  {selectedTicket.status !== 'closed' && selectedTicket.status !== 'resolved' && !transferTo && (
                    <div className="flex flex-wrap gap-2">
                      {transferTargets(selectedTicket, isTechSupport).map(to => (
                        <button key={to} onClick={() => { setTransferTo(to); setShowHandback(false); setStaffError(''); }}
                          className={`h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 ${TRANSFER_STYLE[to]}`}>
                          <ArrowLeftRight className="w-3.5 h-3.5" />{to === 'support' ? 'Send back to Support' : to === 'tech' ? 'Transfer to Tech' : salesOwnerName(selectedTicket) ? `Transfer to Sales (${salesOwnerName(selectedTicket)})` : 'Transfer to Sales team'}
                        </button>
                      ))}
                    </div>
                  )}

                  {transferTo && (
                    <div className="space-y-2">
                      <textarea value={transferNote} onChange={e => setTransferNote(e.target.value)} autoFocus maxLength={2000}
                        placeholder={transferTo === 'support' ? 'What was done? e.g. "Fixed the webhook, please confirm with the seller and close"'
                          : transferTo === 'tech' ? 'What should Tech check? e.g. "Shopify orders not syncing since 24 Nov, API key looks fine"'
                          : 'What should the sales person do? e.g. "Seller wants lower rates for Zone E — please call and discuss"'}
                        className="w-full h-20 p-3 rounded-xl border border-amber-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-200 resize-none" />
                      <p className="text-[11px] text-amber-800">{transferTo === 'support' ? 'The ticket goes back to the Support queue.'
                        : transferTo === 'tech' ? 'The tech team gets an email, and the seller is told the technical team is looking into it.'
                        : salesOwnerName(selectedTicket) ? `It goes back to ${salesOwnerName(selectedTicket)}, who is notified. The seller is told the sales team will call them.`
                        : 'Every active sales person is notified (bell + sound). The first one to open it takes it — then only they see it. The seller is told the sales team will call them.'}</p>
                      <div className="flex gap-2">
                        <button onClick={handleTransfer} disabled={staffBusy === 'transfer'}
                          className="h-8 px-3 rounded-lg bg-[#0F172A] text-white text-[11px] font-bold disabled:opacity-50">{staffBusy === 'transfer' ? 'Moving…' : `Send to ${TEAM_LABEL[transferTo]}`}</button>
                        <button onClick={() => { setTransferTo(null); setTransferNote(''); setStaffError(''); }} className="h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[11px] font-semibold text-[#475569]">Cancel</button>
                      </div>
                    </div>
                  )}

                  {/* Waiting in the sales team's queue */}
                  {teamOf(selectedTicket) === 'sales' && !salesOwnerName(selectedTicket) && selectedTicket.status !== 'closed' && selectedTicket.status !== 'resolved' && (
                    <p className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-[11.5px] text-[#065F46]">Waiting in the sales team's queue — the first sales person to open it takes it.</p>
                  )}

                  {/* A sales person has it (raised it, or took it from the queue): send it back to them so they call the seller */}
                  {salesOwnerName(selectedTicket) && (
                    <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11.5px] text-[#065F46]">{fromSales(selectedTicket) ? <>Raised by <b>{selectedTicket.raisedBy?.name}</b> (sales) on a call.</> : <>Taken by <b>{selectedTicket.salesAssignee?.name}</b> (sales) from the sales team's queue.</>} They are notified of replies, notes and closing.</p>
                        {!showHandback && (
                          <button onClick={() => { setShowHandback(true); setTransferTo(null); setStaffError(''); setHandbackClose(selectedTicket.status !== 'closed' && selectedTicket.status !== 'resolved'); }}
                            className="h-8 px-3 rounded-lg bg-[#047857] text-white text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 hover:bg-[#065F46]">
                            <Undo2 className="w-3.5 h-3.5" />Send back to sales person
                          </button>
                        )}
                      </div>
                      {showHandback && (
                        <div className="space-y-2">
                          <textarea value={handbackNote} onChange={e => setHandbackNote(e.target.value)} autoFocus maxLength={2000}
                            placeholder='What was done / what to tell the seller, e.g. "COD of 12 Nov was released today, UTR 1234 — please confirm with the seller"'
                            className="w-full h-20 p-3 rounded-xl border border-[#A7F3D0] bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#A7F3D0] resize-none" />
                          {selectedTicket.status !== 'closed' && selectedTicket.status !== 'resolved' && (
                            <label className="flex items-center gap-2 text-[11.5px] text-[#065F46] cursor-pointer">
                              <input type="checkbox" checked={handbackClose} onChange={e => setHandbackClose(e.target.checked)} className="h-3.5 w-3.5 accent-[#047857]" />
                              Also close the ticket (the issue is solved)
                            </label>
                          )}
                          <p className="text-[11px] text-[#065F46]">{salesOwnerName(selectedTicket) || 'The sales person'} gets a notification to call the seller. The seller doesn't see this note.</p>
                          <div className="flex gap-2">
                            <button onClick={handleHandback} disabled={staffBusy === 'handback'}
                              className="h-8 px-3 rounded-lg bg-[#0F172A] text-white text-[11px] font-bold disabled:opacity-50">{staffBusy === 'handback' ? 'Sending…' : 'Send to sales person'}</button>
                            <button onClick={() => { setShowHandback(false); setHandbackNote(''); setStaffError(''); }} className="h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[11px] font-semibold text-[#475569]">Cancel</button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(selectedTicket.internalNotes || []).length > 0 && (
                    <ul className="space-y-2">
                      {(selectedTicket.internalNotes || []).map((n, i) => (
                        <li key={i} className={`rounded-lg bg-white border p-3 ${n.kind === 'handback' ? 'border-[#A7F3D0]' : n.kind === 'sales' ? 'border-sky-200' : 'border-amber-100'}`}>
                          <div className="flex items-center gap-2 mb-1 text-[10px]">
                            <span className={`font-bold ${n.kind === 'handback' ? 'text-[#047857]' : n.kind === 'sales' ? 'text-sky-700' : 'text-amber-800'}`}>{noteHeading(n)}</span>
                            <span className="text-[#94A3B8]">{formatDate(n.at)}</span>
                          </div>
                          <p className="text-xs text-[#475569] whitespace-pre-wrap">{n.note}</p>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex gap-2">
                    <input value={noteText} onChange={e => setNoteText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleAddNote(); }}
                      placeholder="Add a note for the team…"
                      className="flex-1 h-8 px-3 rounded-lg border border-amber-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-200" />
                    <button onClick={handleAddNote} disabled={staffBusy === 'note' || !noteText.trim()}
                      className="h-8 px-3 rounded-lg border border-amber-300 bg-white text-amber-800 text-[11px] font-bold disabled:opacity-50">{staffBusy === 'note' ? 'Adding…' : 'Add note'}</button>
                  </div>
                  {staffError && <p className="text-[11px] font-semibold text-red-600">{staffError}</p>}
                </div>
              )}

              {/* Reply box — hidden if closed */}
              {selectedTicket.status !== 'closed' && selectedTicket.status !== 'resolved' && (
                <div className="sticky bottom-0 z-20 mt-auto -mx-5 md:-mx-7 px-5 md:px-7 py-3 bg-white border-t border-[#E2E8F0]">
                  <div className="flex items-end gap-3">
                  <div className="flex-1 flex items-end rounded-xl bg-[#EEF0F2] pl-4 pr-2 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#00A86B]/25 transition-all">
                    {/* several lines tall; drag the corner for more. Enter = new line, Ctrl + Enter sends */}
                    <textarea
                      value={replyText}
                      onChange={e => setReplyText(e.target.value.slice(0, replyMax))}
                      onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) { e.preventDefault(); if (replyText.trim() && !replying) handleReply(); } }}
                      rows={isAdminView ? 5 : 3}
                      maxLength={replyMax}
                      className={`flex-1 ${isAdminView ? 'min-h-[120px]' : 'min-h-[76px]'} max-h-[50vh] py-2.5 text-[13.5px] leading-5 bg-transparent focus:outline-none resize-y`}
                      placeholder={isAdminView ? 'Write your reply to the seller…' : 'Reply'}
                      aria-label="Reply"
                    />
                  </div>
                    <button
                      onClick={handleReply}
                      disabled={replying || !replyText.trim()}
                      aria-label="Send reply"
                      className="w-11 h-11 shrink-0 rounded-full bg-[#00A86B] text-white flex items-center justify-center hover:bg-[#009B63] disabled:bg-[#E2E8F0] disabled:text-white transition-colors"
                    >
                      {replying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 -ml-0.5" />}
                    </button>
                  </div>
                  <div className="mt-1 px-2 flex items-center justify-between gap-3 text-[11px]">
                    <span className="text-[#94A3B8]">
                      Ctrl + Enter to send{isAdminView ? ` · also emailed to ${selectedTicket.replyEmail || 'the seller\'s registered email'}` : ''}
                    </span>
                    <span className={replyText.length >= replyMax ? 'text-red-600 font-semibold' : replyText.length > replyMax * 0.9 ? 'text-amber-600' : 'text-[#94A3B8]'}>
                      {replyText.length}/{replyMax}
                    </span>
                  </div>
                  <div className="flex gap-2 mt-2">
                    {isAdminView && (
                      <button
                        onClick={handleClose}
                        disabled={closing}
                        className="h-9 px-4 rounded-lg border border-[#E2E8F0] text-[#475569] text-xs font-semibold hover:bg-[#F8FAFC] disabled:opacity-50"
                      >
                        {closing ? 'Closing…' : 'Mark Closed'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {(selectedTicket.status === 'closed' || selectedTicket.status === 'resolved') && (
                <div className="text-center py-3 text-[11px] font-semibold text-slate-400 bg-slate-50 rounded-xl">
                  This ticket is closed.
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}

      <AnimatePresence>
        {showArrivalProgress && (
          <motion.div
            className="fixed top-0 inset-x-0 z-[400] h-[3px] pointer-events-none"
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <motion.div
              className="h-full bg-[#00A86B] shadow-[0_0_8px_rgba(0,168,107,0.6)] rounded-r-full"
              initial={{ width: '0%' }}
              animate={{ width: ['0%', '65%', '88%', '100%'] }}
              transition={{ duration: 1.2, times: [0, 0.35, 0.8, 1], ease: 'easeOut' }}
              onAnimationComplete={() => setShowArrivalProgress(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Create Ticket Modal ── */}
      <AnimatePresence>
        {showCreateModal && (
          <CreateTicketModal
            onClose={() => { setShowCreateModal(false); setTicketPrefill(null); setPresetCategory(null); }}
            onCreated={ticket => setTickets(prev => [ticket, ...prev])}
            prefill={ticketPrefill}
            presetCategory={presetCategory}
            staff={isAdmin}
          />
        )}
      </AnimatePresence>
    </AdminLayout>
  );
}

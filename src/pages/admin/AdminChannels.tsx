import type { ReactNode } from 'react';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import {
  ArrowLeft, Plus, ShoppingBag, BookOpen, Layers, CheckCircle2, PauseCircle, ChevronDown, Check,
  Trash2, Pencil, RefreshCw, Loader2, AlertTriangle, Download, ChevronRight, Copy, Zap, Link2, ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { apiClient } from '../../services/apiClient';
import { ShineButton } from '../../components/ui/ShineButton';
import wooCommerceLogo from '../../assets/woo-commerce-logo.webp';
import shopifyLogo from '../../assets/shopify-logo.png';

type ChannelView = 'list' | 'add' | 'woocommerce' | 'shopify';

// ─── Pill single-select dropdown ────────────────────────────────────────────
interface PillOption { label: string; value: string; }
function PillSelect({ value, onChange, options, placeholder = 'Please Select', className = '' }: {
  value: string; onChange: (v: string) => void; options: PillOption[]; placeholder?: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selectedLabel = options.find(o => o.value === value)?.label;

  return (
    <div ref={ref} className={`relative w-full ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className={`w-full h-11 px-4 border rounded-full text-[13px] font-medium transition-all flex items-center justify-between gap-2 ${open ? 'border-[#00A86B] ring-2 ring-[#00A86B]/10 bg-white text-[#0F172A]' : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#00A86B]/50'}`}
      >
        <span className={`truncate ${!selectedLabel ? 'text-[#94A3B8]' : ''}`}>{selectedLabel || placeholder}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }} className="shrink-0 text-[#94A3B8]">
          <ChevronDown className="w-4 h-4" />
        </motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="absolute top-[calc(100%+6px)] left-0 w-full bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.15)] z-20 overflow-hidden py-1.5"
            >
              <div className="max-h-[240px] overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
                {options.length === 0 ? (
                  <div className="px-4 py-3 text-[13px] text-[#94A3B8] font-medium">No options</div>
                ) : options.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => { onChange(opt.value); setOpen(false); }}
                    className={`w-full text-left px-4 py-2.5 text-[13px] transition-colors flex items-center justify-between gap-2 ${value === opt.value ? 'bg-[#F0FDF4] text-[#00A86B] font-bold' : 'text-[#475569] font-semibold hover:bg-[#F8FAFC] hover:text-[#0F172A]'}`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {value === opt.value && <Check className="w-4 h-4 text-[#00A86B] shrink-0" />}
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Types ──────────────────────────────────────────────────────────────────
interface Channel {
  _id: string;
  channel: 'WooCommerce' | 'Shopify';
  storeName: string;
  storeURL: string;
  storeClientId?: string;
  storeClientSecret?: string;
  storeAccessToken?: string;
  orderSyncFrequency?: string;
  paymentStatus?: { COD?: string; Prepaid?: string };
  multiSeller?: boolean;
  syncInventory?: boolean;
  syncFromDate?: string;
  lastSync?: string;
  importStatuses?: string[];
  /** 'oauth' = connected with one click (QuickPost Shopify app); 'manual' = Client ID / Secret */
  connection?: 'oauth' | 'manual';
  myshopifyDomain?: string;
  /** one-click store that lost access (app uninstalled / access expired): needs Reconnect */
  appDisconnectedAt?: string;
  appDisconnectReason?: string;
}

// Why Shopify sent the seller back without connecting (backend: Channels/Shopify/shopifyApp.js oauthCallback)
const SHOPIFY_CONNECT_ERRORS: Record<string, string> = {
  invalid: "Shopify's reply could not be verified. Please try connecting again.",
  expired: 'The connection took too long or was started in another window. Please try again.',
  declined: 'The QuickPost app was not installed on your Shopify store.',
  token: 'Shopify did not complete the connection. Please try again.',
  scopes: 'QuickPost needs all the requested permissions to sync orders and tracking. Please connect again and approve them.',
  server: 'Something went wrong while connecting Shopify. Please try again.',
};

/** One-click connect / reconnect: Shopify's install page for this store (the browser leaves the panel). */
async function startShopifyInstall(shop: string): Promise<string> {
  const res = await apiClient.post('/channel/shopify/oauth/start', { shop });
  return res.data?.installUrl;
}

// WooCommerce order statuses that can be imported (backend: Channels/WooCommerce/wooOrderSync.js). "Pending payment"
// is deliberately not offered: that order has not been paid yet.
const WOO_IMPORT_STATUSES: { value: string; label: string; hint: string }[] = [
  { value: 'processing', label: 'Processing', hint: 'COD orders and paid online orders — recommended' },
  { value: 'on-hold', label: 'On hold', hint: 'e.g. bank transfer / cheque not confirmed yet' },
  { value: 'completed', label: 'Completed', hint: 'orders the store already marked complete' },
];

const emptyForm = {
  storeName: '', storeURL: '', storeClientId: '', storeClientSecret: '',
  storeAccessToken: '', syncDate: '', importStatuses: ['processing'] as string[],
};

const VIEW_PARAM_TO_VIEW: Record<string, ChannelView> = {
  add: 'add', woocommerce: 'woocommerce', shopify: 'shopify',
};

// Admin API access scopes the Shopify app must have for order sync + fulfilment push-back.
const SHOPIFY_SCOPES = [
  'read_orders', 'read_all_orders', 'write_orders',
  'read_order_edits', 'write_order_edits',
  'read_locations',
  'read_fulfillments', 'write_fulfillments',
  'read_merchant_managed_fulfillment_orders', 'write_merchant_managed_fulfillment_orders',
  'read_assigned_fulfillment_orders', 'write_assigned_fulfillment_orders',
  'read_third_party_fulfillment_orders', 'write_third_party_fulfillment_orders',
];

function ShopifyScopesDetail() {
  const [copied, setCopied] = useState(false);
  const copyAll = () => {
    try {
      navigator.clipboard.writeText(SHOPIFY_SCOPES.join(','));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked: the scopes are still listed to copy by hand */ }
  };
  return (
    <div className="space-y-2">
      <p>
        Open the app → Versions/Configuration → Admin API access scopes and enable all of the
        scopes below, then click Release/Deploy the version.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {SHOPIFY_SCOPES.map(s => (
          <span key={s} className="px-2 py-0.5 rounded-md bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-mono text-[#334155]">{s}</span>
        ))}
      </div>
      <button type="button" onClick={copyAll}
        className="flex items-center gap-1.5 h-7 px-2.5 rounded-full border border-[#00A86B] text-[#00A86B] text-[11px] font-bold hover:bg-[#F0FDF4] transition-colors">
        <Copy className="w-3 h-3" /> {copied ? 'Copied!' : 'Copy all scopes'}
      </button>
    </div>
  );
}

function ShopifyGuideSteps({ steps }: { steps: { title: string; detail: ReactNode }[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  return (
    <ol className="space-y-1.5">
      {steps.map((step, i) => {
        const isOpen = openIndex === i;
        return (
          <li key={i} className="rounded-xl border border-[#E2E8F0] overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : i)}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] transition-colors"
            >
              <span className="w-5 h-5 rounded-full bg-[#00A86B] text-white text-[10px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
              <span className="flex-1 text-[12px] font-semibold text-[#334155]">{step.title}</span>
              <ChevronRight className={`w-3.5 h-3.5 text-[#94A3B8] shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
            </button>
            {isOpen && (
              <div className="px-4 pb-3 pt-1 text-[12px] text-[#475569] leading-relaxed border-t border-[#F1F5F9] bg-[#FAFBFC]">
                {step.detail}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function AdminChannels() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view: ChannelView = VIEW_PARAM_TO_VIEW[searchParams.get('view') || ''] || 'list';
  const editId = searchParams.get('id') || '';
  const isEditing = !!editId;
  const isWoo = view === 'woocommerce';

  // ── List state
  const [channels, setChannels]           = useState<Channel[]>([]);
  const [loading, setLoading]             = useState(false);
  const [listError, setListError]         = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId]       = useState<string | null>(null);
  const [syncingId, setSyncingId]         = useState<string | null>(null);
  // Mobile: the built-in Manual channel is dated from account creation.
  const [manualSince, setManualSince]     = useState<string | null>(null);
  const [manualOpen, setManualOpen]       = useState(false);
  useEffect(() => {
    apiClient.get('/user/getUserDetails')
      .then(res => { const d = res.data?.user?.createdAt; if (d) setManualSince(d); })
      .catch(() => {});
  }, []);

  // ── Shopify one-click (QuickPost app): available? + the result of a connection coming back from Shopify
  const [oneClick, setOneClick]           = useState<boolean | null>(null);
  const [shopInput, setShopInput]         = useState('');
  const [connecting, setConnecting]       = useState<string | null>(null); // channel id / 'new' while leaving for Shopify
  const [connectErr, setConnectErr]       = useState('');
  const [showManual, setShowManual]       = useState(false);
  const [editConnection, setEditConnection] = useState<'oauth' | 'manual'>('manual');
  const [connectMsg, setConnectMsg]       = useState<{ ok: boolean; text: string } | null>(null);
  const claimHandled = useRef(false);
  useEffect(() => {
    apiClient.get('/channel/shopify/app-config')
      .then(res => setOneClick(!!res.data?.enabled))
      .catch(() => setOneClick(false));
  }, []);

  // Back from Shopify: ?shopify=connect&claim=… links the store to this account; ?shopify=error&reason=… says why not
  useEffect(() => {
    const status = searchParams.get('shopify');
    if (!status || claimHandled.current) return;
    claimHandled.current = true;
    const claim = searchParams.get('claim');
    const reason = searchParams.get('reason') || 'server';
    setSearchParams({}, { replace: true });
    if (status === 'error') {
      setConnectMsg({ ok: false, text: SHOPIFY_CONNECT_ERRORS[reason] || SHOPIFY_CONNECT_ERRORS.server });
      return;
    }
    if (status !== 'connect' || !claim) return;
    setConnectMsg({ ok: true, text: 'Finishing the Shopify connection…' });
    apiClient.post('/channel/shopify/oauth/claim', { claim })
      .then(res => {
        const extra = res.data?.webhookError ? ` ${res.data.webhookError}` : '';
        setConnectMsg({ ok: true, text: `${res.data?.message || 'Shopify store connected.'}${extra}` });
        fetchChannels();
      })
      .catch(err => setConnectMsg({ ok: false, text: err?.response?.data?.message || SHOPIFY_CONNECT_ERRORS.server }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connectShopify = async (shop: string, key: string) => {
    setConnectErr(''); setConnecting(key);
    try {
      const url = await startShopifyInstall(shop);
      if (!url) throw new Error('no url');
      window.location.assign(url); // to Shopify's install page; Shopify sends the seller back here
    } catch (err: any) {
      const text = err?.response?.data?.message || 'Could not start the Shopify connection. Please try again.';
      if (key === 'new') setConnectErr(text); else setConnectMsg({ ok: false, text });
      setConnecting(null);
    }
  };

  // ── Form state
  const [form, setForm]                   = useState(emptyForm);
  const [formErrors, setFormErrors]       = useState<Record<string, string>>({});
  const [submitting, setSubmitting]       = useState(false);
  const [editLoading, setEditLoading]     = useState(false);

  const goToView = (v: ChannelView | 'list', id?: string) => {
    const params: Record<string, string> = {};
    if (v !== 'list') params.view = v;
    if (id) params.id = id;
    setSearchParams(params, { replace: false });
  };

  const resetForm = () => { setForm(emptyForm); setFormErrors({}); };

  // ── Fetch all channels (called on list view mount / after mutations)
  const fetchChannels = useCallback(async () => {
    setLoading(true); setListError('');
    try {
      const res = await apiClient.get('/channel/getAllChannel');
      setChannels(res.data?.data || []);
    } catch {
      setListError('Failed to load channels. Please refresh.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (view === 'list') fetchChannels();
  }, [view, fetchChannels]);

  // ── Pre-fill form when editing an existing channel
  useEffect(() => {
    if (!editId || (view !== 'woocommerce' && view !== 'shopify')) return;
    setEditLoading(true);
    apiClient.get(`/channel/getOneChannel/${editId}`)
      .then(res => {
        const ch: Channel = res.data?.data || res.data || {};
        setEditConnection(ch.connection === 'oauth' ? 'oauth' : 'manual');
        setForm({
          storeName:          ch.storeName || '',
          storeURL:           ch.storeURL || '',
          storeClientId:      ch.storeClientId || '',
          storeClientSecret:  ch.storeClientSecret || '',
          storeAccessToken:   ch.storeAccessToken || '',
          syncDate:           ch.syncFromDate ? ch.syncFromDate.slice(0, 10) : '',
          importStatuses:     ch.importStatuses?.length ? ch.importStatuses : ['processing'],
        });
      })
      .catch(() => {})
      .finally(() => setEditLoading(false));
  }, [editId, view]);

  // ── Submit: create or update
  const handleSubmit = async () => {
    if (isEditing && !isWoo && editConnection === 'oauth') {
      if (!form.storeName.trim()) { setFormErrors({ storeName: 'Required' }); return; }
      setSubmitting(true);
      try {
        await apiClient.put(`/channel/updateChannel/${editId}`, { storeName: form.storeName.trim() });
        resetForm(); goToView('list');
      } catch (e: any) {
        setFormErrors({ submit: e?.response?.data?.message || 'Failed to save. Please try again.' });
      } finally { setSubmitting(false); }
      return;
    }
    const errs: Record<string, string> = {};
    if (!form.storeName.trim())      errs.storeName      = 'Required';
    if (!form.storeURL.trim())       errs.storeURL       = 'Required';
    if (!form.storeClientId.trim())  errs.storeClientId  = 'Required';
    if (!form.storeClientSecret.trim()) errs.storeClientSecret = 'Required';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const body: Record<string, any> = {
        channel:          isWoo ? 'WooCommerce' : 'Shopify',
        storeName:        form.storeName.trim(),
        storeURL:         form.storeURL.trim(),
        storeClientId:    form.storeClientId.trim(),
        storeClientSecret: form.storeClientSecret.trim(),
      };
      if (isWoo) {
        body.importStatuses = form.importStatuses.length ? form.importStatuses : ['processing'];
        // past orders are imported once, when the store is connected
        if (form.syncDate && !isEditing) body.syncDate = form.syncDate;
      }

      if (isEditing) {
        const res = await apiClient.put(`/channel/updateChannel/${editId}`, body);
        // saved, but the store's order sync could not be set up: say why and stay on the form
        if (res?.data?.webhookStatus === 'failed') {
          setFormErrors({ submit: `Channel saved, but orders will not sync yet. ${res.data.webhookError || ''}`.trim() });
          return;
        }
      } else {
        await apiClient.post('/channel/storeAllChannelDetails', body);
      }
      resetForm();
      goToView('list');
    } catch (e: any) {
      setFormErrors({ submit: e?.response?.data?.message || 'Failed to save channel. Please try again.' });
    } finally { setSubmitting(false); }
  };

  // ── Delete with confirmation
  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await apiClient.delete(`/channel/delete/${id}`);
      setChannels(prev => prev.filter(c => c._id !== id));
    } catch {}
    finally { setDeletingId(null); setConfirmDeleteId(null); }
  };

  // ── Sync existing orders from the connected store (WooCommerce: its own pull; Shopify: as before)
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const handleSync = async (ch: Channel) => {
    setSyncingId(ch._id);
    setSyncMsg(null);
    try {
      if (ch.channel === 'WooCommerce') {
        const res = await apiClient.post(`/channel/syncWooCommerce/${ch._id}`, {});
        setSyncMsg({ ok: true, text: `${ch.storeName}: ${res.data?.message || 'Synced.'}` });
      } else {
        const res = await apiClient.post('/channel/fetchOrder', { channelId: ch._id });
        setSyncMsg({ ok: true, text: `${ch.storeName}: ${res.data?.message || 'orders synced.'}` });
      }
    } catch (err: any) {
      setSyncMsg({ ok: false, text: `${ch.storeName}: ${err?.response?.data?.message || 'Sync failed. Please try again.'}` });
    } finally { setSyncingId(null); }
  };

  const inputCls = (err?: string) =>
    `w-full h-11 px-4 bg-white border rounded-full text-[13px] font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 transition-all ${err ? 'border-red-400' : 'border-[#E2E8F0]'}`;
  const labelCls = 'block text-[13px] font-semibold text-[#334155] mb-1.5';
  const errCls   = 'text-[11px] text-red-500 mt-1';

  // ── Channel list view ──────────────────────────────────────────────────────
  if (view === 'list') {
    return (
      <AdminLayout>
        <div className="max-w-[1400px] mx-auto pb-10">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h1 className="text-[20px] font-bold text-[#0F172A]">Channels</h1>
              {/* Desktop-only subtitle */}
              <p className="hidden md:block text-[13px] text-[#64748B] mt-0.5">
                Connect your online stores once — orders sync into QuickPost automatically, and tracking updates flow back to your store.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={fetchChannels}
                disabled={loading}
                className="w-9 h-9 flex items-center justify-center rounded-full border border-[#E2E8F0] text-[#64748B] hover:text-[#00A86B] hover:border-[#00A86B] transition-colors"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                onClick={() => { resetForm(); goToView('add'); }}
                className="flex items-center gap-1.5 h-10 px-4 rounded-full bg-[#00A86B] text-white text-[13px] font-bold hover:bg-[#009B63] transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" /> New Channel
              </button>
            </div>
          </div>

          {listError && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
              <p className="text-[13px] text-red-600">{listError}</p>
            </div>
          )}
          {connectMsg && (
            <div role="status" className={`flex items-center gap-2 rounded-xl px-4 py-3 mb-4 border ${connectMsg.ok ? 'bg-[#F0FDF4] border-[#BBF7D0]' : 'bg-red-50 border-red-200'}`}>
              {connectMsg.ok ? <CheckCircle2 className="w-4 h-4 text-[#00A86B] shrink-0" /> : <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />}
              <p className={`text-[13px] flex-1 ${connectMsg.ok ? 'text-[#166534]' : 'text-red-600'}`}>{connectMsg.text}</p>
              <button type="button" onClick={() => setConnectMsg(null)} className="text-[12px] font-semibold text-[#64748B] hover:text-[#0F172A]">Dismiss</button>
            </div>
          )}
          {syncMsg && (
            <div role="status" className={`flex items-center gap-2 rounded-xl px-4 py-3 mb-4 border ${syncMsg.ok ? 'bg-[#F0FDF4] border-[#BBF7D0]' : 'bg-red-50 border-red-200'}`}>
              {syncMsg.ok ? <RefreshCw className="w-4 h-4 text-[#00A86B] shrink-0" /> : <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />}
              <p className={`text-[13px] flex-1 ${syncMsg.ok ? 'text-[#166534]' : 'text-red-600'}`}>{syncMsg.text}</p>
              <button type="button" onClick={() => setSyncMsg(null)} className="text-[12px] font-semibold text-[#64748B] hover:text-[#0F172A]">Dismiss</button>
            </div>
          )}

          {/* Summary — always counts the built-in Manual channel */}
          {!loading && (
            <div className="grid grid-cols-3 gap-2.5 md:gap-4 mb-4 md:mb-5">
              {[
                { label: 'Showing', value: channels.length + 1, cls: 'text-[#0F172A]', icon: Layers, tile: 'bg-[#F1F5F9] text-[#475569]' },
                { label: 'Active', value: channels.length + 1, cls: 'text-[#00A86B]', icon: CheckCircle2, tile: 'bg-[#00A86B]/10 text-[#00A86B]' },
                { label: 'Paused', value: 0, cls: 'text-amber-500', icon: PauseCircle, tile: 'bg-amber-50 text-amber-500' },
              ].map(st => (
                <div key={st.label} className="bg-white rounded-2xl shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)] px-3.5 py-3 md:px-5 md:py-4 md:flex md:items-center md:justify-between">
                  <div>
                    <div className="text-[12px] md:text-[13px] text-[#64748B] md:font-medium">{st.label}</div>
                    <div className={`text-[20px] md:text-[24px] font-bold tabular-nums leading-tight mt-1 ${st.cls}`}>{st.value}</div>
                  </div>
                  <div className={`hidden md:flex w-10 h-10 rounded-xl items-center justify-center ${st.tile}`}>
                    <st.icon className="w-5 h-5" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Desktop: content on the left, "How channel sync works" guide on the right */}
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-6 lg:items-start">
          <div className="min-w-0">
          {loading ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm py-24 flex items-center justify-center gap-2 text-[#94A3B8]">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-[14px] font-medium">Loading channels…</span>
            </div>
          ) : (
            <>
            <div className="hidden md:flex items-end justify-between mb-3">
              <div>
                <h2 className="text-[15px] font-bold text-[#0F172A]">Your channels</h2>
                <p className="text-[12.5px] text-[#64748B]">Manual orders are always on. Add a store to bring its orders in automatically.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
              {/* Built-in Manual channel — always first, always active */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-4 md:p-5">
                <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#F1F5F9]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-[#00A86B]/10 ring-2 ring-white shadow-sm flex items-center justify-center shrink-0">
                      <span className="w-9 h-9 rounded-full bg-[#00A86B] flex items-center justify-center">
                        <BookOpen className="w-[18px] h-[18px] text-white" />
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-[#0F172A]">Manual</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[12px] text-[#64748B]">manual</span>
                        <span className="text-[11px] font-semibold text-[#475569] bg-[#F1F5F9] px-2 py-0.5 rounded-full">Default</span>
                      </div>
                    </div>
                  </div>
                  {/* Default channel can't be paused — toggle is shown on and locked */}
                  <span role="switch" aria-checked="true" aria-disabled="true" aria-label="Manual channel is always active" title="Default channel — always active"
                    className="w-10 h-6 rounded-full bg-[#00A86B]/80 relative shrink-0 mt-0.5 cursor-not-allowed">
                    <span className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-white shadow-sm" />
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11.5px] font-semibold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full">Manual</span>
                    <span className="text-[11.5px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">Active</span>
                  </div>
                  {manualSince && (
                    <span className="text-[12px] text-[#64748B]">
                      {new Date(manualSince).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  )}
                </div>
                <AnimatePresence initial={false}>
                  {manualOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }} className="overflow-hidden"
                    >
                      <div className="mt-3 rounded-xl bg-[#F8FAFC] px-3.5 py-2 text-[12.5px]">
                        {[
                          ['Channel', 'Manual'],
                          ['Type', 'Default'],
                          ['Status', 'Active'],
                          ['Orders', 'Created on QuickPost'],
                        ].map(([k, v]) => (
                          <div key={k} className="flex items-center justify-between py-1.5">
                            <span className="text-[#64748B]">{k}</span>
                            <span className="font-semibold text-[#0F172A]">{v}</span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <button
                  type="button"
                  onClick={() => setManualOpen(o => !o)}
                  className="mt-3 w-full h-10 rounded-xl border border-[#E2E8F0] text-[13px] font-medium text-[#334155] active:bg-[#F8FAFC] md:hover:bg-[#F8FAFC] md:hover:border-[#CBD5E1] transition-colors"
                >
                  {manualOpen ? 'Hide details' : 'View details'}
                </button>
              </div>
              {channels.map(ch => (
                <div key={ch._id} className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-5">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 p-0.5 ${ch.channel === 'WooCommerce' ? 'bg-[#7F54B3]/10' : 'bg-[#95BF47]/10'}`}>
                        <img
                          src={ch.channel === 'WooCommerce' ? wooCommerceLogo : shopifyLogo}
                          alt={ch.channel}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-bold text-[#0F172A] truncate">{ch.storeName}</div>
                        <div className="text-[11px] font-semibold text-[#94A3B8]">{ch.channel}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {/* Sync */}
                      <button
                        onClick={() => handleSync(ch)}
                        disabled={syncingId === ch._id}
                        title="Sync orders"
                        className="w-8 h-8 flex items-center justify-center rounded-full text-[#64748B] hover:bg-[#F0FDF4] hover:text-[#00A86B] transition-colors"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${syncingId === ch._id ? 'animate-spin' : ''}`} />
                      </button>
                      {/* Edit */}
                      <button
                        onClick={() => goToView(ch.channel === 'WooCommerce' ? 'woocommerce' : 'shopify', ch._id)}
                        title="Edit channel"
                        className="w-8 h-8 flex items-center justify-center rounded-full text-[#64748B] hover:bg-[#F0FDF4] hover:text-[#00A86B] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {/* Delete */}
                      <button
                        onClick={() => setConfirmDeleteId(ch._id)}
                        title="Delete channel"
                        className="w-8 h-8 flex items-center justify-center rounded-full text-[#64748B] hover:bg-red-50 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-[12px] text-[#64748B] truncate">{ch.storeURL}</div>
                  {ch.channel === 'Shopify' && ch.connection === 'oauth' && !ch.appDisconnectedAt && (
                    <span className="inline-flex items-center gap-1 mt-2 text-[11px] font-semibold text-[#00A86B] bg-[#F0FDF4] px-2 py-0.5 rounded-full">
                      <Zap className="w-3 h-3" /> One-click connection
                    </span>
                  )}
                  {ch.channel === 'Shopify' && ch.connection === 'oauth' && ch.appDisconnectedAt && (
                    <div className="mt-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
                      <p className="text-[12px] text-amber-800 leading-snug">{ch.appDisconnectReason || 'This store is disconnected. Orders are not syncing.'}</p>
                      <button type="button" disabled={connecting === ch._id}
                        onClick={() => connectShopify(ch.myshopifyDomain || ch.storeURL, ch._id)}
                        className="mt-2 h-8 px-3 rounded-full bg-[#00A86B] text-white text-[12px] font-bold hover:bg-[#009B63] disabled:opacity-60 inline-flex items-center gap-1.5">
                        {connecting === ch._id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />} Reconnect
                      </button>
                    </div>
                  )}
                  {ch.lastSync && (
                    <div className="text-[11px] text-[#94A3B8] mt-1.5">
                      Last synced: {new Date(ch.lastSync).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <p className="hidden md:flex items-center gap-1.5 mt-5 text-[12.5px] text-[#64748B]">
              Need help connecting a store?{' '}
              <button type="button" onClick={() => { resetForm(); goToView('add'); }} className="font-semibold text-[#00A86B] hover:underline">See setup steps</button>
              <span className="text-[#CBD5E1]">·</span>
              More marketplaces are on the way.
            </p>
            </>
          )}
          </div>

          {/* How channel sync works — desktop only */}
          <aside className="hidden lg:block sticky top-6 bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F1F5F9]">
              <div className="text-[14px] font-bold text-[#0F172A]">How channel sync works</div>
              <p className="text-[12px] text-[#64748B] mt-0.5">Set up once, ship every order from QuickPost.</p>
            </div>
            <ol className="px-5 py-4">
              {[
                { title: 'Connect your store', body: 'Add your Shopify or WooCommerce store with its API credentials — about two minutes.' },
                { title: 'Orders sync automatically', body: 'New orders appear in QuickPost on your chosen schedule, ready to ship. No CSV uploads.' },
                { title: 'Customers stay updated', body: 'Shipping status and tracking links are pushed back to your store as the parcel moves.' },
              ].map((st, i, arr) => (
                <li key={st.title} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < arr.length - 1 && <span className="absolute left-[13px] top-7 bottom-1 w-px bg-[#DCFCE7]" />}
                  <span className="relative w-7 h-7 rounded-full bg-[#00A86B] text-white text-[12px] font-bold flex items-center justify-center shrink-0 ring-4 ring-[#F0FDF4]">{i + 1}</span>
                  <div className="min-w-0 pt-0.5">
                    <div className="text-[13px] font-semibold text-[#0F172A]">{st.title}</div>
                    <p className="text-[12px] text-[#64748B] leading-relaxed mt-0.5">{st.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="px-5 py-4 bg-[#F8FAFC] border-t border-[#F1F5F9]">
              <button type="button" onClick={() => { resetForm(); goToView('add'); }}
                className="w-full h-10 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors">
                <Plus className="w-4 h-4" /> Connect a store
              </button>
            </div>
          </aside>
          </div>
        </div>

        {/* Delete confirmation modal */}
        <AnimatePresence>
          {confirmDeleteId && (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-sm"
              onClick={() => setConfirmDeleteId(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
                onClick={e => e.stopPropagation()}
                className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm"
              >
                <div className="flex items-start gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </div>
                  <div>
                    <p className="text-[15px] font-bold text-[#0F172A]">Delete Channel</p>
                    <p className="text-[13px] text-[#64748B] mt-0.5">This will permanently remove the channel and disconnect your store. This action cannot be undone.</p>
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-9 px-4 rounded-full border border-[#E2E8F0] text-[13px] font-bold text-[#64748B] hover:bg-[#F8FAFC] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleDelete(confirmDeleteId)}
                    disabled={!!deletingId}
                    className="h-9 px-4 rounded-full bg-red-500 text-white text-[13px] font-bold hover:bg-red-600 disabled:opacity-60 transition-colors flex items-center gap-1.5"
                  >
                    {deletingId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    Delete
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </AdminLayout>
    );
  }

  // ─── Add Channel — platform picker ─────────────────────────────────────────
  if (view === 'add') {
    return (
      <AdminLayout>
        <div className="max-w-[1400px] mx-auto pb-10">
          <div className="flex items-center gap-3 mb-5">
            <button onClick={() => goToView('list')}
              className="w-9 h-9 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#475569] hover:bg-[#E2E8F0] transition-colors shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="text-[18px] font-bold text-[#0F172A]">Add Channel</h1>
          </div>

          {/* Mobile — compact platform list */}
          <div className="md:hidden">
            <div className="bg-white rounded-2xl shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)] divide-y divide-[#F1F5F9]">
              {[
                { name: 'WooCommerce', logo: wooCommerceLogo, tint: 'bg-[#7F54B3]/10', view: 'woocommerce' as const },
                { name: 'Shopify', logo: shopifyLogo, tint: 'bg-[#95BF47]/10', view: 'shopify' as const },
              ].map(pl => (
                <button
                  key={pl.name}
                  type="button"
                  onClick={() => { resetForm(); goToView(pl.view); }}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-[#F8FAFC] first:rounded-t-2xl last:rounded-b-2xl"
                >
                  <div className={`w-10 h-10 rounded-xl ${pl.tint} flex items-center justify-center shrink-0 p-1`}>
                    <img src={pl.logo} alt={pl.name} className="w-full h-full object-contain" />
                  </div>
                  <div className="min-w-0 flex-1 text-[14px] font-semibold text-[#0F172A]">{pl.name}</div>
                  <span className="h-8 px-3.5 rounded-full border border-[#00A86B] text-[#00A86B] text-[12px] font-semibold inline-flex items-center gap-1 shrink-0">
                    <Plus className="w-3.5 h-3.5" /> Add
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Desktop — unchanged */}
          <div className="hidden md:flex flex-wrap gap-4">
            <div className="w-[280px] bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 flex flex-col items-center text-center">
              <div className="w-20 h-20 rounded-xl bg-[#7F54B3]/10 flex items-center justify-center mb-4 p-1">
                <img src={wooCommerceLogo} alt="WooCommerce" className="w-full h-full object-contain" />
              </div>
              <div className="text-[14px] font-bold text-[#0F172A] mb-4">Woocommerce</div>
              <button
                onClick={() => { resetForm(); goToView('woocommerce'); }}
                className="w-20 h-9 rounded-lg bg-[#00A86B] text-white text-[13px] font-bold hover:bg-[#009B63] transition-colors"
              >
                Add
              </button>
            </div>

            <div className="w-[280px] bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 flex flex-col items-center text-center">
              <div className="w-20 h-20 rounded-xl bg-[#95BF47]/10 flex items-center justify-center mb-4 p-1">
                <img src={shopifyLogo} alt="Shopify" className="w-full h-full object-contain" />
              </div>
              <div className="text-[14px] font-bold text-[#0F172A] mb-4">Shopify</div>
              <button
                onClick={() => { resetForm(); goToView('shopify'); }}
                className="w-20 h-9 rounded-lg bg-[#00A86B] text-white text-[13px] font-bold hover:bg-[#009B63] transition-colors"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </AdminLayout>
    );
  }

  // ─── WooCommerce / Shopify integration form ────────────────────────────────
  const wooSteps = [
    'Fill in your WooCommerce credentials and API details.',
    "If you don't have API details, go to WooCommerce settings and generate a key.",
    'Enable REST API access and set permissions to "read/write".',
    'Copy and paste the generated API key and secret into the form above.',
    'Click "Add Channel" to complete the integration.',
  ];
  const shopifySteps: { title: string; detail: ReactNode }[] = [
    { title: 'Create the Shopify App', detail: 'Go to dev.shopify.com/dashboard → Apps → Create app → Start from Dev Dashboard. Enter an app name and click Create.' },
    { title: 'Enable the required API scopes', detail: <ShopifyScopesDetail /> },
    { title: 'Allow customer details on orders (required)', detail: 'Shopify only sends us orders when the app may see the buyer\'s details, which we need for the label. Open the app → API access requests → Protected customer data access → Request access. Select Protected customer data (reason: order fulfilment / shipping), then under Protected customer fields tick Name, Email, Phone and Address, and save. Without this, connecting fails with "protected customer data".' },
    { title: 'Install the app on your store', detail: 'Open the app\'s Home page → Install app → select the correct Shopify store → review permissions → click Install. Wait for Shopify to confirm installation.' },
    { title: 'Copy Client ID and Client Secret', detail: 'Open the app → Settings → Credentials. Copy the Client ID and the Client Secret. Keep both values safe — never share the Client Secret publicly.' },
    { title: 'Enter credentials here', detail: 'Paste your Store URL (abc-store.myshopify.com), Client ID and Client Secret into the form fields on the left and click Add Channel. The access token is generated and kept fresh automatically — you never need to create or paste one.' },
    { title: 'Orders older than 60 days', detail: 'Shopify limits orders to the last 60 days unless the read_all_orders scope is approved for your app. If Shopify refuses to release the version because of read_all_orders, remove just that scope and release again — orders from the last 60 days will still sync. Contact us if you need older orders.' },
  ];

  return (
    <AdminLayout>
      <div className="max-w-[1400px] mx-auto pb-10">
        <div className="flex items-center gap-3 mb-5">
          <button onClick={() => goToView('add')}
            className="w-9 h-9 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#475569] hover:bg-[#E2E8F0] transition-colors shrink-0">
            <ArrowLeft className="w-4 h-4" />
          </button>
          {isWoo ? (
            <span className="w-6 h-6 rounded-md bg-[#7F54B3]/10 flex items-center justify-center text-[#7F54B3] font-black text-[9px]">Woo</span>
          ) : (
            <ShoppingBag className="w-6 h-6 text-[#95BF47]" />
          )}
          <h1 className="text-[18px] font-bold text-[#0F172A]">
            {isEditing ? 'Edit' : (isWoo ? 'WooCommerce' : 'Shopify')} {isEditing ? (isWoo ? 'WooCommerce' : 'Shopify') + ' Integration' : 'Integration'}
          </h1>
        </div>

        {!isWoo && !isEditing && oneClick && (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 mb-5 max-w-[760px]">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#95BF47]/10 flex items-center justify-center shrink-0 p-1">
                <img src={shopifyLogo} alt="Shopify" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[16px] font-bold text-[#0F172A] flex items-center gap-2">
                  Connect Shopify in one click
                  <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#00A86B] bg-[#F0FDF4] px-2 py-0.5 rounded-full">Recommended</span>
                </h2>
                <p className="text-[13px] text-[#64748B] mt-0.5">
                  No app to create, no keys to copy. Enter your store address, click Install on Shopify, and you're done.
                </p>
              </div>
            </div>
            <div className="mt-4">
              <label className={labelCls}>Your Shopify store address</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input type="text" value={shopInput} autoFocus
                  onChange={e => { setShopInput(e.target.value); setConnectErr(''); }}
                  onKeyDown={e => { if (e.key === 'Enter' && shopInput.trim() && !connecting) connectShopify(shopInput.trim(), 'new'); }}
                  placeholder="yourstore.myshopify.com" className={`${inputCls(connectErr)} sm:flex-1`} />
                <ShineButton
                  onClick={() => shopInput.trim() && connectShopify(shopInput.trim(), 'new')}
                  disabled={!shopInput.trim() || connecting === 'new'}
                  className="h-11 px-6 rounded-full bg-[#00A86B] text-white text-[13px] font-bold hover:bg-[#009B63] disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1.5 shrink-0"
                >
                  {connecting === 'new' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                  Connect Shopify
                </ShineButton>
              </div>
              {connectErr
                ? <p className={errCls}>{connectErr}</p>
                : <p className="text-[11.5px] text-[#94A3B8] mt-1.5">Find it in Shopify admin → Settings → Domains (it ends with .myshopify.com). Just the name, e.g. <b>yourstore</b>, also works.</p>}
            </div>
            <ol className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                'Shopify opens and asks you to install the QuickPost app',
                'Click Install — you come straight back here',
                'Recent unfulfilled orders come in; new ones sync instantly',
              ].map((t, i) => (
                <li key={i} className="flex gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2.5 text-[12px] text-[#475569] leading-snug">
                  <span className="w-5 h-5 rounded-full bg-[#00A86B] text-white text-[10px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
            <p className="flex items-center gap-1.5 mt-3 text-[11.5px] text-[#64748B]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00A86B] shrink-0" />
              QuickPost only gets access to read orders and mark them shipped with tracking. You can remove it any time from Shopify → Settings → Apps.
            </p>
            <button type="button" onClick={() => setShowManual(v => !v)}
              className="mt-4 text-[12.5px] font-semibold text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-1">
              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showManual ? 'rotate-90' : ''}`} />
              {showManual ? 'Hide manual connection' : 'Connect manually with your own app (advanced)'}
            </button>
          </div>
        )}

        {!isWoo && isEditing && editConnection === 'oauth' && !editLoading ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 max-w-[640px]">
            {formErrors.submit && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
                <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                <p className="text-[13px] text-red-600">{formErrors.submit}</p>
              </div>
            )}
            <div className="flex items-center gap-2 mb-4 text-[12.5px] text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl px-3.5 py-2.5">
              <Zap className="w-4 h-4 text-[#00A86B] shrink-0" />
              Connected with one click — there are no keys to manage. Only the display name can be changed here.
            </div>
            <label className={labelCls}>Store Name <span className="text-red-500">*</span></label>
            <input type="text" value={form.storeName} onChange={e => setForm(f => ({ ...f, storeName: e.target.value }))} className={inputCls(formErrors.storeName)} />
            {formErrors.storeName && <p className={errCls}>{formErrors.storeName}</p>}
            <div className="text-[12px] text-[#64748B] mt-3">Store: <b className="text-[#0F172A]">{form.storeURL}</b></div>
            <div className="flex items-center gap-3 mt-6">
              <ShineButton onClick={handleSubmit} disabled={submitting}
                className="h-10 px-6 rounded-full bg-[#00A86B] text-white text-[13px] font-bold hover:bg-[#009B63] disabled:opacity-60 flex items-center gap-1.5">
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save
              </ShineButton>
              <button onClick={() => { resetForm(); goToView('list'); }}
                className="h-10 px-5 rounded-full border border-[#E2E8F0] text-[#64748B] text-[13px] font-bold hover:bg-[#F8FAFC] transition-colors">Cancel</button>
            </div>
          </div>
        ) : !isWoo && !isEditing && oneClick && !showManual ? null : editLoading ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm py-24 flex items-center justify-center gap-2 text-[#94A3B8]">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-[14px] font-medium">Loading channel details…</span>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-5 items-start">
            <div className="flex-1 w-full bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6">
              {formErrors.submit && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
                  <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                  <p className="text-[13px] text-red-600">{formErrors.submit}</p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                <div>
                  <label className={labelCls}>Store Name <span className="text-red-500">*</span></label>
                  <input type="text" placeholder="Provide your store name" value={form.storeName}
                    onChange={e => setForm(f => ({ ...f, storeName: e.target.value }))}
                    className={inputCls(formErrors.storeName)} />
                  {formErrors.storeName && <p className={errCls}>{formErrors.storeName}</p>}
                </div>

                <div>
                  <label className={labelCls}>Store URL <span className="text-red-500">*</span></label>
                  <input type="text" placeholder="https://yourstore.com" value={form.storeURL}
                    onChange={e => setForm(f => ({ ...f, storeURL: e.target.value }))}
                    className={inputCls(formErrors.storeURL)} />
                  {formErrors.storeURL && <p className={errCls}>{formErrors.storeURL}</p>}
                </div>

                <div>
                  <label className={labelCls}>Store Client ID <span className="text-red-500">*</span></label>
                  <input type="text" placeholder="Provide your consumer key" value={form.storeClientId}
                    onChange={e => setForm(f => ({ ...f, storeClientId: e.target.value }))}
                    className={inputCls(formErrors.storeClientId)} />
                  {formErrors.storeClientId && <p className={errCls}>{formErrors.storeClientId}</p>}
                </div>

                <div>
                  <label className={labelCls}>Store Client Secret <span className="text-red-500">*</span></label>
                  <input type="text" placeholder="Provide your consumer secret" value={form.storeClientSecret}
                    onChange={e => setForm(f => ({ ...f, storeClientSecret: e.target.value }))}
                    className={inputCls(formErrors.storeClientSecret)} />
                  {formErrors.storeClientSecret && <p className={errCls}>{formErrors.storeClientSecret}</p>}
                </div>

                {isWoo && (
                  <div className="md:col-span-2">
                    <div className="text-[13px] font-bold text-[#0F172A]">Import orders with status</div>
                    <p className="text-[12px] text-[#64748B] mt-0.5 mb-2.5">
                      Orders come in when they reach one of these WooCommerce statuses. <b>Pending payment</b> orders (not paid yet) are never imported.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {WOO_IMPORT_STATUSES.map(s => {
                        const on = form.importStatuses.includes(s.value);
                        const onlyOne = on && form.importStatuses.length === 1;
                        return (
                          <label key={s.value} className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${on ? 'border-[#00A86B]/40 bg-[#F0FDF4]' : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'}`}>
                            <input type="checkbox" checked={on} disabled={onlyOne}
                              onChange={e => setForm(f => ({ ...f, importStatuses: e.target.checked ? [...f.importStatuses, s.value] : f.importStatuses.filter(x => x !== s.value) }))}
                              className="mt-0.5 w-4 h-4 rounded border-[#CBD5E1] text-[#00A86B] focus:ring-[#00A86B]/30" />
                            <span className="min-w-0">
                              <span className="block text-[13px] font-semibold text-[#0F172A]">{s.label}</span>
                              <span className="block text-[11px] text-[#64748B] leading-snug">{s.hint}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    <p className="text-[11.5px] text-[#94A3B8] mt-2">
                      COD or prepaid is taken from the order's payment method. An order cancelled in WooCommerce before you ship it is removed here automatically.
                    </p>
                  </div>
                )}

                {isWoo && !isEditing && (
                  <div className="md:col-span-2">
                    <label className={labelCls}>Import past orders from <span className="font-normal text-[#94A3B8]">(optional)</span></label>
                    <input type="date" value={form.syncDate} max={new Date().toISOString().slice(0, 10)}
                      onChange={e => setForm(f => ({ ...f, syncDate: e.target.value }))}
                      className={`${inputCls()} md:w-[280px]`} />
                    <p className="text-[11.5px] text-[#94A3B8] mt-1.5">Leave empty to bring in only new orders from now on.</p>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 mt-6">
                <ShineButton
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="h-10 px-6 rounded-full bg-[#00A86B] text-white text-[13px] font-bold hover:bg-[#009B63] disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {isEditing ? 'Update Channel' : 'Add Channel'}
                </ShineButton>
                <button
                  onClick={() => { resetForm(); goToView('list'); }}
                  className="h-10 px-5 rounded-full border border-[#E2E8F0] text-[#64748B] text-[13px] font-bold hover:bg-[#F8FAFC] transition-colors"
                >
                  Cancel
                </button>
              </div>
              <p className="text-[12px] text-[#94A3B8] mt-2">
                Please click on the "{isEditing ? 'Update Channel' : 'Add Channel'}" button to {isEditing ? 'save your changes to' : 'integrate with'} your {isWoo ? 'WooCommerce' : 'Shopify'} account.
              </p>
            </div>

            <div className="w-full lg:w-[400px] shrink-0 bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[14px] font-bold text-[#0F172A]">
                  Steps to Integrate {isWoo ? 'WooCommerce' : 'Shopify'}
                </h3>
                {!isWoo && (
                  <a
                    href="/guides/shopify-order-sync-guide.pdf"
                    download="Shopify_Order_Sync_Setup_Guide.pdf"
                    className="flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#00A86B] text-[#00A86B] text-[12px] font-bold hover:bg-[#F0FDF4] transition-colors shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF Guide
                  </a>
                )}
              </div>

              {isWoo ? (
                <ol className="space-y-2.5 list-decimal list-inside">
                  {wooSteps.map((step, i) => (
                    <li key={i} className="text-[13px] text-[#475569] leading-relaxed">{step}</li>
                  ))}
                </ol>
              ) : (
                <ShopifyGuideSteps steps={shopifySteps} />
              )}
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

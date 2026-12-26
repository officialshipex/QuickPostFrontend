import { OrderRefId } from '../../components/ui/OrderRefId';
import { customerOrderIdOf, orderReferenceOf } from '../../utils/customerOrderId';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { apiClient } from '../../services/apiClient';
import { TabCountPill } from '../../components/ui/TabCountPill';
import { Toast } from '../../components/ui/Toast';
import { useToast } from '../../hooks/useToast';
import { getToken } from '../../utils/session';
import { PDFDocument } from 'pdf-lib';
import { buildBulkLabelPdf, buildBulkInvoicePdf, downloadBulkPdfWithProgress } from '../../utils/bulkLabelPdf';
import { startDownloadProgress } from '../../utils/downloadProgress';
import * as XLSX from 'xlsx';
import { useAdminTab } from '../../context/AdminUserContext';
import { useUserSearchFilter } from '../../hooks/filters/useUserSearchFilter';
import {
  Search, ChevronDown, ChevronRight, RefreshCcw, Check, IndianRupee, Package,
  User, Settings, MapPin, X, Truck,
  AlertTriangle, Mail, FileText, Download, Copy, Filter, MoreVertical,
} from 'lucide-react';
import { GlassDropdown } from '../../components/ui/GlassDropdown';
import { GlassDateFilter } from '../../components/ui/GlassDateFilter';
import { StatusRibbon } from '../../components/ui/StatusRibbon';
import { getSharedOrDefaultRange, useDateRangeFilter } from '../../hooks/filters/useDateRangeFilter';
import { useFilterApplyState } from '../../hooks/filters/useFilterApplyState';
import { TableLoader } from '../../components/ui/TableLoader';
import { ExcitingLottie } from '../../hooks/exciting';
import { TruncatedText } from '../../components/ui/TruncatedText';
import { NdrActionModal } from './NdrActionModal';
import { NdrStatusModal } from './NdrStatusModal';
import { BulkNdrActionModal } from './BulkNdrActionModal';
import { DesktopPagination } from '../../hooks/usePagination';
import { MobilePaginationBar } from '../../hooks/useMobilePaginationBar';
import { CourierLogo } from '../../components/ui/CourierLogo';
import { useProductTooltip, ProductTooltipCard } from '../../hooks/useProductTooltip';

const BACKEND_BASE = (import.meta.env.VITE_API_URL as string) || 'http://localhost:5000/v1';

// ─── Tabs ──────────────────────────────────────────────────────────────────────
const TABS = ['Undelivered', 'Action Required', 'Action Requested', 'Delivered', 'RTO Initiated'];

// Staff only: returns asked for on couriers that take no RTO request from us (Delhivery), to be requested in the
// courier's own panel. An order leaves the list by itself once tracking shows the return.
const MANUAL_RTO_TAB = 'Manual RTO';
const STAFF_TABS = [...TABS, MANUAL_RTO_TAB];

const TAB_SLUG_MAP: Record<string, string> = {
  'Undelivered':      'undelivered',
  'Action Required':  'action-required',
  'Action Requested': 'action-requested',
  'Delivered':        'delivered',
  'RTO Initiated':    'rto-initiated',
  [MANUAL_RTO_TAB]:   'manual-rto',
};
const SLUG_TO_TAB: Record<string, string> = Object.fromEntries(
  Object.entries(TAB_SLUG_MAP).map(([tab, slug]) => [slug, tab])
);

const TAB_PARAMS: Record<string, Record<string, string>> = {
  'Undelivered':      { status: 'Undelivered', ndrStatus: 'Undelivered' },
  'Action Required':  { tab: 'Action_Required', status: 'Undelivered', ndrStatus: 'Undelivered' },
  'Action Requested': { tab: 'Action_Requested' },
  'Delivered':        { status: 'Delivered', ndrStatus: 'Delivered' },
  'RTO Initiated':    { ndrStatus: 'RTO', status: 'RTO' },
  [MANUAL_RTO_TAB]:   { tab: 'Manual_RTO' },
};

// ─── Badge styles ───────────────────────────────────────────────────────────────
const STATUS_BADGE_STYLES: Record<string, string> = {
  'Undelivered':      'bg-amber-50 text-amber-700 border-amber-200',
  'Action Required':  'bg-rose-50 text-rose-700 border-rose-200',
  'Action Requested': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Delivered':        'bg-emerald-50 text-emerald-700 border-emerald-200',
  'RTO Initiated':    'bg-orange-50 text-orange-700 border-orange-200',
  [MANUAL_RTO_TAB]:   'bg-red-50 text-red-700 border-red-200',
};
const getStatusBadgeClass = (s: string) =>
  `${STATUS_BADGE_STYLES[s] || 'bg-blue-50 text-blue-700 border-blue-200'} px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap shadow-sm`;

const STATUS_RIBBON_COLOR: Record<string, string> = {
  'Undelivered':      '#7C3AED',
  'Action Required':  '#E11D48',
  'Action Requested': '#6366F1',
  'Delivered':        '#00A86B',
  'RTO Initiated':    '#F97316',
  [MANUAL_RTO_TAB]:   '#DC2626',
};
const getRibbonColor = (s: string) => STATUS_RIBBON_COLOR[s] || '#00A86B';



// ─── Payment options ───────────────────────────────────────────────────────────
const PAYMENT_TYPE_OPTIONS = [
  { label: 'Prepaid', value: 'Prepaid' },
  { label: 'COD',     value: 'COD' },
];

// Guards against non-email placeholder values (e.g. a stray phone/id like "123") leaking through the fallback chain.
const asEmail = (v: any): string => (typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) ? v.trim() : '';

// ─── Map raw order from API ─────────────────────────────────────────────────────
const mapOrder = (o: any) => {
  const products = Array.isArray(o.productDetails) ? o.productDetails : [];
  const ndrAttempts = Array.isArray(o.ndrHistory) ? o.ndrHistory.length : 0;
  const lastTracking = Array.isArray(o.tracking) && o.tracking.length > 0
    ? o.tracking[o.tracking.length - 1] : null;

  return {
    _id:           o._id,
    orderId:       o.orderId || '',
    orderRef: orderReferenceOf(o),
    customerOrderId: customerOrderIdOf(o),
    awb:           o.awb_number || o.awbNumber || '',
    channel:       o.channel === 'WooCommerce' ? 'Woo' : (o.channel || 'CUSTOM'),
    productName:   products.map((p: any) => p.name).filter(Boolean).join(', ') || '—',
    sku:           products.map((p: any) => p.sku).filter(Boolean).join(', ') || '—',
    qty:           products.reduce((s: number, p: any) => s + (p.quantity || 0), 0) || 1,
    products:      products.map((p: any) => {
      const qty = p.quantity || 1;
      const price = Number(p.price ?? p.unitPrice ?? p.sellingPrice ?? p.amount ?? p.rate ?? 0);
      return {
        name: p.name || '—',
        sku: p.sku || '—',
        qty,
        price,
        total: Number(p.total ?? p.lineTotal ?? (price * qty)),
      };
    }),
    payment:       o.paymentDetails?.amount ?? 0,
    paymentType:   o.paymentDetails?.method || 'Prepaid',
    customerName:  o.receiverAddress?.contactName || '—',
    customerPhone: o.receiverAddress?.phoneNumber || '—',
    customerAddress: o.receiverAddress?.address || '',
    customerCity:  o.receiverAddress?.city || '',
    customerState: o.receiverAddress?.state || '',
    customerPinCode: o.receiverAddress?.pinCode || o.receiverAddress?.pincode || '',
    customerEmail: asEmail(o.receiverAddress?.email) || asEmail(o.customerEmail) || asEmail(o.email) || '',
    pickupName:    o.pickupAddress?.contactName || '—',
    pickupAddress: o.pickupAddress?.address || '',
    courier:       o.courierServiceName || '—',
    bookedDate:    o.shipmentCreatedAt
      ? new Date(o.shipmentCreatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '',
    date:          o.createdAt
      ? new Date(o.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '',
    status:        o.status || '',
    ndrStatus:     o.ndrStatus || '',
    ndrHistory:    o.ndrHistory || [],
    ndrAttempts,
    lastNdrReason: o.ndrReason?.reason || '',
    lastNdrDate:   o.ndrReason?.date   || null,
    lastUpdateEvent: lastTracking?.status || '',
    lastUpdateDate:  lastTracking?.StatusDateTime || null,
    userName:      o.userId?.fullname || o.userId?.name || '',
    userEmail:     o.userId?.email || '',
    userUserId:    o.userId?.userId || '',
    // kept as-is so NdrActionModal can build courier-specific payloads
    awb_number:    o.awb_number || o.awbNumber || '',
    provider:      o.provider || '',
    partner:       o.partner  || '',
  };
};

// ─── Excel export helpers ──────────────────────────────────────────────────────
const ordersToSheetRows = (rows: any[]) => rows.map((o) => ({
  'Order ID':        o.orderId,
  'Customer Order ID': customerOrderIdOf(o),
  'AWB':             o.awb,
  'Date':            o.date,
  'Customer Name':   o.customerName,
  'Customer Phone':  o.customerPhone,
  'Customer City':   o.customerCity,
  'Customer State':  o.customerState,
  'Pincode':         o.customerPinCode,
  'Product':         o.productName,
  'SKU':             o.sku,
  'Qty':             o.qty,
  'Payment Type':    o.paymentType,
  'Amount':          o.payment,
  'Courier':         o.courier,
  'Status':          o.status,
  'NDR Status':      o.ndrStatus,
  'NDR Attempts':    o.ndrAttempts,
  'Last NDR Reason': o.lastNdrReason,
  'Pickup Name':     o.pickupName,
}));

const exportOrdersToExcel = (rows: any[], filename: string) => {
  const sheet = XLSX.utils.json_to_sheet(ordersToSheetRows(rows));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'NDR');
  XLSX.writeFile(workbook, filename);
};

// ─── Download helpers ──────────────────────────────────────────────────────────
const downloadBlob = async (path: string, filename: string, body?: unknown) => {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  // a JSON body makes it a POST (used for long ID lists that do not fit in a URL)
  const res = await fetch(`${BACKEND_BASE}${path}`, body === undefined
    ? { headers }
    : { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  window.URL.revokeObjectURL(url);
};

// ─── Component ──────────────────────────────────────────────────────────────────
export function AdminNDR() {
  const { isAdmin, adminTab, currentUserId, loadingAdminTab } = useAdminTab();
  const isAdminView = isAdmin && adminTab;
  // AdminLayout adds a 32px impersonation banner (pt-8) above the page when an
  // admin is impersonating a user — the page height calc must account for it too,
  // otherwise the extra 32px overflows the viewport and the whole page scrolls.
  const isImpersonating = !!localStorage.getItem('admin_token_backup');

  // ── Tabs — URL-based routing ──
  const navigate = useNavigate();
  const location = useLocation();
  const ndrBase = location.pathname.startsWith('/user/') ? '/user/ndr' : '/admin/ndr';
  const { tabSlug } = useParams<{ tabSlug?: string }>();
  const [activeTab, setActiveTab] = useState(() => (tabSlug && SLUG_TO_TAB[tabSlug]) || 'Undelivered');

  // Sync activeTab when URL changes (back/forward, direct link)
  useEffect(() => {
    const tabFromUrl = (tabSlug && SLUG_TO_TAB[tabSlug]) || 'Undelivered';
    setActiveTab(prev => (prev === tabFromUrl ? prev : tabFromUrl));
  }, [tabSlug]);

  // The Manual RTO tab is for staff: a seller opening its link goes to the first tab
  const visibleTabs = isAdminView ? STAFF_TABS : TABS;
  useEffect(() => {
    if (!loadingAdminTab && !isAdminView && activeTab === MANUAL_RTO_TAB) navigate(`${ndrBase}/undelivered`, { replace: true });
  }, [loadingAdminTab, isAdminView, activeTab, navigate, ndrBase]);

  // ── Data ──
  const [orders, setOrders]         = useState<any[]>([]);
  const [loading, setLoading]       = useState(false);
  const [page, setPage]             = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(100);

  // ── Filter state ──
  const [orderId,              setOrderId]              = useState('');
  const [awbNumber,            setAwbNumber]            = useState('');
  // ?payment=cod|prepaid (from the dashboard's NDR charts) pre-selects the Payment Type filter
  const [selectedPaymentTypes, setSelectedPaymentTypes] = useState<string[]>(() => {
    const p = (new URLSearchParams(window.location.search).get('payment') || '').toLowerCase();
    return p === 'cod' ? ['COD'] : p === 'prepaid' ? ['Prepaid'] : [];
  });
  const [selectedPickups,      setSelectedPickups]      = useState<string[]>([]);
  const [selectedCouriers,     setSelectedCouriers]     = useState<string[]>([]);
  const { dateStart, dateEnd, setDateStart, setDateEnd, onDateChange, defStart, defEnd } = useDateRangeFilter(new URLSearchParams(window.location.search).get('startDate') || undefined, new URLSearchParams(window.location.search).get('endDate') || undefined);
  const [refreshTrigger,       setRefreshTrigger]       = useState(0);

  // ── Dynamic options ──
  const [courierOptions, setCourierOptions] = useState<{ label: string; value: string }[]>([]);
  const [pickupOptions,  setPickupOptions]  = useState<{ label: string; value: string }[]>([]);

  // ── User search (admin-only) ──
  const {
    userQuery, userSuggestions, userMongoId,
    setUserQuery, setUserMongoId, setUserSuggestions,
    onQueryChange: onUserQueryChange,
    selectUser: selectUserSuggestion,
    clearUser: clearUserFilter,
  } = useUserSearchFilter(isAdminView);

  // ── UI state ──
  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);
  const [hoveredPickup,  setHoveredPickup]  = useState<{ id?: string; rect: DOMRect; name: string; address: string } | null>(null);
  const [hoveredCustomer, setHoveredCustomer] = useState<{ id?: string; rect: DOMRect; name: string; address: string; city: string; state: string; pinCode: string; email: string } | null>(null);
  const { productHoverPos, openProductTooltip, hoverOpenProductTooltip, closeProductTooltip } = useProductTooltip();
  const [hoveredNdrReason, setHoveredNdrReason] = useState<{ rect: DOMRect; reason: string } | null>(null);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [mobileActionOpen, setMobileActionOpen] = useState(false);

  // ── Modals ──
  const [actionModalOrder,   setActionModalOrder]   = useState<any>(null);
  const [historyModalOrder,  setHistoryModalOrder]  = useState<any>(null);
  const [showBulkNdrModal,   setShowBulkNdrModal]   = useState(false);

  // ── Toast ──
  const { toast, showToast, closeToast } = useToast();

  const copyText = async (text: string, label: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      showToast('success', `${label} copied!`);
    } catch {
      showToast('error', `Failed to copy ${label}.`);
    }
  };

  const actionMenuRef = useRef<HTMLDivElement>(null);
  const mobileActionMenuRef = useRef<HTMLDivElement>(null);

  // ── Global search ──
  const [globalSearchQuery, setGlobalSearchQuery] = useState((window as any).__adminSearchQuery?.toLowerCase() || '');
  useEffect(() => {
    const fn = (e: Event) => {
      setGlobalSearchQuery(((e as CustomEvent).detail || '').toLowerCase());
      setPage(1);
      setRefreshTrigger(t => t + 1);
    };
    window.addEventListener('admin-search', fn);
    return () => window.removeEventListener('admin-search', fn);
  }, []);

  // ── Close dropdowns on outside click ──
  useEffect(() => {
    const fn = (e: MouseEvent) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(e.target as Node)) setShowActionMenu(false);
      if (mobileActionMenuRef.current && !mobileActionMenuRef.current.contains(e.target as Node)) setMobileActionOpen(false);
    };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  // ── Fetch orders ──
  // ── Shared params builder for NDR fetches/exports ──
  const buildOrderParams = useCallback((pg: number, limit: number) => {
    const tabParams = TAB_PARAMS[activeTab] || { status: 'Undelivered' };
    const params: Record<string, any> = { page: pg, limit, ...tabParams };
    if (orderId)                       params.orderId             = orderId;
    if (awbNumber)                     params.awbNumber           = awbNumber;
    if (selectedCouriers.length)       params.courierServiceName  = selectedCouriers.join(',');
    if (selectedPaymentTypes.length)   params.paymentType         = selectedPaymentTypes.join(',');
    if (selectedPickups.length)        params.pickupContactName   = selectedPickups.join(',');
    if (dateStart)                     params.startDate           = dateStart;
    if (dateEnd)                       params.endDate             = dateEnd;
    if (isAdminView && userMongoId)     params.userId = userMongoId;
    else if (!isAdminView && currentUserId) params.userId = currentUserId;
    if (globalSearchQuery)             params.searchQuery         = globalSearchQuery;
    return params;
  }, [activeTab, orderId, awbNumber, selectedCouriers, selectedPaymentTypes, selectedPickups, dateStart, dateEnd, userMongoId, globalSearchQuery, isAdminView, currentUserId]);

  // ── Tab counts (seller, desktop only): NDR totals per tab under the current filters, from the same endpoint
  // with limit 1 so each number agrees with its tab. Refreshed after every list load (actions move them right away).
  const [tabCounts, setTabCounts] = useState<Partial<Record<string, number>>>({});
  const countSeqRef = useRef(0);
  const loadTabCounts = useCallback(() => {
    if (isAdminView || !currentUserId) return;
    if (typeof window !== 'undefined' && !window.matchMedia('(min-width: 768px)').matches) return;
    const seq = ++countSeqRef.current;
    const base = buildOrderParams(1, 1);
    delete base.status; delete base.ndrStatus; delete base.tab;
    Promise.all(TABS.map(tab =>
      apiClient.get('/admin/filterNdrOrdersForEmployee', { params: { ...base, ...(TAB_PARAMS[tab] || {}) } })
        // the endpoint sends `totalCount` (totalOrders / totalRecords never existed, so every count read 0)
        .then(r => [tab, Number(r.data?.totalCount ?? r.data?.totalOrders ?? r.data?.totalRecords ?? 0)] as const)
        .catch(() => [tab, undefined] as const),
    )).then(rows => {
      if (seq !== countSeqRef.current) return;
      setTabCounts(prev => {
        const next = { ...prev };
        rows.forEach(([tab, n]) => { if (n !== undefined && Number.isFinite(n)) next[tab] = n; });
        return next;
      });
    });
  }, [buildOrderParams, isAdminView, currentUserId]);

  const fetchOrders = useCallback(async (pg = page) => {
    setLoading(true);
    try {
      const params = buildOrderParams(pg, rowsPerPage);
      const res = await apiClient.get('/admin/filterNdrOrdersForEmployee', { params });
      const raw: any[] = res.data?.orders || [];
      setOrders(raw.map(mapOrder));
      setTotalPages(res.data?.totalPages || 1);
      setTotalRecords(res.data?.totalCount ?? res.data?.totalOrders ?? raw.length);
      if (res.data?.courierServices?.length) setCourierOptions(res.data.courierServices.map((c: any) => {
        const v = typeof c === 'string' ? c : String(c?.name || c?.courierServiceName || '');
        return { label: v, value: v };
      }));
      if (res.data?.pickupLocations?.length)  setPickupOptions(res.data.pickupLocations.map((p: any) => {
        const v = typeof p === 'string' ? p : String(p?.name || p?.contactName || '');
        return { label: v, value: v };
      }));
    } catch (err) {
      console.error('NDR fetch error:', err);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [buildOrderParams, page, rowsPerPage]);

  useEffect(() => {
    if (!loading) loadTabCounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, loading, isAdminView, currentUserId]);

  // ── Excel export handlers ──
  const [exportingExcel, setExportingExcel] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportScope, setExportScope] = useState<'page' | 'all'>('page');

  const handleConfirmExport = async () => {
    setExportingExcel(true);
    try {
      if (exportScope === 'page') {
        exportOrdersToExcel(orders, `NDR-${activeTab}-Page${page}.xlsx`);
      } else {
        const PAGE_SIZE = 500;
        const first = await apiClient.get('/admin/filterNdrOrdersForEmployee', { params: buildOrderParams(1, PAGE_SIZE) });
        let allRaw: any[] = first.data?.orders || [];
        // (reading a field that does not exist made "Export all" stop after the first 500 orders)
        const total = first.data?.totalCount ?? first.data?.totalOrders ?? first.data?.totalRecords ?? allRaw.length;
        const pagesNeeded = Math.max(1, Math.ceil(total / PAGE_SIZE));
        for (let p = 2; p <= pagesNeeded; p++) {
          const res = await apiClient.get('/admin/filterNdrOrdersForEmployee', { params: buildOrderParams(p, PAGE_SIZE) });
          allRaw = allRaw.concat(res.data?.orders || []);
        }
        exportOrdersToExcel(allRaw.map(mapOrder), `NDR-${activeTab}-All.xlsx`);
      }
    } catch (err) {
      console.error('Failed to export NDR orders:', err);
    } finally {
      setExportingExcel(false);
      setShowExportModal(false);
    }
  };

  useEffect(() => {
    if (loadingAdminTab) return;
    setSelectedOrders([]);
    fetchOrders(page);
    // not on date changes: a picked date range waits for Apply Filters like every other filter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, page, refreshTrigger, loadingAdminTab]);

  useEffect(() => {
    if (loadingAdminTab) return;
    setPage(1);
    setRefreshTrigger(t => t + 1);
  }, [rowsPerPage]);

  // Reset page, selection and filters whenever the active tab changes
  useEffect(() => {
    setPage(1);
    setSelectedOrders([]);
    setOrderId(''); setAwbNumber(''); setSelectedPaymentTypes([]); setSelectedPickups([]);
    setSelectedCouriers([]); { const [s, e] = getSharedOrDefaultRange(); setDateStart(s); setDateEnd(e); if (s !== dateStart || e !== dateEnd) setRefreshTrigger(t => t + 1); }
    if (isAdminView) { clearUserFilter(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleTabChange = (tab: string) => {
    navigate(`${ndrBase}/${TAB_SLUG_MAP[tab] || 'undelivered'}`);
  };
  const handleApplyFilters = () => { setPage(1); setRefreshTrigger(t => t + 1); };
  const hasActiveFilters = !!(orderId || awbNumber || selectedPaymentTypes.length || selectedPickups.length || selectedCouriers.length || (dateStart && dateEnd && !(dateStart === defStart && dateEnd === defEnd)) || (isAdminView && userMongoId));
  const hasActiveFiltersUi = useFilterApplyState(JSON.stringify([orderId, awbNumber, selectedPaymentTypes, selectedPickups, selectedCouriers, dateStart, dateEnd, userMongoId]), !!hasActiveFilters);
  const handleClearAllFilters = () => {
    setOrderId(''); setAwbNumber(''); setSelectedPaymentTypes([]); setSelectedPickups([]);
    setSelectedCouriers([]); setDateStart(defStart); setDateEnd(defEnd);
    if (isAdminView) { clearUserFilter(); }
    setPage(1); setRefreshTrigger(t => t + 1);
  };

  const toggleAll    = () => setSelectedOrders(selectedOrders.length === orders.length && orders.length > 0 ? [] : orders.map(o => o._id));
  const toggleSelect = (id: string) => setSelectedOrders(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const isActionRequired = activeTab === 'Action Required';
  const showActionsColumn = activeTab === 'Action Required';

  // ── Bulk download helpers ──
  // Bulk label / invoice PDFs: fetched in batches from the backend (see utils/bulkLabelPdf.ts)
  const bulkPdfHeaders = (): Record<string, string> => {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  // each shows a progress card (bottom-right) until the file is ready — the menu closes right away
  const handleBulkLabel = async (ids: string[]) => {
    if (!ids.length) return;
    // one 4"×6" label per page for thermal labels, A4 labels as before (see utils/bulkLabelPdf.ts)
    await downloadBulkPdfWithProgress('labels', (onProgress) => buildBulkLabelPdf(BACKEND_BASE, ids, bulkPdfHeaders(), { onProgress }), ids.length, 'bulk-labels.pdf');
  };

  // (used /label/invoice?orderId=, which does not exist — every invoice was skipped and the PDF came out empty)
  const handleBulkInvoice = async (ids: string[]) => {
    if (!ids.length) return;
    await downloadBulkPdfWithProgress('invoices', (onProgress) => buildBulkInvoicePdf(BACKEND_BASE, ids, bulkPdfHeaders(), { onProgress }), ids.length, 'bulk-invoices.pdf');
  };

  const handleBulkManifest = async (ids: string[]) => {
    const progress = startDownloadProgress('manifest', null);
    try {
      await downloadBlob('/manifest/generate-pdf', 'bulk-manifest.pdf', { orderIds: ids });
      progress.finish('success', `Manifest downloaded (${ids.length} orders)`);
    } catch (e) {
      console.error('Bulk manifest download failed', e);
      progress.finish('error', 'Failed to download manifest', 'Please try again.');
    }
  };

  // ── Action menu items ──
  const renderActionMenuItems = () => {
    const close = () => { setShowActionMenu(false); setMobileActionOpen(false); };
    return (
      <>
        <button className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC]" onClick={() => { handleBulkLabel(selectedOrders); close(); }}>Download Labels</button>
        <button className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC]" onClick={() => { handleBulkInvoice(selectedOrders); close(); }}>Download Invoices</button>
        <button className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC]" onClick={() => { handleBulkManifest(selectedOrders); close(); }}>Download Manifests</button>
        {isActionRequired && (
          <button className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] border-t border-[#F1F5F9] mt-1 pt-2.5"
            onClick={() => { setShowBulkNdrModal(true); close(); }}>
            Bulk NDR Action
          </button>
        )}
      </>
    );
  };

  // ── Per-row actions ──
  const renderHistoryButton = (order: any) => (
    <button
      onClick={() => setHistoryModalOrder(order)}
      className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] text-[#334155] text-[10px] font-semibold hover:bg-[#F1F5F9] hover:border-[#94A3B8] transition-colors cursor-pointer whitespace-nowrap">
      History
    </button>
  );
  const renderTakeActionButton = (order: any) => (
    <button
      onClick={() => setActionModalOrder(order)}
      className="px-3 py-1.5 rounded-full bg-[#1E3A8A] text-white text-[10px] font-semibold hover:bg-[#1E3A8A]/90 transition-colors cursor-pointer whitespace-nowrap">
      Take Action
    </button>
  );

  // ── NDR action submit ──
  const handleNdrAction = async (payload: any) => {
    const res = await apiClient.post('/ndr/ndr-process', payload);
    if (res.data?.success) { setRefreshTrigger(t => t + 1); }
    else throw new Error(res.data?.data || 'Failed');
  };

  // ── Column count ──
  const colCount = () => {
    let n = 2; // checkbox + order
    if (isAdminView) n++;
    n += 5; // product, payment, customer, pickup, shipment
    n += 2; // status, ndr reason
    if (showActionsColumn) n++; // actions
    return n;
  };

  return (
    <AdminLayout>
      <div className={`flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-white ${!isAdminView ? 'overflow-hidden' : ''}`}>

        {/* ── Tab Bar ── */}
        <div className="bg-white relative z-50 shrink-0">
          <div className="hidden md:flex items-center px-6 py-2 border-b border-[#E2E8F0]">
            <div className="flex items-center flex-1 min-w-0">
              <div className="flex gap-1 items-center min-w-0 bg-[#F7FEFC] rounded-full p-1.5">
                <div className="flex gap-1 items-center overflow-x-auto no-scrollbar min-w-0">
                  {visibleTabs.map(tab => (
                    <button key={tab} onClick={() => handleTabChange(tab)}
                      ref={(el) => { if (el && activeTab === tab) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
                      className={`group relative px-4 py-2 text-[14px] md:text-[13px] font-semibold md:font-bold transition-colors whitespace-nowrap rounded-full cursor-pointer inline-flex items-center ${activeTab === tab ? 'text-[#00A86B] underline underline-offset-4 decoration-2' : 'text-[#64748B] hover:text-[#0F172A]'}`}>
                      <span>{tab}</span>
                      {!isAdminView && <TabCountPill value={tabCounts[tab]} active={activeTab === tab} />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button onClick={() => setShowExportModal(true)} aria-label="Download Excel"
              className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] shrink-0 ml-4 cursor-pointer">
              <Download className="w-4 h-4" />
            </button>
            <button onClick={() => fetchOrders(page)}
              className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] shrink-0 ml-2 cursor-pointer">
              <RefreshCcw className="w-4 h-4" />
            </button>
          </div>

          {/* ── Mobile Search + Filter + Action Row (matches Orders page) ── */}
          <div className="md:hidden relative z-[60] px-3 py-2.5 border-b border-[#E2E8F0] flex items-center gap-2 bg-white shrink-0">
            {isAdminView ? (
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="text"
                  placeholder="Search user..."
                  value={userQuery}
                  onChange={(e) => onUserQueryChange(e.target.value)}
                  className="w-full h-9 pl-9 pr-8 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 transition-all"
                />
                {userMongoId && (
                  <button onClick={clearUserFilter} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-red-500">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {userSuggestions.length > 0 && !userMongoId && (
                  <div className="absolute left-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-50 w-full max-h-52 overflow-y-auto py-1">
                    {userSuggestions.map((u: any) => (
                      <button key={u._id} type="button"
                        onClick={() => selectUserSuggestion(u)}
                        className="w-full text-left px-3 py-2.5 hover:bg-[#F0FDF4] flex items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-[12px] font-bold text-slate-800 truncate">{u.fullname}</div>
                          <div className="text-[11px] text-slate-400 truncate">{u.email} · {u.phoneNumber}</div>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">{u.userId}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="text"
                  placeholder="AWB/Order ID tracking"
                  value={awbNumber || orderId}
                  onChange={(e) => { setAwbNumber(e.target.value); setOrderId(''); }}
                  onKeyDown={(e) => e.key === 'Enter' && handleApplyFilters()}
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 transition-all"
                />
              </div>
            )}
            {/* Filter icon */}
            <button
              onClick={() => setIsMobileFiltersOpen(true)}
              className="w-9 h-9 rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569] bg-white shrink-0"
            >
              <Filter className="w-4 h-4" />
            </button>
            {/* Action icon */}
            <div className="relative shrink-0" ref={mobileActionMenuRef}>
              <button
                onClick={() => selectedOrders.length > 0 && setMobileActionOpen(v => !v)}
                disabled={selectedOrders.length === 0}
                className="w-9 h-9 rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569] bg-white relative disabled:opacity-50"
              >
                <MoreVertical className="w-4 h-4" />
                {selectedOrders.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full bg-[#00A86B] text-white text-[9px] font-bold flex items-center justify-center px-0.5">
                    {selectedOrders.length}
                  </span>
                )}
              </button>
              {mobileActionOpen && (
                <div className="absolute right-0 top-full mt-2 w-[190px] bg-white rounded-xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.1)] border border-[#E2E8F0] py-2 z-50">
                  {renderActionMenuItems()}
                </div>
              )}
            </div>
          </div>

          {/* ── Mobile Tab Bar — outer pill wrapper, matches Orders/Weight Discrepancy pattern ── */}
          <div className="md:hidden px-3 py-2 border-b border-[#E2E8F0] bg-white">
            <div className="flex gap-1 items-center min-w-0 bg-[#F7FEFC] rounded-full p-1.5">
              <div className="flex gap-1 items-center overflow-x-auto no-scrollbar min-w-0 flex-1">
                {visibleTabs.map(tab => (
                  <button key={tab} onClick={() => handleTabChange(tab)}
                    ref={(el) => { if (el && activeTab === tab) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
                    className={`relative px-4 py-2 text-[14px] font-semibold transition-colors whitespace-nowrap rounded-full cursor-pointer ${activeTab === tab ? 'text-[#00A86B] underline underline-offset-4 decoration-2' : 'text-[#64748B] hover:text-[#0F172A]'}`}>
                    {tab}
                  </button>
                ))}
              </div>
              <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
            </div>
          </div>

          {/* ── Filter Row (desktop) ── */}
          <div className="hidden md:flex py-3 px-6 border-b border-[#CBD5F5] flex-wrap items-center gap-3 bg-[#F8FAFC]/50">

            {/* User search — admin-only */}
            {isAdminView && (
              <div className="relative shrink-0">
                <div className="relative">
                  <input type="text" placeholder="Search user..."
                    value={userQuery}
                    onChange={e => onUserQueryChange(e.target.value)}
                    className="glass-search-input w-[160px]" style={{ paddingLeft: '2rem', paddingRight: '2rem' }} />
                  <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  {userMongoId && (
                    <button onClick={() => clearUserFilter()}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-red-500">
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {userSuggestions.length > 0 && !userMongoId && (
                  <div className="absolute left-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-50 w-64 max-h-52 overflow-y-auto py-1">
                    {userSuggestions.map((u: any) => (
                      <button key={u._id} type="button"
                        onClick={() => selectUserSuggestion(u)}
                        className="w-full text-left px-3 py-2 hover:bg-[#F0FDF4] flex items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-[11px] font-bold text-slate-800 truncate">{u.fullname}</div>
                          <div className="text-[10px] text-slate-400 truncate">{u.email} · {u.phoneNumber}</div>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">{u.userId}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Order ID */}
            <input type="text" placeholder="Search by order ID..."
              value={orderId} onChange={e => setOrderId(e.target.value)}
              className="glass-search-input w-[170px] shrink-0" />

            {/* AWB */}
            <input type="text" placeholder="Search by AWB..."
              value={awbNumber} onChange={e => setAwbNumber(e.target.value)}
              className="glass-search-input w-[150px] shrink-0" />

            <GlassDropdown label="Payment Type" options={PAYMENT_TYPE_OPTIONS}
              selected={selectedPaymentTypes} onChange={setSelectedPaymentTypes}
              placeholder="Search payment type..." icon={<IndianRupee className="w-3.5 h-3.5" />} />

            <GlassDropdown label="Pickup Address" options={pickupOptions}
              selected={selectedPickups} onChange={setSelectedPickups}
              placeholder="Search pickup address..." icon={<MapPin className="w-3.5 h-3.5" />} />

            <GlassDropdown label="Courier Service" options={courierOptions}
              selected={selectedCouriers} onChange={setSelectedCouriers}
              placeholder="Search courier..." icon={<Truck className="w-3.5 h-3.5" />} />

            <GlassDateFilter align="right" startDate={dateStart} endDate={dateEnd}
              onDateChange={onDateChange} defaultStart={defStart} defaultEnd={defEnd} />

            {/* Seller side: "Apply Filters" while changes are pending, then "Clear All" once applied */}
            {(isAdminView || hasActiveFiltersUi.showApply) && (
              <button onClick={() => { (handleApplyFilters)(); hasActiveFiltersUi.markApplied(); }}
                className="py-2 px-4 shrink-0 rounded-[32px] bg-[#009D64] border border-[#009D64] text-white text-xs font-medium leading-[18px] hover:bg-[#008a57] transition-colors cursor-pointer">
                Apply Filters
              </button>
            )}
            {(isAdminView ? hasActiveFilters : hasActiveFiltersUi.showClear) && (
              <button onClick={handleClearAllFilters}
                className="py-2 px-4 shrink-0 rounded-[32px] border border-red-200 text-red-500 text-xs font-medium leading-[18px] hover:bg-red-50 transition-colors cursor-pointer">
                Clear All
              </button>
            )}

            <div className="ml-auto flex items-center gap-2 shrink-0">
              <div className="relative" ref={actionMenuRef}>
                <button
                  onClick={() => selectedOrders.length > 0 && setShowActionMenu(v => !v)}
                  disabled={selectedOrders.length === 0}
                  className={`py-2 pl-4 pr-8 rounded-[32px] border text-xs leading-[18px] flex items-center font-medium relative transition-colors ${selectedOrders.length === 0 ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#CBD5E1] cursor-not-allowed' : 'border-[#03C27D] bg-white text-[#64748B] hover:bg-[#F0FDF9] cursor-pointer'}`}>
                  Action
                  <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                </button>
                {showActionMenu && (
                  <div className="absolute right-0 top-full mt-2 w-[190px] bg-white rounded-xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.1)] border border-[#E2E8F0] py-2 z-50">
                    {renderActionMenuItems()}
                  </div>
                )}
              </div>
            </div>
          </div>

          {activeTab === MANUAL_RTO_TAB && (
            <div className="px-4 md:px-6 py-2 bg-amber-50 border-b border-amber-200 text-[12px] font-medium text-amber-800">
              Request these returns in the courier's own panel (Delhivery One). Each order leaves this list once tracking shows the return.
            </div>
          )}

          {/* ── Selection toolbar (desktop) ── */}
          {selectedOrders.length > 0 && (
            <div className="hidden md:flex px-4 py-2 bg-blue-50 border-b border-blue-100 items-center gap-3">
              <span className="text-xs font-bold text-blue-700">{selectedOrders.length} selected</span>
              <button className="h-8 px-3 rounded-md bg-white border border-blue-200 text-xs font-bold text-blue-700 shadow-sm"
                onClick={() => handleBulkLabel(selectedOrders)}>Download Labels</button>
              <button className="h-8 px-3 rounded-md bg-white border border-blue-200 text-xs font-bold text-blue-700 shadow-sm"
                onClick={() => handleBulkInvoice(selectedOrders)}>Download Invoices</button>
              <button className="h-8 px-3 rounded-md bg-white border border-blue-200 text-xs font-bold text-blue-700 shadow-sm"
                onClick={() => handleBulkManifest(selectedOrders)}>Download Manifests</button>
              {isActionRequired && (
                <button className="h-8 px-3 rounded-md bg-white border border-blue-200 text-xs font-bold text-blue-700 shadow-sm"
                  onClick={() => setShowBulkNdrModal(true)}>Bulk NDR Action</button>
              )}
            </div>
          )}
        </div>

        {/* ── Table (desktop) ── */}
        <div className="hidden md:flex bg-white flex-col flex-1 min-h-0 overflow-hidden border-t border-[#E2E8F0]">
          <div className="flex-1 overflow-auto w-full relative">
            {loading && <TableLoader />}
            <table className="w-full text-left border-collapse min-w-full">
                <thead className="sticky top-0 z-40 bg-[#E6F9F2] shadow-sm">
                  <tr className="text-xs leading-[18px] font-medium text-[#64748B] uppercase tracking-wider border border-[#B9EFDB]">
                    <th className="py-2 px-4 w-10 rounded-l-lg">
                      <input type="checkbox" checked={selectedOrders.length === orders.length && orders.length > 0}
                        onChange={toggleAll} className="rounded border-[#00A86B] accent-[#00A86B] w-3.5 h-3.5" />
                    </th>
                    {isAdminView && (
                      <th className="py-2 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1"><User className="w-3.5 h-3.5 shrink-0" /><span>User</span></div>
                      </th>
                    )}
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><FileText className="w-3.5 h-3.5 shrink-0" /><span>Order</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><Package className="w-3.5 h-3.5 shrink-0" /><span>Product</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><IndianRupee className="w-3.5 h-3.5 shrink-0" /><span>Payment</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><User className="w-3.5 h-3.5 shrink-0" /><span>Customer</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 shrink-0" /><span>Pickup</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><Truck className="w-3.5 h-3.5 shrink-0" /><span>Shipment</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><Check className="w-3.5 h-3.5 shrink-0" /><span>Status</span></div></th>
                    <th className="py-2 px-4 whitespace-nowrap"><div className="flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 shrink-0" /><span>NDR Reason</span></div></th>
                    {showActionsColumn && (
                      <th className="py-2 px-4 whitespace-nowrap rounded-r-lg"><div className="flex items-center gap-1"><Settings className="w-3.5 h-3.5 shrink-0" /><span>Actions</span></div></th>
                    )}
                  </tr>
                </thead>
                <tbody className="text-[11px] text-[#475569]">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={colCount()}>
                        <div className="flex flex-col items-center justify-center w-full py-2 mx-auto">
                          <ExcitingLottie />
                          <p className="text-sm font-semibold text-[#64748B] -mt-4">Your Shipments Are Flying!</p>
                          <p className="text-xs font-medium text-[#94A3B8] mt-1">No NDR orders at the moment.</p>
                        </div>
                      </td>
                    </tr>
                  ) : orders.map((order, idx) => (
                    <tr key={order._id} className={`border-b border-[#E2E8F0] transition-colors group ${idx % 2 === 0 ? 'bg-white' : 'bg-[#E6EDF7]/20'}`}>
                      <td className="p-4">
                        <input type="checkbox" checked={selectedOrders.includes(order._id)}
                          onChange={() => toggleSelect(order._id)} className="rounded border-gray-300 accent-[#00A86B] w-3.5 h-3.5" />
                      </td>

                      {/* User — admin view only */}
                      {isAdminView && (
                        <td className="p-4">
                          <div className="text-xs font-semibold text-[#00A86B]">{order.userUserId}</div>
                          <TruncatedText text={order.userName} maxLength={20} className="text-sm font-semibold text-[#0F172A] mt-0.5 max-w-[140px]" />
                          <TruncatedText text={order.userEmail} maxLength={25} className="text-xs font-normal text-[#94A3B8] max-w-[140px]" />
                        </td>
                      )}

                      {/* Order */}
                      <td className="p-4">
                        <div className="flex items-center gap-1 group/copy w-max">
                          <div className="text-[12px] font-semibold text-[#00A86B] underline cursor-pointer hover:text-[#009B63]" onClick={() => order.orderId && navigate(`${isAdminView ? '/admin' : '/user'}/order-tracking?id=${order.orderId}`)}>{order.orderId}</div>
                          {order.orderId && <button onClick={(e) => { e.stopPropagation(); copyText(order.orderId, 'Order ID'); }} className="opacity-100 md:opacity-0 md:group-hover/copy:opacity-100 transition-opacity shrink-0 focus:outline-none" title="Copy Order ID"><Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" /></button>}
                        </div>
                        <div className="text-[12px] font-normal text-[#94A3B8] mt-0.5">{order.date}</div>
                        <div className="flex items-center gap-1.5 min-w-0 mt-1">
                          <span className="px-2 py-0.5 rounded-full border border-blue-200 text-blue-600 font-semibold text-[10px] bg-blue-50/50 inline-block shrink-0">
                            {order.channel}
                          </span>
                          {order.orderRef && <OrderRefId value={order.orderRef} brackets className="text-[11px] leading-4 font-normal text-[#64748B]" />}
                        </div>
                      </td>

                      {/* Product */}
                      <td className="p-4">
                        <div
                          className="inline-block text-[#0F172A] text-[12px] font-normal underline decoration-dotted underline-offset-2 hover:text-[#00A86B] truncate max-w-[140px] w-fit cursor-help"
                          onMouseEnter={(e) => {
                            if (order.products.length === 0) return;
                            hoverOpenProductTooltip(order._id, e);
                          }}
                          onMouseLeave={() => closeProductTooltip(order._id)}
                        >{order.productName || '—'}</div>
                        <div className="text-[#64748B] text-[12px] font-normal mt-0.5 truncate max-w-[140px]">SKU: {order.sku || '—'}</div>
                        <div className="text-[#64748B] text-[12px] font-normal mt-0.5">QTY: {order.qty}</div>
                      </td>

                      {/* Payment */}
                      <td className="p-4">
                        <div className="text-[12px] font-normal text-[#0F172A]">&#8377;{Number(order.payment).toLocaleString('en-IN')}</div>
                        <span className={`px-2 py-0.5 rounded-full border font-semibold text-[10px] mt-1 inline-block ${order.paymentType === 'COD' ? 'border-orange-200 text-orange-600 bg-orange-50/50' : 'border-blue-200 text-blue-600 bg-blue-50/50'}`}>
                          {order.paymentType}
                        </span>
                      </td>

                      {/* Customer */}
                      <td className="p-4">
                        <div
                          className="text-[#0F172A] text-[12px] font-normal underline decoration-dotted underline-offset-2 hover:text-[#00A86B] cursor-help inline-block truncate max-w-[120px]"
                          onMouseEnter={e => setHoveredCustomer({ rect: e.currentTarget.getBoundingClientRect(), name: order.customerName, address: order.customerAddress, city: order.customerCity, state: order.customerState, pinCode: order.customerPinCode, email: order.customerEmail })}
                          onMouseLeave={() => setHoveredCustomer(null)}>
                          {order.customerName}
                        </div>
                        <div className="text-[#64748B] text-[12px] font-normal mt-0.5">{order.customerPhone}</div>
                      </td>

                      {/* Pickup */}
                      <td className="p-4">
                        <div
                          className="text-[#64748B] text-[12px] font-normal underline decoration-dotted underline-offset-2 hover:text-[#0F172A] cursor-help inline-block truncate max-w-[120px]"
                          onMouseEnter={e => setHoveredPickup({ rect: e.currentTarget.getBoundingClientRect(), name: order.pickupName, address: order.pickupAddress })}
                          onMouseLeave={() => setHoveredPickup(null)}>
                          {order.pickupName || '—'}
                        </div>
                      </td>

                      {/* Shipment */}
                      <td className="p-4">
                        <div className="text-[12px] font-semibold text-[#00A86B]">{order.courier}</div>
                        <div className="text-[12px] font-normal text-[#94A3B8] mt-0.5">Booked On | {order.bookedDate}</div>
                        <div className="flex items-center gap-1 group/copy mt-0.5">
                          <div onClick={() => order.awb && navigate(`${isAdminView ? '/admin' : '/user'}/tracking?awb=${order.awb}`)} className="text-[12px] font-semibold text-[#00A86B] underline hover:text-[#009B63] cursor-pointer truncate max-w-[120px]">{order.awb}</div>
                          {order.awb && <button onClick={(e) => { e.stopPropagation(); copyText(order.awb, 'AWB'); }} className="opacity-100 md:opacity-0 md:group-hover/copy:opacity-100 transition-opacity shrink-0 focus:outline-none" title="Copy AWB"><Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" /></button>}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="p-4">
                        <span className={getStatusBadgeClass(order.status)}>{order.status}</span>
                      </td>

                      {/* NDR Reason */}
                      <td className="p-3 min-w-[130px]">
                        {order.lastNdrDate && (
                          <div className="text-[12px] font-normal text-[#94A3B8] mb-0.5 whitespace-nowrap">
                            {new Date(order.lastNdrDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`text-[12px] font-semibold text-[#00A86B] ${order.lastNdrReason ? 'cursor-help hover:underline decoration-dotted underline-offset-2' : ''}`}
                            onMouseEnter={e => order.lastNdrReason ? setHoveredNdrReason({ rect: e.currentTarget.getBoundingClientRect(), reason: order.lastNdrReason }) : null}
                            onMouseLeave={() => setHoveredNdrReason(null)}
                          >
                            {order.ndrAttempts} Attempted
                          </span>
                        </div>
                        <div className="mt-1.5">
                          {renderHistoryButton(order)}
                        </div>
                      </td>

                      {/* Actions */}
                      {showActionsColumn && (
                        <td className="p-4">
                          <div className="flex items-center gap-1.5">
                            {renderTakeActionButton(order)}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
          </div>

          {/* ── Pagination ── */}
          {!loading && totalRecords > 0 && (
            <DesktopPagination
              page={page}
              setPage={setPage}
              totalPages={totalPages}
              rowsPerPage={rowsPerPage}
              setRowsPerPage={setRowsPerPage}
              startIndex={Math.min((page - 1) * rowsPerPage + 1, totalRecords)}
              endIndex={Math.min(page * rowsPerPage, totalRecords)}
              totalItems={totalRecords}
            />
          )}
        </div>

        {/* ── Card List (mobile) — matches reference screenshot ── */}
        <div className="md:hidden flex flex-col flex-1 min-h-0 bg-[#F8FAFC]">
          <div className="flex-1 overflow-y-auto relative">
            {loading && <TableLoader />}
            {!loading && orders.length === 0 ? (
              <div className="flex items-center justify-center min-h-[60vh]">
                <div className="flex flex-col items-center justify-center w-full py-2 mx-auto">
                  <ExcitingLottie />
                  <p className="text-sm font-semibold text-[#64748B] -mt-4">Your Shipments Are Flying!</p>
                  <p className="text-xs font-medium text-[#94A3B8] mt-1">No NDR orders at the moment.</p>
                </div>
              </div>
            ) : (
              <div className="p-2 space-y-2">
                {orders.map((order) => {
                  const accent = getRibbonColor(activeTab);
                  return (
                    <div key={order._id} className="relative bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                      <StatusRibbon label={activeTab} color={accent} />

                      {/* Checkbox — top-right, sits on its own white chip above the ribbon so long labels never overlap it */}
                      <div className="absolute top-2 right-2 z-20 bg-white rounded-md p-0.5 shadow-sm">
                        <input type="checkbox" checked={selectedOrders.includes(order._id)} onChange={() => toggleSelect(order._id)}
                          className="rounded border-gray-300 accent-[#00A86B] w-4 h-4 shrink-0 block" />
                      </div>

                      <div className="pt-4 px-2 pb-2">
                        {/* User Details Row — admin-only; user side sees only the Order ID. pr-6 keeps text clear of the checkbox chip */}
                        <div className="flex items-center justify-between mb-1 gap-2 pr-6">
                          {isAdminView ? (
                            <>
                              <span className="text-[#64748B] font-medium text-[12px] shrink-0">User Details</span>
                              <span className="text-[12px] inline-flex items-baseline gap-1 max-w-[190px] justify-end text-right">
                                <TruncatedText text={order.userName} maxLength={16} className="font-semibold text-[#0F172A] text-[12px]" />
                                <span className="text-[#009D64] font-semibold text-[12px] shrink-0">({order.userUserId})</span>
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-[#64748B] font-medium text-[12px] shrink-0">Order ID</span>
                              <span className="text-[12px] font-semibold text-[#0F172A] truncate">{order.orderId}</span>
                            </>
                          )}
                        </div>

                        {/* Courier & Order Card */}
                        <div className="rounded-xl p-1.5 mb-1.5 bg-white" style={{ border: `1px solid ${accent}` }}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              {order.courier && order.courier !== '—' ? (
                                <CourierLogo name={order.courier} size="xs" className="shadow-sm" />
                              ) : (
                                <div className="w-8 h-8 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center justify-center shrink-0">
                                  <Truck className="w-3.5 h-3.5 text-[#94A3B8]" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-[12px] font-normal text-[#0F172A] truncate">
                                  {order.courier && order.courier !== '—' ? order.courier : 'Courier not assigned'}
                                </div>
                                <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
                                  {order.awb ? (
                                    <>
                                      <span onClick={(e) => { e.stopPropagation(); navigate(`${isAdminView ? '/admin' : '/user'}/tracking?awb=${order.awb}`); }} className="text-[12px] font-semibold text-[#00A86B] underline truncate active:opacity-60 cursor-pointer">{order.awb}</span>
                                      <button onClick={(e) => { e.stopPropagation(); copyText(order.awb, 'AWB'); }} className="shrink-0 focus:outline-none">
                                        <Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" />
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-[12px] font-semibold text-[#94A3B8] truncate">AWB not generated</span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-[12px] font-normal text-[#0F172A]">{order.paymentType}</div>
                              <div className="text-[12px] font-semibold text-[#00A86B]">&#8377;{Number(order.payment).toLocaleString('en-IN')}</div>
                            </div>
                          </div>
                        </div>

                        {/* Product Row */}
                        <div className="flex items-start justify-between mb-1.5 px-1 gap-2">
                          <div
                            className={`inline-block max-w-full ${order.products && order.products.length > 0 ? 'cursor-help' : ''}`}
                            onClick={(e) => {
                              if (!order.products || order.products.length === 0) return;
                              openProductTooltip(order._id, e);
                            }}
                          >
                            <TruncatedText text={order.productName || '—'} maxLength={30} className="text-[12px] font-normal text-[#0F172A] underline decoration-dotted underline-offset-2" />
                          </div>
                        </div>

                        {/* Customer / Pickup Row */}
                        <div className="flex items-start justify-between bg-[#F8FAFC] rounded-xl px-2 py-1.5 mb-1.5 gap-2">
                          <div
                            className="min-w-0 cursor-help"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              const next = { id: order._id, rect, name: order.customerName, address: order.customerAddress, city: order.customerCity, state: order.customerState, pinCode: order.customerPinCode, email: order.customerEmail };
                              setHoveredCustomer(prev => (prev?.id === order._id ? null : next));
                            }}
                          >
                            <div className="truncate max-w-[130px] text-[10px] font-normal text-[#94A3B8] uppercase tracking-wider underline decoration-dotted underline-offset-2">{order.customerName}</div>
                            <div className="text-[12px] font-medium text-[#0F172A] mt-0.5">{order.customerPhone}</div>
                          </div>
                          <div
                            className="text-right min-w-0 cursor-help"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              const next = { id: order._id, rect, name: order.pickupName, address: order.pickupAddress };
                              setHoveredPickup(prev => (prev?.id === order._id ? null : next));
                            }}
                          >
                            <div className="truncate max-w-[130px] ml-auto text-[10px] font-normal text-[#94A3B8] uppercase tracking-wider underline decoration-dotted underline-offset-2">{order.pickupName}</div>
                          </div>
                        </div>

                        {/* Booked On / Attempted+History Row */}
                        <div className="flex items-center justify-between mb-1.5 px-1 gap-2">
                          <span className="text-[11px] font-medium text-[#64748B] truncate">Booked On | {order.bookedDate}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] font-semibold text-[#00A86B]">{order.ndrAttempts} Attempted</span>
                            {renderHistoryButton(order)}
                          </div>
                        </div>

                        {/* Actions Row */}
                        {showActionsColumn && (
                          <motion.button
                            whileTap={{ scale: 0.97 }}
                            transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                            onClick={() => setActionModalOrder(order)}
                            className="group w-full py-2.5 rounded-full border border-[#1E3A8A]/25 text-[#1E3A8A] text-[12.5px] font-bold flex items-center justify-center gap-1.5 transition-colors hover:bg-[#1E3A8A]/5 active:bg-[#1E3A8A]/10"
                          >
                            Take Action
                            <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                          </motion.button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mobile Pagination — sibling of the scroll area, not inside it, so it stays pinned */}
          {<MobilePaginationBar {...({
            page,
            setPage,
            totalPages,
            rowsPerPage,
            setRowsPerPage,
            startIndex: Math.min((page - 1) * rowsPerPage + 1, totalRecords),
            endIndex: Math.min(page * rowsPerPage, totalRecords),
            totalItems: totalRecords,
          })} />}
        </div>

        {/* ── Shared backdrop — closes pickup/customer tooltips on outside tap (mobile only, where they're click-triggered).
             The product tooltip closes itself via a document pointerdown listener in useProductTooltip. ── */}
        {(hoveredPickup || hoveredCustomer) && createPortal(
          <div
            className="fixed inset-0 z-[997] md:hidden"
            onClick={() => { setHoveredPickup(null); setHoveredCustomer(null); }}
          />,
          document.body
        )}

        {/* ── Pickup Tooltip — portaled to document.body so it isn't clipped by the page root's overflow-hidden (user side) ── */}
        {hoveredPickup && (() => {
          // Flip below the trigger when there isn't enough room above to show the full tooltip without clipping.
          const showBelow = hoveredPickup.rect.top < 260;
          const tw = Math.min(256, window.innerWidth - 24);
          const half = tw / 2 + 8;
          return createPortal(
            <div className="fixed z-[9999] pointer-events-none bg-[#0F172A] text-white text-xs font-normal p-3 rounded-xl shadow-xl"
              style={{
                width: tw,
                top: showBelow ? hoveredPickup.rect.bottom + 10 : hoveredPickup.rect.top - 10,
                left: Math.min(Math.max(hoveredPickup.rect.left + hoveredPickup.rect.width / 2, half), window.innerWidth - half),
                transform: showBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
              }}>
              <div className="font-normal flex items-center gap-1.5 mb-1.5"><MapPin className="w-3.5 h-3.5 text-[#00A86B] shrink-0" />{hoveredPickup.name}</div>
              {hoveredPickup.address && <div className="text-slate-300 font-normal leading-relaxed border-t border-white/10 pt-1.5 break-words whitespace-normal">{hoveredPickup.address}</div>}
              {showBelow ? (
                <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 border-[6px] border-transparent border-b-[#0F172A]" />
              ) : (
                <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 border-[6px] border-transparent border-t-[#0F172A]" />
              )}
            </div>,
            document.body
          );
        })()}

        {/* ── Customer Tooltip — also portaled for the same reason ── */}
        {hoveredCustomer && (() => {
          // Flip below the trigger when there isn't enough room above to show the full tooltip without clipping.
          const showBelow = hoveredCustomer.rect.top < 260;
          const tw = Math.min(288, window.innerWidth - 24);
          const half = tw / 2 + 8;
          return createPortal(
            <div className="fixed z-[9999] pointer-events-none bg-[#0F172A] text-white text-xs font-normal p-3 rounded-xl shadow-xl"
              style={{
                width: tw,
                top: showBelow ? hoveredCustomer.rect.bottom + 10 : hoveredCustomer.rect.top - 10,
                left: Math.min(Math.max(hoveredCustomer.rect.left + hoveredCustomer.rect.width / 2, half), window.innerWidth - half),
                transform: showBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
              }}>
              <div className="font-normal flex items-center gap-1.5 mb-1.5"><User className="w-3.5 h-3.5 text-[#00A86B] shrink-0" />{hoveredCustomer.name}</div>
              {(hoveredCustomer.address || hoveredCustomer.city || hoveredCustomer.state || hoveredCustomer.pinCode) && (
                <div className="text-slate-300 font-normal leading-relaxed border-t border-white/10 pt-1.5 break-words whitespace-normal">
                  {hoveredCustomer.address}
                  {(hoveredCustomer.city || hoveredCustomer.state || hoveredCustomer.pinCode) && (
                    <div className="mt-0.5">
                      {[hoveredCustomer.city, hoveredCustomer.state].filter(Boolean).join(', ')}
                      {hoveredCustomer.pinCode && ` - ${hoveredCustomer.pinCode}`}
                    </div>
                  )}
                </div>
              )}
              {hoveredCustomer.email && (
                <div className="flex items-center gap-1.5 text-slate-300 font-normal mt-1.5 pt-1.5 border-t border-white/10 break-all">
                  <Mail className="w-3.5 h-3.5 text-[#00A86B] shrink-0" />{hoveredCustomer.email}
                </div>
              )}
              {showBelow ? (
                <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 border-[6px] border-transparent border-b-[#0F172A]" />
              ) : (
                <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 border-[6px] border-transparent border-t-[#0F172A]" />
              )}
            </div>,
            document.body
          );
        })()}

        {/* ── NDR Reason Tooltip ── */}
        {hoveredNdrReason && (
          <div className="fixed z-[9999] pointer-events-none bg-[#0F172A] text-white text-xs font-normal p-3 rounded-xl shadow-xl w-64"
            style={{ top: hoveredNdrReason.rect.top - 10, left: hoveredNdrReason.rect.left + hoveredNdrReason.rect.width / 2, transform: 'translate(-50%, -100%)' }}>
            <div className="font-normal flex items-center gap-1.5 mb-1.5"><AlertTriangle className="w-3.5 h-3.5 text-amber-400" />NDR Reason</div>
            <div className="text-slate-300 font-normal leading-relaxed border-t border-white/10 pt-1.5">{hoveredNdrReason.reason}</div>
            <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 border-[6px] border-transparent border-t-[#0F172A]" />
          </div>
        )}
      </div>

      {/* ── Product line-item hover card — shared component/hook, matches Orders/CRM style ── */}
      <ProductTooltipCard
        productHoverPos={productHoverPos}
        order={orders.find(o => o._id === productHoverPos?.id)}
      />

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

              <div className="p-6 space-y-4">
                {/* Date range */}
                <GlassDateFilter
                  className="w-full [&_.glass-dropdown-trigger]:!w-full [&_.glass-dropdown-trigger]:!h-11 [&_.glass-dropdown-trigger]:!min-w-0 [&_.glass-dropdown-trigger]:!rounded-full"
                  startDate={dateStart}
                  endDate={dateEnd}
                  onDateChange={onDateChange}
                />

                {/* Search user — admin only */}
                {isAdminView && (
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search user..."
                      value={userQuery}
                      onChange={e => onUserQueryChange(e.target.value)}
                      className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                    />
                    {userMongoId && (
                      <button onClick={() => clearUserFilter()} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-red-500">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    {userSuggestions.length > 0 && !userMongoId && (
                      <div className="mt-1.5 bg-white border border-[#E2E8F0] rounded-2xl shadow-lg max-h-52 overflow-y-auto py-1">
                        {userSuggestions.map((u: any) => (
                          <button key={u._id} type="button" onClick={() => selectUserSuggestion(u)}
                            className="w-full text-left px-4 py-2.5 hover:bg-[#F0FDF4] flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="text-[12px] font-bold text-slate-800 truncate">{u.fullname}</div>
                              <div className="text-[11px] text-slate-400 truncate">{u.email} · {u.phoneNumber}</div>
                            </div>
                            <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">{u.userId}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Order Id — user side only; admin uses the name/email/contact search above */}
                {!isAdminView && (
                  <input
                    type="text"
                    placeholder="Order Id"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                  />
                )}

                {/* Payment Type */}
                <div className="relative">
                  <select
                    value={selectedPaymentTypes[0] || ''}
                    onChange={(e) => setSelectedPaymentTypes(e.target.value ? [e.target.value] : [])}
                    className="w-full h-11 px-3 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white appearance-none"
                  >
                    <option value="">All Payment Types</option>
                    {PAYMENT_TYPE_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {/* Pickup Address */}
                <div className="relative">
                  <select
                    value={selectedPickups[0] || ''}
                    onChange={(e) => setSelectedPickups(e.target.value ? [e.target.value] : [])}
                    className="w-full h-11 px-3 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white appearance-none"
                  >
                    <option value="">All Pickup Addresses</option>
                    {pickupOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {/* Courier Service */}
                <div className="relative">
                  <select
                    value={selectedCouriers[0] || ''}
                    onChange={(e) => setSelectedCouriers(e.target.value ? [e.target.value] : [])}
                    className="w-full h-11 px-3 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white appearance-none"
                  >
                    <option value="">All Couriers</option>
                    {courierOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#E2E8F0] flex items-center gap-3 sticky bottom-0 bg-white">
                <button
                  onClick={() => { handleClearAllFilters(); setIsMobileFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full border border-[#E2E8F0] text-[#475569] text-sm font-bold hover:bg-[#F8FAFC] transition-colors"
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

      {/* ── Excel Export Modal ── */}
      {showExportModal && createPortal(
        <div className="fixed inset-0 z-[300] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => !exportingExcel && setShowExportModal(false)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-semibold text-[#0F172A]">Download Excel</h3>
              <button onClick={() => !exportingExcel && setShowExportModal(false)} className="w-7 h-7 rounded-full flex items-center justify-center text-[#94A3B8] hover:bg-[#F8FAFC]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <label className="flex items-center gap-3 p-3 rounded-xl border border-[#E2E8F0] cursor-pointer hover:bg-[#F8FAFC] transition-colors has-[:checked]:border-[#03C27D] has-[:checked]:bg-[#F0FDF9]">
                <input
                  type="radio"
                  name="exportScope"
                  checked={exportScope === 'page'}
                  onChange={() => setExportScope('page')}
                  className="w-4 h-4 accent-[#00A86B]"
                />
                <span className="text-[13px] font-medium text-[#334155]">Current page only</span>
              </label>
              <label className="flex items-center gap-3 p-3 rounded-xl border border-[#E2E8F0] cursor-pointer hover:bg-[#F8FAFC] transition-colors has-[:checked]:border-[#03C27D] has-[:checked]:bg-[#F0FDF9]">
                <input
                  type="radio"
                  name="exportScope"
                  checked={exportScope === 'all'}
                  onChange={() => setExportScope('all')}
                  className="w-4 h-4 accent-[#00A86B]"
                />
                <span className="text-[13px] font-medium text-[#334155]">Entire tab ({activeTab})</span>
              </label>
            </div>
            <button
              onClick={handleConfirmExport}
              disabled={exportingExcel}
              className="mt-6 w-full py-2.5 rounded-full bg-[#009D64] text-white text-xs font-medium leading-[18px] hover:bg-[#008a57] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {exportingExcel ? 'Exporting…' : 'Download'}
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ── Modals ── */}
      {actionModalOrder && (
        <NdrActionModal
          isOpen={!!actionModalOrder}
          onClose={() => setActionModalOrder(null)}
          order={actionModalOrder}
          onSubmit={handleNdrAction}
        />
      )}
      {historyModalOrder && (
        <NdrStatusModal
          isOpen={!!historyModalOrder}
          setIsOpen={open => { if (!open) setHistoryModalOrder(null); }}
          ndrHistory={historyModalOrder.ndrHistory || []}
        />
      )}
      {showBulkNdrModal && (
        <BulkNdrActionModal
          isOpen={showBulkNdrModal}
          onClose={() => setShowBulkNdrModal(false)}
          selectedOrders={selectedOrders}
          onRefresh={() => setRefreshTrigger(t => t + 1)}
        />
      )}
      <Toast toast={toast} onClose={closeToast} />
    </AdminLayout>
  );
}

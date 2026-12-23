import { appAlert, appConfirm, appPrompt } from '../../components/ui/AppDialog';
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { apiClient } from '../../services/apiClient';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { CourierLogo } from '../../components/ui/CourierLogo';
import { useAdminTab } from '../../context/AdminUserContext';
import { useUserSearchFilter } from '../../hooks/filters/useUserSearchFilter';
import {
  ChevronDown, ChevronRight, RefreshCcw, Check, User, Truck, Banknote, Clock, Upload, Download,
  Wallet, Send, MinusCircle, MoreVertical, FileText, AlertCircle, CheckCircle2, X, XCircle, Package, Search, Filter, Copy, RotateCcw, Info
} from 'lucide-react';
import { GlassDropdown } from '../../components/ui/GlassDropdown';
import { GlassDateFilter } from '../../components/ui/GlassDateFilter';
import { useDateRangeFilter } from '../../hooks/filters/useDateRangeFilter';
import { useFilterApplyState } from '../../hooks/filters/useFilterApplyState';
import { TruncatedText } from '../../components/ui/TruncatedText';
import { TableLoader } from '../../components/ui/TableLoader';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusRibbon } from '../../components/ui/StatusRibbon';
import { TransferCODModal } from '../../components/ui/TransferCODModal';
import { SharedUploadModal } from '../../components/ui/SharedUploadModal';
import { Toast } from '../../components/ui/Toast';
import { useToast } from '../../hooks/useToast';
import { useTableLoader } from '../../hooks/useTableLoader';
import { usePagination, DesktopPagination } from '../../hooks/usePagination';
import { MobilePaginationBar } from '../../hooks/useMobilePaginationBar';
import { copyToClipboard } from '../../utils/clipboard';
import { customerOrderIdOf, csvCell } from '../../utils/customerOrderId';
import { CodAdjustmentBadge, CodAdjustmentNotes, CodRecoveryBanner, CodReversalsModal } from '../../components/ui/CodAdjustments';
import { BankHolidaysModal } from '../../components/cod/BankHolidaysModal';
import { PaidByLine, PaymentHistoryModal, ReopenRemittanceModal } from '../../components/cod/CodPaymentHistory';
import { CalendarOff } from 'lucide-react';

const ADMIN_TABS = [
  { name: 'All COD Orders' },
  { name: 'Seller COD Remittance' },
  { name: 'Courier COD Remittance' },
];

const USER_TABS = [
  { name: 'COD Remittance' },
];

const TAB_SLUG_MAP: Record<string, string> = {
  'All COD Orders':       'all-cod-orders',
  'Seller COD Remittance':'seller-cod-remittance',
  'Courier COD Remittance':'courier-cod-remittance',
};

const SLUG_TO_TAB: Record<string, string> = {
  'all-cod-orders':          'All COD Orders',
  'seller-cod-remittance':   'Seller COD Remittance',
  'courier-cod-remittance':  'Courier COD Remittance',
};

// Data mapping helpers â€" field names must match exact API response keys
const mapCodOrder = (item: any) => ({
  id: String(item._id || item.orderID || ''),
  orderID: String(item.orderID || ''),
  customerOrderId: customerOrderIdOf(item),
  awb: item.AWB_Number || '',          // model field is AWB_Number (not AwbNumber)
  userId: item.userId || '',
  userName: item.userName || '',
  userEmail: item.Email || '',
  date: (item.Date || item.createdAt || item.orderDate)
    ? new Date(item.Date || item.createdAt || item.orderDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'N/A',
  rawDate: item.Date || item.createdAt || item.orderDate || '',
  courier: item.courierProvider || '',
  codAmount: parseFloat(item.CODAmount) || 0,
  status: item.status || 'Pending',
});

const mapSellerRemittance = (item: any) => ({
  id: String(item._id || ''),
  awb: String(item.remittanceId || ''),   // awb field holds remittanceId for selection
  userId: item.user?.userId || item.userId || '',
  userName: item.user?.name || '',
  userEmail: item.user?.email || '',
  date: (() => {
    const raw = item.date;
    if (!raw) return 'N/A';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return 'N/A';
    const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  })(),
  paymentMethod: item.remittanceMethod || 'N/A',
  utr: item.utr ? String(item.utr) : 'N/A',
  totalCodAmount: (Number(item.codAvailable) || 0) + (Number(item.adjustedAmount) || 0),
  creditedAmount: item.amountCreditedToWallet || 0,
  adjustedAmount: item.adjustedAmount || 0,
  earlyCodCharges: item.earlyCodCharges || 0,
  remittanceAmount: item.remittanceInitiated || 0,
  status: item.status || 'Pending',
  // why the amounts changed: orders the courier returned after delivery
  adjustments: Array.isArray(item.adjustments) ? item.adjustments : [],
  recoveredAmount: Number(item.recoveredAmount) || 0,
  // admin list only: who marked it Paid and every payment step
  paidBy: item.paidBy || null,
  paidAt: item.paidAt || '',
  paidVia: item.paidVia || '',
  paymentHistory: Array.isArray(item.paymentHistory) ? item.paymentHistory : [],
  // bank payment file: in a file waiting for the bank / left out of the last bank export (admin list only)
  bankBatchId: item.bankBatchId ? String(item.bankBatchId) : '',
  bankExportSkip: item.bankExportSkip?.reason ? { reason: String(item.bankExportSkip.reason), at: item.bankExportSkip.at || '' } : null,
  // checked live by the server on every load: would Export Bank Template take it right now?
  exportCheck: item.exportCheck ? { ok: !!item.exportCheck.ok, problems: Array.isArray(item.exportCheck.problems) ? item.exportCheck.problems.map(String) : [] } : null,
});

// Pending remittance, bank file state as a small (i) icon beside the status: the details show only on hover (tap on
// mobile). Colour = state: amber in a bank file waiting for the bank, red not ready for a bank export right now
// (checked LIVE on every load), green skipped at an earlier export but ready now. No icon when nothing to say.
type ExportCheck = { ok: boolean; problems: string[] } | null | undefined;
function BankFileBadge({ status, bankBatchId, bankExportSkip, exportCheck }: { status: string; bankBatchId?: string; bankExportSkip?: { reason: string; at: string } | null; exportCheck?: ExportCheck }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  if (status !== 'Pending') return null;
  const when = bankExportSkip?.at ? new Date(bankExportSkip.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
  const earlier = bankExportSkip ? `Skipped at the bank export${when ? ' on ' + when : ''}: ${bankExportSkip.reason}` : '';
  let tone = '', title = '', lines: string[] = [];
  if (bankBatchId) {
    tone = 'text-amber-500'; title = 'In bank file · waiting for the bank'; lines = [`Bank file ${bankBatchId}`, 'Upload the bank response to settle it.'];
  } else if (exportCheck && !exportCheck.ok) {
    tone = 'text-red-500'; title = 'Not ready for bank export'; lines = [...exportCheck.problems.map((p) => `• ${p}`), ...(earlier ? [earlier] : [])];
  } else if (exportCheck?.ok && bankExportSkip) {
    tone = 'text-green-600'; title = 'Ready to export again'; lines = ['Checked now: nothing blocks it.', earlier];
  } else if (!exportCheck && bankExportSkip) {
    tone = 'text-red-500'; title = 'Skipped at bank export'; lines = [earlier];
  } else return null;
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const width = 260;
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)) });
  };
  return (
    <span className="inline-flex" onMouseEnter={(e) => show(e.currentTarget)} onMouseLeave={() => setPos(null)}
      onClick={(e) => { e.stopPropagation(); if (pos) setPos(null); else show(e.currentTarget); }}>
      <Info className={`w-4 h-4 cursor-help ${tone}`} aria-label={title} />
      {pos && createPortal(
        <div className="fixed z-[9999] w-[260px] rounded-lg border border-[#E2E8F0] bg-white shadow-lg px-3 py-2 text-[11px] text-[#475569] pointer-events-none" style={{ top: pos.top, left: pos.left }}>
          <p className={`font-semibold mb-1 ${tone}`}>{title}</p>
          {lines.filter(Boolean).map((l, i) => <p key={i} className="leading-snug">{l}</p>)}
        </div>,
        document.body
      )}
    </span>
  );
}

const BANK_FILE_OPTIONS = [
  { label: 'In bank file (waiting for bank)', value: 'in_bank_file' },
  { label: 'Skipped at export', value: 'skipped_at_export' },
];

const mapCourierRemittance = (item: any) => ({
  id: String(item._id || item.orderID || ''),
  orderID: String(item.orderID || ''),
  customerOrderId: customerOrderIdOf(item),
  awb: item.AwbNumber || '',            // courier model field is AwbNumber
  userId: item.userId || '',
  userName: item.userName || '',
  userEmail: item.Email || '',
  date: item.date
    ? new Date(item.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'N/A',
  courierName: item.courierServiceName || '',
  codAmount: parseFloat(item.CODAmount) || 0,
  status: item.status || 'Pending',
});

const STATUS_BADGE_STYLES: Record<string, string> = {
  'Pending': 'bg-amber-50 text-amber-700 border-amber-200',
  'Paid': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Success': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Remitted': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Failed': 'bg-rose-50 text-rose-700 border-rose-200',
};

const getStatusBadgeClass = (status: string) => {
  const normalized = status || '';
  return `${STATUS_BADGE_STYLES[normalized] || 'bg-blue-50 text-blue-700 border-blue-200'} px-2.5 py-0.5 rounded-full border text-[10px] leading-4 font-semibold uppercase tracking-wider whitespace-nowrap shadow-sm`;
};

const fmtCurrency = (n: any) =>
  `₹${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

const toISOStart = (d: string) => d ? d + 'T00:00:00.000Z' : '';
const toISOEnd = (d: string) => d ? d + 'T23:59:59.999Z' : '';

const withOrdinalSuffix = (dateStr: string) => {
  const match = dateStr.match(/^(\d{1,2})(\s.+)$/);
  if (!match) return dateStr;
  const day = parseInt(match[1], 10);
  const suffix = (day % 10 === 1 && day !== 11) ? 'st'
    : (day % 10 === 2 && day !== 12) ? 'nd'
    : (day % 10 === 3 && day !== 13) ? 'rd' : 'th';
  return `${day}${suffix}${match[2]}`;
};

// "Created At: 13th Apr 2026 | 12hr:60min:09sec" — elapsed time since order creation, live-formatted on each render.
const formatCreatedAt = (rawDate: string) => {
  if (!rawDate) return 'N/A';
  const created = new Date(rawDate);
  if (isNaN(created.getTime())) return 'N/A';
  const datePart = withOrdinalSuffix(created.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }));
  const elapsedMs = Math.max(0, Date.now() - created.getTime());
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${datePart} | ${hours}hr:${minutes}min:${seconds}sec`;
};

export function AdminCOD() {
  const navigate = useNavigate();
  const location = useLocation();
  const { tabSlug } = useParams<{ tabSlug?: string }>();
  const { isAdmin, adminTab, loadingAdminTab, currentUserId } = useAdminTab();
  const isAdminView = isAdmin && adminTab;
  const isUserPanel = location.pathname.startsWith('/user/');
  // AdminLayout adds a 32px impersonation banner (pt-8) above the page when an
  // admin is impersonating a user — the page height calc must account for it too,
  // otherwise the extra 32px overflows the viewport and the whole page scrolls.
  const isImpersonating = !!localStorage.getItem('admin_token_backup');
  const MAIN_TABS = isAdminView ? ADMIN_TABS : USER_TABS;

  const codBase = isUserPanel ? '/user/cod' : '/admin/cod';

  // Global search from layout
  const [globalSearchQuery, setGlobalSearchQuery] = useState(
    ((window as any).__adminSearchQuery || '').toLowerCase()
  );
  useEffect(() => {
    const handler = (e: Event) => setGlobalSearchQuery(((e as CustomEvent).detail || '').toLowerCase());
    window.addEventListener('admin-search', handler);
    setGlobalSearchQuery(((window as any).__adminSearchQuery || '').toLowerCase());
    return () => window.removeEventListener('admin-search', handler);
  }, []);

  const [activeTab, setActiveTab] = useState(
    () => isUserPanel ? 'COD Remittance' : ((tabSlug && SLUG_TO_TAB[tabSlug]) || 'All COD Orders')
  );

  // Sync tab from URL (browser back/forward, direct link, refresh)
  useEffect(() => {
    if (isUserPanel) { setActiveTab('COD Remittance'); return; }
    const tabFromUrl = (tabSlug && SLUG_TO_TAB[tabSlug]) || 'All COD Orders';
    setActiveTab(prev => (prev === tabFromUrl ? prev : tabFromUrl));
  }, [tabSlug, isUserPanel]);

  const handleTabChange = (tab: string) => {
    setSelectedOrders([]);
    setSelectedCodOrders([]);
    setSelectedCourierCodOrders([]);
    if (isAdminView) {
      navigate(`${codBase}/${TAB_SLUG_MAP[tab] || 'all-cod-orders'}`);
    } else {
      setActiveTab(tab);
    }
  };

  // Broadcast active tab so the header search placeholder can reflect it
  useEffect(() => {
    (window as any).__adminCodTab = activeTab;
    window.dispatchEvent(new CustomEvent('admin-cod-tab-change', { detail: activeTab }));
    return () => { (window as any).__adminCodTab = ''; };
  }, [activeTab]);
  const handleRefresh = () => {
    if (activeTab === 'All COD Orders') fetchCodOrders(currentPage);
    else if (activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') fetchSellerRemittance(sellerPage);
    else fetchCourierRemittance(courierPage);
  };

  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);
  const { toast, showToast, closeToast } = useToast();

  const renderCopyable = (text: string, label: string, className: string = "text-xs font-semibold text-[#00A86B] cursor-pointer hover:underline uppercase", onTextClick?: () => void) => (
    <div className="flex items-center gap-1.5 group/copy w-max">
      <div className={className} onClick={(e) => { if (onTextClick) { e.stopPropagation(); onTextClick(); } }}>{text}</div>
      <button
        onClick={async (e) => {
          e.stopPropagation();
          const ok = await copyToClipboard(text);
          showToast(ok ? 'success' : 'error', ok ? `${label} copied!` : `Couldn't copy ${label}`);
        }}
        className="opacity-100 md:opacity-0 md:group-hover/copy:opacity-100 transition-opacity focus:outline-none"
        title={`Copy ${label}`}
      >
        <Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" />
      </button>
    </div>
  );

  const {
    userQuery: codUserQuery, userMongoId: codUserMongoId, userSuggestions: codUserSuggestions,
    setUserQuery: setCodUserQuery, setUserMongoId: setCodUserMongoId, setUserSuggestions: setCodUserSuggestions,
    onQueryChange: onCodUserQueryChange, selectUser: selectCodUserSuggestion, clearUser: clearCodUserFilter,
  } = useUserSearchFilter(isAdminView);
  const [codOrderId, setCodOrderId] = useState('');
  const [codAwb, setCodAwb] = useState('');
  const [codOrdersList, setCodOrdersList] = useState<any[]>([]);
  const [codOrdersTotal, setCodOrdersTotal] = useState(0);
  const [codSummary, setCodSummary] = useState({ totalCODAmount: 0, paidCODAmount: 0, pendingCODAmount: 0 });
  const { dateStart, dateEnd, setDateStart, setDateEnd, onDateChange, defStart, defEnd } = useDateRangeFilter();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedCouriers, setSelectedCouriers] = useState<string[]>([]);
  const [codCourierOptions, setCodCourierOptions] = useState<{ label: string; value: string }[]>([]);
  const [showAllCodActionMenu, setShowAllCodActionMenu] = useState(false);
  const [showBankHolidays, setShowBankHolidays] = useState(false); // admin: days with no COD remittance
  // admin: payment trail of one remittance / reopen a Paid remittance whose money did not reach the seller
  const [historyFor, setHistoryFor] = useState<ReturnType<typeof mapSellerRemittance> | null>(null);
  const [reopenFor, setReopenFor] = useState<{ id: string; seller: string } | null>(null);
  const [showActionMenu, setShowActionMenu] = useState(false);

  const [remittanceSearchTerm, setRemittanceSearchTerm] = useState('');
  const [selectedUtrs, setSelectedUtrs] = useState<string[]>([]);
  const [selectedCodStatuses, setSelectedCodStatuses] = useState<string[]>([]);
  const [selectedBankFileFilter, setSelectedBankFileFilter] = useState<string[]>([]);
  const { dateStart: codDateStart, dateEnd: codDateEnd, setDateStart: setCodDateStart, setDateEnd: setCodDateEnd, onDateChange: onCodDateChange } = useDateRangeFilter();
  const [selectedCodOrders, setSelectedCodOrders] = useState<string[]>([]);
  const [bankExportLoading, setBankExportLoading] = useState(false);
  const [showBankResponseUpload, setShowBankResponseUpload] = useState(false);
  const [showCourierUpload, setShowCourierUpload] = useState(false);
  const {
    userQuery: sellerUserQuery, userMongoId: sellerUserMongoId, userSuggestions: sellerUserSuggestions,
    setUserQuery: setSellerUserQuery, setUserMongoId: setSellerUserMongoId, setUserSuggestions: setSellerUserSuggestions,
    onQueryChange: onSellerUserQueryChange, selectUser: selectSellerUserSuggestion, clearUser: clearSellerUserFilter,
  } = useUserSearchFilter(isAdminView);
  const [sellerRemittanceList, setSellerRemittanceList] = useState<any[]>([]);
  const [sellerRemittanceTotal, setSellerRemittanceTotal] = useState(0);
  const [sellerSummary, setSellerSummary] = useState({
    CODToBeRemitted: 0, LastCodRemmited: 0, TotalCODRemitted: 0, TotalDeductionfromCOD: 0, RemittanceInitiated: 0, codRecoveryDue: 0
  });
  // COD orders returned after delivery (their COD was adjusted automatically)
  const [showCodReversals, setShowCodReversals] = useState(false);
  const [sellerPage, setSellerPage] = useState(1);
  const [sellerRemittanceId, setSellerRemittanceId] = useState('');

  const [remittanceDetailId, setRemittanceDetailId] = useState<string | null>(null);
  const [remittanceDetail, setRemittanceDetail] = useState<any>(null);
  const [remittanceDetailLoading, setRemittanceDetailLoading] = useState(false);

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferUserId, setTransferUserId] = useState('');
  const [transferIds, setTransferIds] = useState<string[]>([]);

  const [courierRemittanceList, setCourierRemittanceList] = useState<any[]>([]);
  const [courierRemittanceTotal, setCourierRemittanceTotal] = useState(0);
  const [courierSummary, setCourierSummary] = useState({ totalCODAmount: 0, paidCODAmount: 0, pendingCODAmount: 0 });
  const [courierPage, setCourierPage] = useState(1);
  const [courierOrderId, setCourierOrderId] = useState('');
  const [courierAwb, setCourierAwb] = useState('');
  const [selectedCourierCodStatuses, setSelectedCourierCodStatuses] = useState<string[]>([]);
  const [courierCourierOptions, setCourierCourierOptions] = useState<{ label: string; value: string }[]>([]);
  const [selectedCourierCouriers, setSelectedCourierCouriers] = useState<string[]>([]);
  const { dateStart: courierCodDateStart, dateEnd: courierCodDateEnd, setDateStart: setCourierCodDateStart, setDateEnd: setCourierCodDateEnd, onDateChange: onCourierCodDateChange } = useDateRangeFilter();
  const [selectedCourierCodOrders, setSelectedCourierCodOrders] = useState<string[]>([]);
  const [showCourierActionMenu, setShowCourierActionMenu] = useState(false);
  const {
    userQuery: courierUserQuery, userMongoId: courierUserMongoId, userSuggestions: courierUserSuggestions,
    setUserQuery: setCourierUserQuery, setUserMongoId: setCourierUserMongoId, setUserSuggestions: setCourierUserSuggestions,
    onQueryChange: onCourierUserQueryChange, selectUser: selectCourierUserSuggestion, clearUser: clearCourierUserFilter,
  } = useUserSearchFilter(isAdminView);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!(event.target as Element).closest('.action-dropdown-container')) {
        setShowAllCodActionMenu(false);
        setShowActionMenu(false);
        setShowCourierActionMenu(false);
        setShowMobileSellerActionMenu(false);
        setShowMobileCourierActionMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [isMobileSellerFiltersOpen, setIsMobileSellerFiltersOpen] = useState(false);
  const [isMobileCourierFiltersOpen, setIsMobileCourierFiltersOpen] = useState(false);
  const [showMobileSellerActionMenu, setShowMobileSellerActionMenu] = useState(false);
  const [showMobileCourierActionMenu, setShowMobileCourierActionMenu] = useState(false);
  const [showMobileCodStats, setShowMobileCodStats] = useState(false);
  const [showMobileSellerStats, setShowMobileSellerStats] = useState(false);
  const [showMobileCourierStats, setShowMobileCourierStats] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [codRowsPerPage, setCodRowsPerPage] = useState(100);
  const [sellerRowsPerPage, setSellerRowsPerPage] = useState(100);
  const [courierRowsPerPage, setCourierRowsPerPage] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const STATUS_OPTIONS = [
    { label: 'Pending', value: 'Pending' },
    { label: 'Paid',    value: 'Paid'    }
  ];

  const handleExportData = (type: 'seller' | 'courier', filename: string) => {
    if (type === 'seller' && selectedCodOrders.length === 0) {
      showToast('error', "Please select at least one Seller COD record to export data.");
      return;
    }
    if (type === 'courier' && selectedCourierCodOrders.length === 0) {
      showToast('error', "Please select at least one Courier COD record to export data.");
      return;
    }

    // Simulated export logic
    const content = "AWB,Total_COD,Status\nQPSP000000045,145.99,Pending";
    const blob = new Blob([content], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    setShowActionMenu(false);
    setShowCourierActionMenu(false);
  };

  const handleUploadResponse = (type: 'seller' | 'courier') => {
    if (type === 'seller' && selectedCodOrders.length === 0) {
      showToast('error', "Please select at least one Seller COD record to upload bank response.");
      return;
    }
    if (type === 'courier' && selectedCourierCodOrders.length === 0) {
      showToast('error', "Please select at least one Courier COD record to upload bank response.");
      return;
    }

    // Simulated file input trigger
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv, .xlsx';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        showToast('success', `Successfully uploaded ${file.name}`);
        setShowActionMenu(false);
        setShowCourierActionMenu(false);
      }
    };
    input.click();
  };

  const fetchCodOrders = useCallback(async (page: number) => {
    setIsLoading(true);
    try {
      const params: Record<string, any> = { page, limit: codRowsPerPage };
      if (isAdminView && codUserMongoId) {
        params.selectedUserId = codUserMongoId;
        params.userSearch = codUserMongoId;
        params.userId = codUserMongoId;
      }
      if (codOrderId) params.orderID = codOrderId;
      if (codAwb) params.awbNumber = codAwb;
      if (dateStart) params.startDate = toISOStart(dateStart);
      if (dateEnd) params.endDate = toISOEnd(dateEnd);
      if (selectedStatuses.length === 1) params.statusFilter = selectedStatuses[0];
      if (selectedCouriers.length > 0) params.courierProvider = selectedCouriers.join(',');
      const res = await apiClient.get('/cod/CodRemittanceOrder', { params });
      const orders = res.data.data?.orders || [];
      setCodOrdersList(orders.map(mapCodOrder));
      setCodOrdersTotal(res.data.totalPages ? res.data.totalPages * codRowsPerPage : (res.data.total || 0));
      setCodSummary({
        totalCODAmount: res.data.data?.totalCODAmount || 0,
        paidCODAmount: res.data.data?.paidCODAmount || 0,
        pendingCODAmount: res.data.data?.pendingCODAmount || 0,
      });
      if (orders.length > 0) {
        const couriers = Array.from(new Set(orders.map((o: any) => o.courierProvider).filter(Boolean))) as string[];
        setCodCourierOptions(prev => {
          const existing = prev.map((p: any) => p.value);
          const newOnes = couriers.filter(c => !existing.includes(c)).map(c => ({ label: c, value: c }));
          return [...prev, ...newOnes];
        });
      }
    } catch {
      showToast('error', 'Failed to load COD orders.');
    } finally {
      setIsLoading(false);
    }
  }, [codUserMongoId, codOrderId, codAwb, dateStart, dateEnd, selectedStatuses, selectedCouriers, isAdminView, codRowsPerPage]);

  const fetchSellerRemittance = useCallback(async (page: number) => {
    setIsLoading(true);
    try {
      const params: Record<string, any> = { page, limit: sellerRowsPerPage };
      if (isAdminView && sellerUserMongoId) params.selectedUserId = sellerUserMongoId;
      if (sellerRemittanceId) params.remittanceIdFilter = sellerRemittanceId;
      if (codDateStart) params.startDate = toISOStart(codDateStart);
      if (codDateEnd) params.endDate = toISOEnd(codDateEnd);
      if (selectedCodStatuses.length === 1) params.statusFilter = selectedCodStatuses[0];
      if (isAdminView && selectedBankFileFilter.length === 1) params.bankFileFilter = selectedBankFileFilter[0];
      const endpoint = isAdminView ? '/cod/getAdminCodRemitanceData' : '/cod/getUserCodRemittanceData';
      const res = await apiClient.get(endpoint, { params });
      setSellerRemittanceList((res.data.results || []).map(mapSellerRemittance));
      setSellerRemittanceTotal(res.data.totalPages ? res.data.totalPages * sellerRowsPerPage : (res.data.total || 0));
      if (res.data.summary) {
        setSellerSummary({
          CODToBeRemitted: res.data.summary.CODToBeRemitted || 0,
          LastCodRemmited: res.data.summary.LastCODRemitted || 0,
          TotalCODRemitted: res.data.summary.TotalCODRemitted || 0,
          TotalDeductionfromCOD: res.data.summary.TotalDeductionfromCOD || 0,
          RemittanceInitiated: res.data.summary.RemittanceInitiated || 0,
          codRecoveryDue: res.data.summary.codRecoveryDue || 0,
        });
      }
    } catch {
      showToast('error', 'Failed to load seller remittance data.');
    } finally {
      setIsLoading(false);
    }
  }, [sellerUserMongoId, sellerRemittanceId, codDateStart, codDateEnd, selectedCodStatuses, selectedBankFileFilter, isAdminView, currentUserId, sellerRowsPerPage]);

  const fetchCourierRemittance = useCallback(async (page: number) => {
    setIsLoading(true);
    try {
      const params: Record<string, any> = { page, limit: courierRowsPerPage };
      if (isAdminView && courierUserMongoId) { params.selectedUserId = courierUserMongoId; params.userSearch = courierUserMongoId; params.userId = courierUserMongoId; }
      if (courierOrderId) params.orderID = courierOrderId;
      if (courierAwb) params.awbNumber = courierAwb;
      if (courierCodDateStart) params.startDate = toISOStart(courierCodDateStart);
      if (courierCodDateEnd) params.endDate = toISOEnd(courierCodDateEnd);
      if (selectedCourierCodStatuses.length === 1) params.statusFilter = selectedCourierCodStatuses[0];
      if (selectedCourierCouriers.length > 0) params.courierProvider = selectedCourierCouriers.join(',');
      const res = await apiClient.get('/cod/courierCodRemittance', { params });
      const orders = res.data.data?.orders || [];
      setCourierRemittanceList(orders.map(mapCourierRemittance));
      setCourierRemittanceTotal(res.data.totalPages ? res.data.totalPages * courierRowsPerPage : (res.data.total || 0));
      setCourierSummary({
        totalCODAmount: res.data.data?.totalCODAmount || 0,
        paidCODAmount: res.data.data?.paidCODAmount || 0,
        pendingCODAmount: res.data.data?.pendingCODAmount || 0,
      });
      if (orders.length > 0) {
        const couriers = Array.from(new Set(orders.map((o: any) => o.courierServiceName).filter(Boolean))) as string[];
        setCourierCourierOptions(prev => {
          const existing = prev.map(p => p.value);
          const newOnes = couriers.filter(c => !existing.includes(c)).map(c => ({ label: c, value: c }));
          return [...prev, ...newOnes];
        });
      }
    } catch {
      showToast('error', 'Failed to load courier remittance data.');
    } finally {
      setIsLoading(false);
    }
  }, [courierUserMongoId, courierOrderId, courierAwb, courierCodDateStart, courierCodDateEnd, selectedCourierCodStatuses, selectedCourierCouriers, isAdminView, courierRowsPerPage]);

  // Tab change: reset page to 1 and fetch active tab.
  // Guard on loadingAdminTab so we don't fetch with stale isAdminView on first render.
  useEffect(() => {
    if (loadingAdminTab) return;
    setCurrentPage(1); setSellerPage(1); setCourierPage(1);
    switch (activeTab) {
      case 'All COD Orders': fetchCodOrders(1); break;
      case 'Seller COD Remittance':
      case 'COD Remittance': fetchSellerRemittance(1); break;
      case 'Courier COD Remittance': fetchCourierRemittance(1); break;
    }
  }, [activeTab, loadingAdminTab, refreshTrigger]);

  // Effects for rows per page change
  useEffect(() => {
    if (!loadingAdminTab && activeTab === 'All COD Orders') {
      setCurrentPage(1); fetchCodOrders(1);
    }
  }, [codRowsPerPage]);

  useEffect(() => {
    if (!loadingAdminTab && (activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance')) {
      setSellerPage(1); fetchSellerRemittance(1);
    }
  }, [sellerRowsPerPage]);

  useEffect(() => {
    if (!loadingAdminTab && activeTab === 'Courier COD Remittance') {
      setCourierPage(1); fetchCourierRemittance(1);
    }
  }, [courierRowsPerPage]);

  // When the browser restores this page from bfcache (e.g. clicking an AWB to
  // /admin/tracking, then pressing Back), React never remounts and stale
  // selection/data from before navigation is left showing. Clear selections
  // and refetch the active tab's data so it isn't "saved"/stale after Back.
  useEffect(() => {
    const handlePageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setSelectedOrders([]);
      setSelectedCodOrders([]);
      setSelectedCourierCodOrders([]);
      // Reset to default tab on bfcache restore
      setActiveTab('All COD Orders');
      fetchCodOrders(currentPage);
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [currentPage, fetchCodOrders]);

  // User search debounce — handled per-tab by useUserSearchFilter

  // Export data (All COD / Courier)
  const handleExportCsv = (rows: any[], filename: string) => {
    if (rows.length === 0) { showToast('error', 'Select rows to export.'); return; }
    const keys = Object.keys(rows[0]);
    const csv = [keys.join(','), ...rows.map(r => keys.map(k => csvCell(r[k])).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = filename;
    a.click();
    setShowActionMenu(false); setShowCourierActionMenu(false);
  };

  // Export Bank Template â€" calls /cod/exportBankTemplate with selected remittance IDs
  const handleExportBankTemplate = async () => {
    if (selectedCodOrders.length === 0) { showToast('error', 'Select remittances to export bank template.'); return; }
    setBankExportLoading(true);
    try {
      const params = new URLSearchParams();
      selectedCodOrders.forEach(id => params.append('selectedRemittanceIds', id));
      let res;
      try {
        res = await apiClient.get(`/cod/exportBankTemplate?${params.toString()}`);
      } catch (e: unknown) {
        // sellers whose IFSC was not found when their bank account was verified: the bank may refuse them
        type IfscSeller = { userId: string | number; name: string; ifsc: string; remittanceIds: string[] };
        const r = (e as { response?: { status?: number; data?: { code?: string; message?: string; sellersIfscNotFound?: IfscSeller[] } } })?.response;
        if (r?.status !== 409 || r.data?.code !== 'IFSC_NOT_FOUND') throw e;
        const list = r.data.sellersIfscNotFound || [];
        const lines = list.slice(0, 15).map((s) => `• ${s.name || 'Seller'} (${s.userId}) — IFSC ${s.ifsc} — remittance ${s.remittanceIds.join(', ')}`);
        if (list.length > 15) lines.push(`• …and ${list.length - 15} more`);
        const go = await appConfirm(`${r.data.message}\n\n${lines.join('\n')}`, {
          title: 'IFSC not found for some sellers',
          tone: 'warning',
          confirmText: 'Export anyway',
          cancelText: 'Go back',
        });
        if (!go) return;
        params.append('confirmIfscNotFound', '1');
        res = await apiClient.get(`/cod/exportBankTemplate?${params.toString()}`);
      }
      const rows = res.data.rows || [];
      // Negative wallets adjusted from COD, remittances kept OUT of the file (hold amount) and sellers skipped:
      // say which and why — a popup, so it is not missed like a 3-second toast.
      const leftOut: { remittanceId: string; seller: string; amount?: number; reason: string }[] = res.data.leftOut || [];
      const adjusted: { remittanceId: string; seller: string; toWallet: number; toBank: number; walletBefore: number }[] = res.data.adjusted || [];
      const userErrors: string[] = res.data.userErrors || [];
      const skippedPaid = Number(res.data.skippedPaid || 0);
      // account numbers starting with 0: Excel drops the 0 if the file is opened and re-saved / copied
      const leadingZero: { remittanceId: string; seller: string; account: string; digits: number }[] = res.data.leadingZeroAccounts || [];
      const inr = (n: number) => `₹${Number(n || 0).toFixed(2)}`;
      if (adjusted.length || rows.length) fetchSellerRemittance(sellerPage); // amounts / bank-file status changed
      if (leftOut.length || adjusted.length || userErrors.length || skippedPaid || leadingZero.length) {
        const lines = [
          ...(leadingZero.length ? [
            `⚠ ${leadingZero.length} account number(s) start with 0. Upload this file to the bank EXACTLY as downloaded — do not open and re-save it in Excel, and do not copy it into another sheet or CSV, or the 0 is lost and the bank returns the money ("incorrect account number"):`,
            ...leadingZero.slice(0, 15).map((z) => `• ${z.remittanceId} — ${z.seller}: ${z.account} (${z.digits} digits)`),
            ...(leadingZero.length > 15 ? [`• …and ${leadingZero.length - 15} more`] : []),
            '',
          ] : []),
          ...(adjusted.length ? ['Negative wallet adjusted from COD (already credited to the wallet):', ...adjusted.slice(0, 15).map((a) => `• ${a.remittanceId} — ${a.seller}: wallet was ${inr(a.walletBefore)}, ${inr(a.toWallet)} to wallet, ${a.toBank > 0 ? `${inr(a.toBank)} in the bank file` : 'nothing to the bank (fully adjusted)'}`), ...(adjusted.length > 15 ? [`• …and ${adjusted.length - 15} more`] : []), ''] : []),
          ...(leftOut.length ? [
            `NOT in the bank file: ${leftOut.length} remittance(s), total ${inr(leftOut.reduce((t, l) => t + Number(l.amount || 0), 0))}. The full list was downloaded as an Excel (skipped_remittances_….xlsx), and they show "Skipped at export" in the list:`,
            ...leftOut.slice(0, 15).map((l) => `• ${l.remittanceId} — ${l.seller}: ${inr(Number(l.amount || 0))} — ${l.reason}`),
            ...(leftOut.length > 15 ? [`• …and ${leftOut.length - 15} more (see the Excel)`] : []),
          ] : []),
          // every skipped seller is in leftOut with its remittances; this is only for an old server
          ...(!leftOut.length && userErrors.length ? ['', 'Skipped sellers:', ...userErrors.slice(0, 10).map((e) => `• ${e}`)] : []),
          ...(!leftOut.length && skippedPaid ? ['', `${skippedPaid} remittance(s) already Paid — skipped.`] : []),
        ];
        if (leftOut.length) {
          // the skipped list as its own Excel (never mixed into the bank file), so the COD team can follow each one up
          const XLSXs = await import('xlsx');
          const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
          const aoaSkip = [
            ['Remittance ID', 'Seller', 'Amount', 'Why not in the bank file', 'Bank file made with this export'],
            ...leftOut.map((l) => [String(l.remittanceId), l.seller, Math.round(Number(l.amount || 0) * 100) / 100, l.reason, res.data.batchId || 'none (nothing payable)']),
          ];
          const wsSkip = XLSXs.utils.aoa_to_sheet(aoaSkip);
          wsSkip['!cols'] = [{ wch: 16 }, { wch: 34 }, { wch: 12 }, { wch: 70 }, { wch: 30 }];
          const wbSkip = XLSXs.utils.book_new();
          XLSXs.utils.book_append_sheet(wbSkip, wsSkip, 'Skipped');
          XLSXs.writeFile(wbSkip, `skipped_remittances_${stamp}.xlsx`);
        }
        appAlert(`${rows.length ? `Bank file: ${rows.length} record(s).` : 'No bank file made — nothing payable.'}\n\n${lines.join('\n')}`, { title: rows.length ? 'Bank file created' : 'No bank file created', tone: rows.length ? 'success' : 'warning' });
      }
      if (!rows.length) { showToast(adjusted.length ? 'info' : 'error', adjusted.length ? 'Negative wallet adjusted — nothing left to pay by bank.' : 'No payable remittances to export.'); return; }
      const HEADERS = ['Debit Account Number', 'Payment mode', 'Amount', 'Beneficiary Name', 'Beneficiary Account', 'Beneficiary Bank IFSC', 'Remarks', 'Beneficiary LEI'];
      // Excel (.xlsx). Every column is written as text except Amount (a number, 2 decimals), so account
      // numbers / IFSC keep their leading zeros and never turn into 1.23E+15.
      const XLSX = await import('xlsx');
      const aoa = [HEADERS, ...rows.map((r: any) => HEADERS.map(h => {
        const v = r[h] ?? '';
        if (h === 'Amount') { const n = Number(v); return Number.isFinite(n) && String(v).trim() !== '' ? Math.round(n * 100) / 100 : String(v); }
        return String(v);
      }))];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const amountCol = HEADERS.indexOf('Amount');
      for (let i = 1; i < aoa.length; i++) {
        const cell = ws[XLSX.utils.encode_cell({ r: i, c: amountCol })];
        if (cell && cell.t === 'n') cell.z = '0.00';
      }
      ws['!cols'] = HEADERS.map(h => ({ wch: Math.max(h.length, ...aoa.slice(1).map(row => String(row[HEADERS.indexOf(h)] ?? '').length)) + 2 }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Bank Payment');
      XLSX.writeFile(wb, `bank_payment_template_${new Date().toISOString().slice(0, 10)}.xlsx`);
      showToast('success', `Bank template exported: ${rows.length} record(s)`);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to export bank template');
    } finally {
      setBankExportLoading(false); setShowActionMenu(false);
    }
  };

  // Validate + open bank response upload
  // Upload Bank Response: no selection needed, and any selection is ignored — the bank's rows are always matched
  // against every bank file of this company still waiting for the bank (one export or several, in any order).
  const handleOpenBankResponseUpload = () => {
    setShowBankResponseUpload(true);
    setShowActionMenu(false);
  };

  // Cancel Bank Export — only for a bank file that was NOT sent to the bank: its remittances can then be paid again
  const handleCancelBankExport = async () => {
    if (selectedCodOrders.length === 0) { showToast('error', 'Select the remittances whose bank export should be cancelled.'); return; }
    // A file that reached the bank must NEVER be cancelled: the bank pays it anyway, and the freed remittances
    // then get paid twice or marked Paid by hand with a wrong UTR. Typing the words makes this a deliberate act.
    const typed = await appPrompt(
      `Cancel the bank export of ${selectedCodOrders.length} remittance(s)?

Only if this bank file was NOT uploaded to the bank.
If it WAS uploaded (even if some payments failed or came back), do NOT cancel — use "Upload Bank Response" instead.

Type NOT SENT to confirm:`,
      { title: 'Cancel bank export', tone: 'danger', placeholder: 'NOT SENT', confirmText: 'Cancel export', cancelText: 'Keep it' }
    );
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== 'NOT SENT') { showToast('error', 'Not cancelled: type NOT SENT to confirm the file never went to the bank.'); return; }
    try {
      const res = await apiClient.post('/cod/cancelBankExport', { selectedRemittanceIds: selectedCodOrders, confirmNotSentToBank: true });
      showToast(res.data?.cancelled?.length ? 'success' : 'error', res.data?.message || 'Bank export cancelled');
      fetchSellerRemittance(sellerPage);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to cancel the bank export');
    } finally {
      setShowActionMenu(false);
    }
  };

  // Money not received: a Paid remittance goes back to Pending (bank returned it / marked Paid by mistake)
  const handleReopenPaid = () => {
    setShowActionMenu(false); setShowMobileSellerActionMenu(false);
    if (selectedCodOrders.length !== 1) { showToast('error', 'Select exactly one Paid remittance.'); return; }
    const row = sellerRemittanceList.find((r) => r.awb === selectedCodOrders[0]);
    if (!row) { showToast('error', 'Select the remittance again.'); return; }
    if (row.status !== 'Paid') { showToast('error', `Remittance ${row.awb} is ${row.status}, not Paid.`); return; }
    setReopenFor({ id: row.awb, seller: `${row.userName || 'Seller'} (${row.userId || '—'})` });
  };

  // Parse and submit the bank response file (.xlsx / .xls / .csv — the bank sends Excel).
  // It used to be split as CSV text, so an Excel file reached the server as garbage and every row failed.
  const handleCODUpload = async (file: File): Promise<string> => {
    const XLSX = await import('xlsx');
    let table: any[][];
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      table = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, raw: true, defval: '', blankrows: false });
    } catch {
      throw new Error('Could not read this file. Upload the bank response as .xlsx, .xls or .csv.');
    }
    // header row = first row that has Amount + Status (a bank file may start with a title line)
    const norm = (h: any) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const headerIdx = table.findIndex((r) => r.map(norm).includes('amount') && r.map(norm).includes('status'));
    if (headerIdx < 0) throw new Error('Columns "Amount" and "Status" were not found in the file. Is this the bank response file?');
    const headers = table[headerIdx].map(norm);
    const col = (...names: string[]) => headers.findIndex((h) => names.includes(h));
    const c = {
      remarks: col('remarks', 'remark', 'narration'),
      reference: col('referencenumber', 'referenceno', 'reference', 'refno'),
      utr: col('utrnumber', 'utr', 'utrno'),
      name: col('beneficiaryname'),
      account: col('beneficiaryaccount', 'beneficiaryaccountnumber', 'accountnumber'),
      amount: col('amount'),
      status: col('status'),
      reason: col('reasonoffailurereturn', 'reasonoffailure', 'reason', 'failurereason'),
    };
    if (c.remarks < 0 && c.account < 0) throw new Error('The file needs a "Remarks" or a "Beneficiary Account" column to match payments.');
    // account numbers / UTRs typed as numbers in Excel: keep every digit (no 1.1E+11)
    const text = (v: any) => (typeof v === 'number' ? (Number.isInteger(v) ? v.toFixed(0) : String(v)) : String(v ?? '')).trim();
    const cell = (r: any[], i: number) => (i < 0 ? '' : text(r[i]));
    const mappedRows = table
      .slice(headerIdx + 1)
      .filter((r) => r.some((v) => text(v) !== ''))
      .map((r) => ({
        remarks: cell(r, c.remarks),
        referenceNumber: cell(r, c.reference),
        utrNumber: cell(r, c.utr),
        beneficiaryName: cell(r, c.name),
        beneficiaryAccount: cell(r, c.account),
        amount: Number(cell(r, c.amount).replace(/[₹,\s]/g, '')) || 0,
        status: cell(r, c.status),
        reason: cell(r, c.reason),
      }));
    if (!mappedRows.length) throw new Error('The file has no payment rows under the header.');

    let data: any;
    try {
      data = (await apiClient.post('/cod/uploadBankResponse', { rows: mappedRows })).data;
    } catch (err: any) {
      throw new Error(err?.response?.data?.message || 'Failed to process bank response');
    }
    const { successCount = 0, failedCount = 0, skippedCount = 0, errorCount = 0, results = [] } = data || {};
    fetchSellerRemittance(sellerPage);
    // Row-by-row outcome as an Excel whenever a row was not paid, so every bank row can be checked (not just 3)
    if (results.some((r: any) => r.status !== 'success')) {
      const label: Record<string, string> = { success: 'Paid', failed: 'Failed at bank (can be paid again)', skipped: 'No change', error: 'NOT matched / not paid' };
      const aoaRes = [
        ['Bank row', 'Beneficiary Account', 'Amount', 'Remittance ID', 'Result', 'UTR', 'Reason'],
        ...results.map((r: any, i: number) => [i + 1, String(r.beneficiaryAccount || ''), Number(r.amount || 0), String(r.remittanceId || ''), label[r.status] || r.status, String(r.utr || ''), String(r.reason || '')]),
      ];
      const wsRes = XLSX.utils.aoa_to_sheet(aoaRes);
      wsRes['!cols'] = [{ wch: 9 }, { wch: 20 }, { wch: 12 }, { wch: 15 }, { wch: 32 }, { wch: 22 }, { wch: 80 }];
      const wbRes = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wbRes, wsRes, 'Result');
      XLSX.writeFile(wbRes, `bank_response_result_${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.xlsx`);
    }
    // why rows were not paid (wrong amount, not selected, still pending at the bank ...)
    const notes = results
      .filter((r: any) => r.status !== 'success' && r.reason)
      .slice(0, 3)
      .map((r: any) => `${r.remittanceId ? 'Remittance ' + r.remittanceId : 'Account ' + (r.beneficiaryAccount || '-')}: ${r.reason}`);
    const summary = `${successCount} paid, ${failedCount} failed at the bank (can be paid again), ${skippedCount} skipped, ${errorCount} errors`;
    // nothing paid and something went wrong: show it as an error and keep the window open
    if (successCount === 0 && errorCount > 0) throw new Error(`Nothing was marked paid (${summary}). ${notes.join(' | ')}`);
    return `Processed: ${summary}${notes.length ? ` — ${notes.join(' | ')}` : ''}`;
  };

  const handleCourierCodDownloadSample = async () => {
    const res = await apiClient.get('/cod/download-excel-courier', { responseType: 'blob' });
    const blob = new Blob([res.data], { type: String(res.headers['content-type'] ?? 'application/octet-stream') });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Courier_COD_Remittance_Sample_Format.xlsx';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const handleCourierCodUpload = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/cod/upload_courier', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    fetchCourierRemittance(courierPage);
    return res.data?.message || 'Courier COD remittance uploaded successfully!';
  };

  // Client-side global search on All COD Orders (server handles all other filters)
  const paginatedOrders = useMemo(() => {
    if (!globalSearchQuery) return codOrdersList;
    const q = globalSearchQuery.toLowerCase();
    return codOrdersList.filter(o =>
      (o.userName || '').toLowerCase().includes(q) ||
      (o.userEmail || '').toLowerCase().includes(q) ||
      (o.awb || '').toLowerCase().includes(q) ||
      (o.orderID || '').toLowerCase().includes(q)
    );
  }, [codOrdersList, globalSearchQuery]);

  // Client-side global search on Seller COD Remittance (server handles all other filters)
  const filteredSellerRemittanceList = useMemo(() => {
    if (!globalSearchQuery) return sellerRemittanceList;
    const q = globalSearchQuery.toLowerCase();
    return sellerRemittanceList.filter(o =>
      (o.userName || '').toLowerCase().includes(q) ||
      (o.userEmail || '').toLowerCase().includes(q) ||
      (o.awb || '').toLowerCase().includes(q) ||
      (o.utr || '').toLowerCase().includes(q)
    );
  }, [sellerRemittanceList, globalSearchQuery]);

  // Client-side global search on Courier COD Remittance (server handles all other filters)
  const filteredCourierRemittanceList = useMemo(() => {
    if (!globalSearchQuery) return courierRemittanceList;
    const q = globalSearchQuery.toLowerCase();
    return courierRemittanceList.filter(o =>
      (o.userName || '').toLowerCase().includes(q) ||
      (o.userEmail || '').toLowerCase().includes(q) ||
      (o.awb || '').toLowerCase().includes(q) ||
      (o.orderID || '').toLowerCase().includes(q)
    );
  }, [courierRemittanceList, globalSearchQuery]);

  const totalPages = Math.max(1, Math.ceil(codOrdersTotal / codRowsPerPage));
  const totalSellerPages = Math.max(1, Math.ceil(sellerRemittanceTotal / sellerRowsPerPage));
  const totalCourierPages = Math.max(1, Math.ceil(courierRemittanceTotal / courierRowsPerPage));

  // All COD selection â€" keyed by _id/orderID
  const toggleAll = () => setSelectedOrders(
    selectedOrders.length === paginatedOrders.length && paginatedOrders.length > 0
      ? [] : paginatedOrders.map(o => o.id)
  );
  const toggleSelect = (id: string) => setSelectedOrders(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
  );

  // Seller selection â€" keyed by remittanceId
  const toggleAllCod = () => setSelectedCodOrders(
    selectedCodOrders.length === filteredSellerRemittanceList.length && filteredSellerRemittanceList.length > 0
      ? [] : filteredSellerRemittanceList.map(o => o.awb)
  );
  const toggleSelectCod = (id: string) => setSelectedCodOrders(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
  );

  // Courier selection â€" keyed by _id/orderID
  const toggleAllCourierCod = () => setSelectedCourierCodOrders(
    selectedCourierCodOrders.length === filteredCourierRemittanceList.length && filteredCourierRemittanceList.length > 0
      ? [] : filteredCourierRemittanceList.map(o => o.id)
  );
  const toggleSelectCourierCod = (id: string) => setSelectedCourierCodOrders(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
  );

  const handleApplyFilters = () => { setCurrentPage(1); fetchCodOrders(1); };

  const clearCodOrderFilters = () => {
    setCodOrderId(''); setCodAwb(''); setSelectedStatuses([]); setSelectedCouriers([]);
    setDateStart(defStart); setDateEnd(defEnd);
    if (isAdminView) { clearCodUserFilter(); }
    setCurrentPage(1);
    setRefreshTrigger(t => t + 1);
  };
  const hasCodOrderFilters = !!(codOrderId || codAwb || selectedStatuses.length || selectedCouriers.length || (dateStart && dateEnd && !(dateStart === defStart && dateEnd === defEnd)) || (isAdminView && codUserMongoId));
  const hasCodOrderFiltersUi = useFilterApplyState(JSON.stringify([codOrderId, codAwb, selectedStatuses, selectedCouriers, dateStart, dateEnd, codUserMongoId]), !!hasCodOrderFilters);

  const clearSellerRemittanceFilters = () => {
    setSellerRemittanceId(''); setSelectedCodStatuses([]); setSelectedBankFileFilter([]); setCodDateStart(defStart); setCodDateEnd(defEnd);
    if (isAdminView) { clearSellerUserFilter(); }
    setSellerPage(1);
    setRefreshTrigger(t => t + 1);
  };
  const hasSellerRemittanceFilters = !!(sellerRemittanceId || selectedCodStatuses.length || selectedBankFileFilter.length || (codDateStart && codDateEnd && !(codDateStart === defStart && codDateEnd === defEnd)) || (isAdminView && sellerUserMongoId));
  const hasSellerRemittanceFiltersUi = useFilterApplyState(JSON.stringify([sellerRemittanceId, selectedCodStatuses, selectedBankFileFilter, codDateStart, codDateEnd, sellerUserMongoId]), !!hasSellerRemittanceFilters);

  const clearCourierRemittanceFilters = () => {
    setCourierOrderId(''); setCourierAwb(''); setSelectedCourierCodStatuses([]); setSelectedCourierCouriers([]);
    setCourierCodDateStart(defStart); setCourierCodDateEnd(defEnd);
    if (isAdminView) { clearCourierUserFilter(); }
    setCourierPage(1);
    setRefreshTrigger(t => t + 1);
  };
  const hasCourierRemittanceFilters = !!(courierOrderId || courierAwb || selectedCourierCodStatuses.length || selectedCourierCouriers.length || (courierCodDateStart && courierCodDateEnd && !(courierCodDateStart === defStart && courierCodDateEnd === defEnd)) || (isAdminView && courierUserMongoId));
  const hasCourierRemittanceFiltersUi = useFilterApplyState(JSON.stringify([courierOrderId, courierAwb, selectedCourierCodStatuses, selectedCourierCouriers, courierCodDateStart, courierCodDateEnd, courierUserMongoId]), !!hasCourierRemittanceFilters);



  const handleTransferCOD = async (type: 'seller' | 'courier') => {
    const ids = type === 'seller' ? selectedCodOrders : selectedCourierCodOrders;
    if (ids.length === 0) {
      showToast('error', `Select at least one record to transfer COD.`);
      return;
    }
    try {
      const res = await apiClient.post('/cod/validateCODTransfer', { remittanceIds: ids });
      const userId = res.data.userId;
      setTransferUserId(userId);
      setTransferIds(ids);
      setShowTransferModal(true);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Error validating COD transfer');
    }
  };

  // Open remittance detail modal (Seller tab)
  const openRemittanceDetail = async (remittanceId: string) => {
    setRemittanceDetailId(remittanceId);
    setRemittanceDetail(null);
    setRemittanceDetailLoading(true);
    try {
      const res = await apiClient.get(`/cod/sellerremittanceTransactionData/${remittanceId}`);
      if (res.data.success) setRemittanceDetail(res.data.data);
    } catch {
      showToast('error', 'Failed to load remittance details.');
    } finally {
      setRemittanceDetailLoading(false);
    }
  };

  // â"€â"€ Shared table body cells â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
  const LoadingRow = ({ cols }: { cols: number }) => (
    <tr>
      <td colSpan={cols} className="p-12 text-center">
        <div className="w-8 h-8 border-2 border-[#00A86B] border-t-transparent rounded-full animate-spin mx-auto" />
        <div className="text-[12px] text-[#64748B] mt-2">Loading...</div>
      </td>
    </tr>
  );
  const EmptyRow = ({ cols, msg }: { cols: number; msg: string }) => (
    <tr><td colSpan={cols}><EmptyState title={msg} /></td></tr>
  );

  const thBase = 'py-2 px-4 whitespace-nowrap text-xs leading-[18px] font-medium text-[#64748B] uppercase tracking-wider';

  return (
    <AdminLayout>
      <div className={`qp-jakarta flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-white ${!isAdminView ? 'overflow-hidden' : ''}`}>

        {/* Mobile Search Bar — search + filter + action consolidated */}
        <div className="md:hidden px-3 py-2.5 border-b border-[#E2E8F0] flex items-center gap-2">
          {isAdminView && (activeTab === 'All COD Orders' || activeTab === 'COD Remittance') ? (
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                placeholder="Search by name, email, or contact"
                value={activeTab === 'All COD Orders' ? codUserQuery : courierUserQuery}
                onChange={(e) => (activeTab === 'All COD Orders' ? onCodUserQueryChange(e.target.value) : onCourierUserQueryChange(e.target.value))}
                className="w-full h-9 pl-9 pr-8 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 transition-all"
              />
              {(activeTab === 'All COD Orders' ? codUserMongoId : courierUserMongoId) && (
                <button
                  onClick={() => (activeTab === 'All COD Orders' ? clearCodUserFilter() : clearCourierUserFilter())}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-red-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              {(activeTab === 'All COD Orders' ? codUserSuggestions : courierUserSuggestions).length > 0 &&
                !(activeTab === 'All COD Orders' ? codUserMongoId : courierUserMongoId) && (
                <div className="absolute left-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-50 w-full max-h-52 overflow-y-auto py-1">
                  {(activeTab === 'All COD Orders' ? codUserSuggestions : courierUserSuggestions).map((u: any) => (
                    <button key={u._id} type="button"
                      onClick={() => (activeTab === 'All COD Orders' ? selectCodUserSuggestion(u) : selectCourierUserSuggestion(u))}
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
                placeholder={
                  activeTab === 'All COD Orders' ? 'Search by AWB...' :
                  (activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') ? 'Search by remittance ID...' :
                  'Search by AWB, Order ID...'
                }
                value={
                  activeTab === 'All COD Orders' ? codAwb :
                  (activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') ? sellerRemittanceId :
                  courierAwb
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (activeTab === 'All COD Orders') setCodAwb(val);
                  else if (activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') setSellerRemittanceId(val);
                  else setCourierAwb(val);
                }}
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 transition-all"
              />
            </div>
          )}
          {/* Filter icon */}
          <button
            onClick={() => {
              if (activeTab === 'All COD Orders') setIsMobileFiltersOpen(true);
              else if (activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') setIsMobileSellerFiltersOpen(true);
              else setIsMobileCourierFiltersOpen(true);
            }}
            className="w-9 h-9 rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569] bg-white shrink-0"
          >
            <Filter className="w-4 h-4" />
          </button>
          {/* Bank Holidays — admin view, every tab: days with no COD remittance (Sundays, 2nd/4th Saturdays and the
              fixed national days are built in; festivals are added here each year) */}
          {isAdminView && (
            <button
              type="button"
              onClick={() => setShowBankHolidays(true)}
              title="Bank Holidays — no COD remittance on these days"
              aria-label="Bank Holidays"
              className="h-9 px-2.5 sm:px-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 flex items-center gap-1.5 text-[12.5px] font-semibold shrink-0 transition-colors"
            >
              <CalendarOff className="w-4 h-4" />
              <span className="hidden sm:inline whitespace-nowrap">Bank Holidays</span>
            </button>
          )}
          {/* Early COD button — user view only */}
          {!isAdminView && (
            <button
              onClick={() => navigate('/user/seller-remittance/early-cod')}
              className="w-9 h-9 rounded-xl bg-[#00A86B] flex items-center justify-center text-white hover:bg-[#008F5C] transition-colors shrink-0"
            >
              <Banknote className="w-4 h-4" />
            </button>
          )}
          {/* Action icon + per-tab dropdowns */}
          <div className="relative action-dropdown-container shrink-0">
            <button
              onClick={() => {
                if (activeTab === 'All COD Orders') setShowAllCodActionMenu(v => !v);
                else if (activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') setShowMobileSellerActionMenu(v => !v);
                else setShowMobileCourierActionMenu(v => !v);
              }}
              className="w-9 h-9 rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569] bg-white relative"
            >
              <MoreVertical className="w-4 h-4" />
              {(() => {
                const count = activeTab === 'All COD Orders' ? selectedOrders.length :
                  (activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') ? selectedCodOrders.length :
                  selectedCourierCodOrders.length;
                return count > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full bg-[#00A86B] text-white text-[9px] font-bold flex items-center justify-center px-0.5">
                    {count}
                  </span>
                ) : null;
              })()}
            </button>
            {/* All COD Orders action menu */}
            {activeTab === 'All COD Orders' && showAllCodActionMenu && (
              <div className="absolute right-0 top-full mt-2 w-[200px] bg-white rounded-xl shadow-[0_8px_28px_-6px_rgba(0,0,0,0.15)] border border-[#E2E8F0] py-1.5 z-[200]">
                <button onClick={() => { handleExportBankTemplate(); setShowAllCodActionMenu(false); }} disabled={bankExportLoading} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2 disabled:opacity-60">
                  <Banknote className="w-4 h-4 text-[#00A86B]" />{bankExportLoading ? 'Generating…' : 'Early COD'}
                </button>
                <button onClick={() => { handleOpenBankResponseUpload(); setShowAllCodActionMenu(false); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2">
                  <Upload className="w-4 h-4 text-orange-500" />Upload Bank Response
                </button>
                <button onClick={() => { handleCancelBankExport(); setShowAllCodActionMenu(false); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-red-500" />Cancel Bank Export
                </button>
                <div className="h-px bg-[#E2E8F0] my-1" />
                <button
                  onClick={() => { if (selectedOrders.length === 0) { showToast('error', 'Select rows to export.'); return; } const rows = codOrdersList.filter(o => selectedOrders.includes(o.id)); handleExportCsv(rows, 'cod_orders.csv'); setShowAllCodActionMenu(false); }}
                  disabled={selectedOrders.length === 0}
                  className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4 text-[#00A86B]" />Export Data
                </button>
              </div>
            )}
            {/* Seller action menu */}
            {(activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') && showMobileSellerActionMenu && (
              <div className="absolute right-0 top-full mt-2 w-[200px] bg-white rounded-xl shadow-[0_8px_28px_-6px_rgba(0,0,0,0.15)] border border-[#E2E8F0] py-1.5 z-[200]">
                <button onClick={() => { const rows = sellerRemittanceList.filter(r => selectedCodOrders.includes(r.awb)); handleExportCsv(rows, 'seller_remittances.csv'); setShowMobileSellerActionMenu(false); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2"><Download className="w-4 h-4 text-[#00A86B]" />Export Data</button>
                {isAdminView && <button onClick={() => { handleExportBankTemplate(); setShowMobileSellerActionMenu(false); }} disabled={bankExportLoading} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2 disabled:opacity-60"><FileText className="w-4 h-4 text-blue-500" />{bankExportLoading ? 'Generating…' : 'Export Bank Template'}</button>}
                {isAdminView && <button onClick={() => { handleOpenBankResponseUpload(); setShowMobileSellerActionMenu(false); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2"><Upload className="w-4 h-4 text-orange-500" />Upload Bank Response</button>}
                {isAdminView && <button onClick={() => { handleCancelBankExport(); setShowMobileSellerActionMenu(false); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2"><XCircle className="w-4 h-4 text-red-500" />Cancel Bank Export</button>}
                {isAdminView && <button onClick={handleReopenPaid} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2"><RotateCcw className="w-4 h-4 text-red-500" />Money Not Received</button>}
                <div className="border-t border-[#E2E8F0] my-1" />
                {isAdminView && <button onClick={() => { setShowMobileSellerActionMenu(false); setShowBankHolidays(true); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2"><CalendarOff className="w-4 h-4 text-amber-500" />Bank Holidays</button>}
                {isAdminView && <button onClick={() => { setShowMobileSellerActionMenu(false); handleTransferCOD('seller'); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#00A86B] hover:bg-[#F0FDF4] flex items-center gap-2"><Send className="w-4 h-4" />Transfer COD</button>}              </div>
            )}
            {/* Courier action menu */}
            {activeTab === 'Courier COD Remittance' && showMobileCourierActionMenu && (
              <div className="absolute right-0 top-full mt-2 w-[190px] bg-white rounded-xl shadow-[0_8px_28px_-6px_rgba(0,0,0,0.15)] border border-[#E2E8F0] py-1.5 z-[200]">
                <button onClick={() => { const rows = courierRemittanceList.filter(r => selectedCourierCodOrders.includes(r.id)); handleExportCsv(rows, 'courier_cod.csv'); setShowMobileCourierActionMenu(false); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2"><Download className="w-4 h-4 text-[#00A86B]" />Export Data</button>
                <button onClick={() => { setShowCourierUpload(true); setShowMobileCourierActionMenu(false); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2"><Upload className="w-4 h-4 text-orange-500" />Upload Courier COD</button>
              </div>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="bg-white relative z-50 shrink-0">
          <div className={`flex justify-between items-center px-4 md:px-6 py-2 border-b border-[#E2E8F0]${!isAdminView ? ' hidden md:flex' : ''}`}>
            <div className="flex items-center gap-4 min-w-0">
            {/* Page title — desktop, on the same line as the tabs / Early COD */}
            <h1 className="hidden md:block text-[20px] leading-[28px] font-extrabold tracking-[-0.02em] text-[#0F172A] whitespace-nowrap shrink-0">COD Remittance</h1>
            <span className="hidden md:block w-px h-6 bg-[#E2E8F0] shrink-0" />
            <div className="flex gap-1 items-center bg-[#F7FEFC] rounded-full p-1.5 min-w-0">
              <div className="flex gap-1 items-center overflow-x-auto no-scrollbar flex-1 min-w-0">
                {(isAdminView ? MAIN_TABS : MAIN_TABS.filter(t => t.name === 'All COD Orders')).map(tab => (
                  <button
                    key={tab.name}
                    onClick={() => handleTabChange(tab.name)}
                    ref={(el) => { if (el && activeTab === tab.name) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
                    className={`relative px-4 py-2 text-[14px] md:text-[13px] font-semibold md:font-bold transition-colors whitespace-nowrap rounded-full flex items-center gap-1.5 cursor-pointer ${
                      activeTab === tab.name ? 'text-[#00A86B] underline underline-offset-4 decoration-2' : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.name}
                  </button>
                ))}
              </div>
              {isAdminView && <ChevronRight className="md:hidden w-4 h-4 text-[#94A3B8] shrink-0" />}
            </div>
            </div>
            <div className="hidden md:flex items-center gap-3 shrink-0 ml-4">
              {/* Bank Holidays — admin, every tab (the desktop page had no way in before; the mobile toolbar has its own) */}
              {isAdminView && (
                <button
                  type="button"
                  onClick={() => setShowBankHolidays(true)}
                  title="Bank Holidays — no COD remittance on these days"
                  className="px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-[12px] font-semibold hover:bg-amber-100 transition-colors whitespace-nowrap flex items-center gap-1.5"
                >
                  <CalendarOff className="w-3.5 h-3.5" />
                  Bank Holidays
                </button>
              )}
              {!isAdminView && (
                <button
                  onClick={() => navigate('/user/seller-remittance/early-cod')}
                  className="px-3 py-1.5 rounded-lg bg-[#00A86B] text-white text-[12px] font-semibold hover:bg-[#008F5C] transition-colors whitespace-nowrap"
                >
                  Early COD
                </button>
              )}
              <button onClick={handleRefresh} className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC]">
                <RefreshCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {(activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') && (
            <>
              <div className="hidden md:flex p-4 border-b border-[#E2E8F0] bg-[#F8FAFC]/30 flex-nowrap overflow-x-auto gap-4 no-scrollbar">
                <div className="flex-1 min-w-[200px] bg-[#F0F9FF] rounded-xl p-3 border border-[#E0F2FE] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#DBEAFE] flex items-center justify-center shrink-0"><Wallet className="w-4 h-4 text-[#3B82F6]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(sellerSummary.CODToBeRemitted)}</div><div className="text-[10px] font-semibold text-[#64748B]">COD To Be Remitted</div></div>
                </div>
                <div className="flex-1 min-w-[200px] bg-[#FAF5FF] rounded-xl p-3 border border-[#F3E8FF] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#F3E8FF] flex items-center justify-center shrink-0"><Send className="w-4 h-4 text-[#A855F7]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(sellerSummary.LastCodRemmited)}</div><div className="text-[10px] font-semibold text-[#64748B]">Last COD Remitted</div></div>
                </div>
                <div className="flex-1 min-w-[200px] bg-[#F0FDFA] rounded-xl p-3 border border-[#CCFBF1] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#CCFBF1] flex items-center justify-center shrink-0"><Banknote className="w-4 h-4 text-[#14B8A6]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(sellerSummary.TotalCODRemitted)}</div><div className="text-[10px] font-semibold text-[#64748B]">Total COD Remitted</div></div>
                </div>
                <div className="flex-1 min-w-[200px] bg-[#FEFCE8] rounded-xl p-3 border border-[#FEF08A] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#FEF08A] flex items-center justify-center shrink-0"><MinusCircle className="w-4 h-4 text-[#EAB308]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(sellerSummary.TotalDeductionfromCOD)}</div><div className="text-[10px] font-semibold text-[#64748B]">Total Deduction</div></div>
                </div>
                <div className="flex-1 min-w-[200px] bg-[#F8F5FF] rounded-xl p-3 border border-[#F3EFFF] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#EADDFF] flex items-center justify-center shrink-0"><Clock className="w-4 h-4 text-[#8B5CF6]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(sellerSummary.RemittanceInitiated)}</div><div className="text-[10px] font-semibold text-[#64748B]">Remittance Initiated</div></div>
                </div>
              </div>

              {/* Mobile Stat Cards */}
              <div className="md:hidden border-b border-[#E2E8F0] bg-white">
                <button onClick={() => setShowMobileSellerStats(v => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-[13px] font-bold text-[#0F172A]">
                  Summary
                  <ChevronDown className={`w-4 h-4 text-[#64748B] transition-transform ${showMobileSellerStats ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {showMobileSellerStats && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }} className="overflow-hidden">
                      <div className="grid grid-cols-3 gap-2 px-3 pb-3">
                        <div className="bg-[#F0F9FF] rounded-xl p-2 border border-[#E0F2FE] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#DBEAFE] flex items-center justify-center shrink-0"><Wallet className="w-3.5 h-3.5 text-[#3B82F6]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(sellerSummary.CODToBeRemitted)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">COD To Be Remitted</div>
                          </div>
                        </div>
                        <div className="bg-[#FAF5FF] rounded-xl p-2 border border-[#F3E8FF] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#F3E8FF] flex items-center justify-center shrink-0"><Send className="w-3.5 h-3.5 text-[#A855F7]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(sellerSummary.LastCodRemmited)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Last COD Remitted</div>
                          </div>
                        </div>
                        <div className="bg-[#F0FDFA] rounded-xl p-2 border border-[#CCFBF1] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#CCFBF1] flex items-center justify-center shrink-0"><Banknote className="w-3.5 h-3.5 text-[#14B8A6]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(sellerSummary.TotalCODRemitted)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Total COD Remitted</div>
                          </div>
                        </div>
                        <div className="bg-[#FEFCE8] rounded-xl p-2 border border-[#FEF08A] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#FEF08A] flex items-center justify-center shrink-0"><MinusCircle className="w-3.5 h-3.5 text-[#EAB308]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(sellerSummary.TotalDeductionfromCOD)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Total Deduction</div>
                          </div>
                        </div>
                        <div className="bg-[#F8F5FF] rounded-xl p-2 border border-[#F3EFFF] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#EADDFF] flex items-center justify-center shrink-0"><Clock className="w-3.5 h-3.5 text-[#8B5CF6]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(sellerSummary.RemittanceInitiated)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Remittance Initiated</div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* COD paid for orders returned after delivery, still to be recovered */}
              {Number(sellerSummary.codRecoveryDue) > 0 && (
                <div className="px-4 py-2 border-b border-[#E2E8F0]">
                  <CodRecoveryBanner amount={sellerSummary.codRecoveryDue} onView={() => setShowCodReversals(true)} />
                </div>
              )}
            </>
          )}
          {activeTab === 'Courier COD Remittance' && (
            <>
              <div className="hidden md:flex p-4 border-b border-[#E2E8F0] bg-[#F8FAFC]/30 flex-nowrap overflow-x-auto gap-4 no-scrollbar">
                <div className="flex-1 min-w-[200px] bg-[#F0F9FF] rounded-xl p-3 border border-[#E0F2FE] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#DBEAFE] flex items-center justify-center shrink-0"><Banknote className="w-4 h-4 text-[#3B82F6]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(courierSummary.totalCODAmount)}</div><div className="text-[10px] font-semibold text-[#64748B]">Total Courier COD</div></div>
                </div>
                <div className="flex-1 min-w-[200px] bg-[#FEFCE8] rounded-xl p-3 border border-[#FEF08A] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#FEF08A] flex items-center justify-center shrink-0"><MinusCircle className="w-4 h-4 text-[#EAB308]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(courierSummary.paidCODAmount)}</div><div className="text-[10px] font-semibold text-[#64748B]">Paid COD Amount</div></div>
                </div>
                <div className="flex-1 min-w-[200px] bg-[#FAF5FF] rounded-xl p-3 border border-[#F3E8FF] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#F3E8FF] flex items-center justify-center shrink-0"><Send className="w-4 h-4 text-[#A855F7]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(courierSummary.pendingCODAmount)}</div><div className="text-[10px] font-semibold text-[#64748B]">Pending COD Amount</div></div>
                </div>
              </div>

              {/* Mobile Stat Cards */}
              <div className="md:hidden border-b border-[#E2E8F0] bg-white">
                <button onClick={() => setShowMobileCourierStats(v => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-[13px] font-bold text-[#0F172A]">
                  Summary
                  <ChevronDown className={`w-4 h-4 text-[#64748B] transition-transform ${showMobileCourierStats ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {showMobileCourierStats && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }} className="overflow-hidden">
                      <div className="grid grid-cols-3 gap-2 px-3 pb-3">
                        <div className="bg-[#F0F9FF] rounded-xl p-2 border border-[#E0F2FE] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#DBEAFE] flex items-center justify-center shrink-0"><Banknote className="w-3.5 h-3.5 text-[#3B82F6]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(courierSummary.totalCODAmount)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Total Courier COD</div>
                          </div>
                        </div>
                        <div className="bg-[#FEFCE8] rounded-xl p-2 border border-[#FEF08A] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#FEF08A] flex items-center justify-center shrink-0"><MinusCircle className="w-3.5 h-3.5 text-[#EAB308]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(courierSummary.paidCODAmount)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Paid COD Amount</div>
                          </div>
                        </div>
                        <div className="bg-[#FAF5FF] rounded-xl p-2 border border-[#F3E8FF] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#F3E8FF] flex items-center justify-center shrink-0"><Send className="w-3.5 h-3.5 text-[#A855F7]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(courierSummary.pendingCODAmount)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Pending COD Amount</div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          )}
          {activeTab === 'All COD Orders' && (
            <>
              <div className="hidden md:flex p-4 border-b border-[#E2E8F0] bg-[#F8FAFC]/30 flex-nowrap overflow-x-auto gap-4 no-scrollbar">
                <div className="flex-1 min-w-[200px] bg-[#F0F9FF] rounded-xl p-3 border border-[#E0F2FE] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#DBEAFE] flex items-center justify-center shrink-0"><Banknote className="w-4 h-4 text-[#3B82F6]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(codSummary.totalCODAmount)}</div><div className="text-[10px] font-semibold text-[#64748B]">Total COD Amount</div></div>
                </div>
                <div className="flex-1 min-w-[200px] bg-[#F0FDFA] rounded-xl p-3 border border-[#CCFBF1] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#CCFBF1] flex items-center justify-center shrink-0"><Check className="w-4 h-4 text-[#14B8A6]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(codSummary.paidCODAmount)}</div><div className="text-[10px] font-semibold text-[#64748B]">Paid COD Amount</div></div>
                </div>
                <div className="flex-1 min-w-[200px] bg-[#FEFCE8] rounded-xl p-3 border border-[#FEF08A] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#FEF08A] flex items-center justify-center shrink-0"><Clock className="w-4 h-4 text-[#EAB308]" /></div>
                  <div><div className="text-[14px] font-bold text-[#0F172A]">{fmtCurrency(codSummary.pendingCODAmount)}</div><div className="text-[10px] font-semibold text-[#64748B]">Pending COD Amount</div></div>
                </div>
              </div>

              {/* Mobile Stat Cards */}
              <div className="md:hidden border-b border-[#E2E8F0] bg-white">
                <button onClick={() => setShowMobileCodStats(v => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-[13px] font-bold text-[#0F172A]">
                  Summary
                  <ChevronDown className={`w-4 h-4 text-[#64748B] transition-transform ${showMobileCodStats ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {showMobileCodStats && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }} className="overflow-hidden">
                      <div className="grid grid-cols-3 gap-2 px-3 pb-3">
                        <div className="bg-[#F0F9FF] rounded-xl p-2 border border-[#E0F2FE] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#DBEAFE] flex items-center justify-center shrink-0"><Banknote className="w-3.5 h-3.5 text-[#3B82F6]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(codSummary.totalCODAmount)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Total COD Remitted</div>
                          </div>
                        </div>
                        <div className="bg-[#FEFCE8] rounded-xl p-2 border border-[#FEF08A] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#FEF08A] flex items-center justify-center shrink-0"><Check className="w-3.5 h-3.5 text-[#EAB308]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(codSummary.paidCODAmount)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Paid COD Amount</div>
                          </div>
                        </div>
                        <div className="bg-[#FAF5FF] rounded-xl p-2 border border-[#F3E8FF] flex flex-col items-center text-center gap-1">
                          <div className="w-7 h-7 rounded-full bg-[#F3E8FF] flex items-center justify-center shrink-0"><Clock className="w-3.5 h-3.5 text-[#A855F7]" /></div>
                          <div className="min-w-0 w-full">
                            <div className="text-[12px] font-bold text-[#0F172A] truncate">{fmtCurrency(codSummary.pendingCODAmount)}</div>
                            <div className="text-[9px] font-semibold text-[#64748B] leading-tight truncate">Pending COD Amount</div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          )}
        </div>

      {/* â"€â"€ Table Section â"€â"€ */}
      <div className="bg-white flex flex-col flex-1 min-h-0 overflow-hidden border-t border-[#E2E8F0] relative">
        {isLoading && <TableLoader />}

        {/* All COD Orders Tab */}
        {activeTab === 'All COD Orders' && (
          <>
            {/* Filter Bar — desktop only */}
            <div className="hidden md:flex py-3 px-6 border-b border-[#CBD5F5] flex-wrap items-center gap-3 bg-[#F8FAFC]/50 shrink-0">
              {isAdminView && (
                <div className="relative shrink-0">
                  <div className="relative">
                    <input type="text" placeholder="Search user..." value={codUserQuery}
                      onChange={e => onCodUserQueryChange(e.target.value)}
                      className="glass-search-input w-[160px]" style={{ paddingLeft: '2rem', paddingRight: '2rem' }} />
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    {codUserMongoId && <CheckCircle2 className="w-3.5 h-3.5 text-[#00A86B] absolute right-2.5 top-1/2 -translate-y-1/2" />}
                  </div>
                  {codUserSuggestions.length > 0 && !codUserMongoId && (
                    <div className="absolute left-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-50 w-64 max-h-52 overflow-y-auto py-1">
                      {codUserSuggestions.map((u: any) => (
                        <button key={u._id} type="button" onClick={() => selectCodUserSuggestion(u)}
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
              <input type="text" placeholder="Order ID" value={codOrderId} onChange={e => setCodOrderId(e.target.value)}
                className="glass-search-input w-[120px] shrink-0" />
              <input type="text" placeholder="AWB Number" value={codAwb} onChange={e => setCodAwb(e.target.value)}
                className="glass-search-input w-[130px] shrink-0" />
              <GlassDropdown label="Status" options={STATUS_OPTIONS} selected={selectedStatuses} onChange={setSelectedStatuses} placeholder="Status..." icon={<CheckCircle2 className="w-3.5 h-3.5" />} />
              <GlassDropdown label="Courier" options={codCourierOptions} selected={selectedCouriers} onChange={setSelectedCouriers} placeholder="Courier..." icon={<Truck className="w-3.5 h-3.5" />} />
              <GlassDateFilter startDate={dateStart} endDate={dateEnd} onDateChange={onDateChange} defaultStart={defStart} defaultEnd={defEnd} />
              {/* Seller side: "Apply Filters" while changes are pending, then "Clear All" once applied */}
              {(isAdminView || hasCodOrderFiltersUi.showApply) && (
                <button onClick={() => { (() => { setCurrentPage(1); fetchCodOrders(1); })(); hasCodOrderFiltersUi.markApplied(); }}
                  className="py-2 px-4 shrink-0 rounded-[32px] bg-[#009D64] border border-[#009D64] text-white text-xs font-medium leading-[18px] hover:bg-[#008a57] transition-colors cursor-pointer">Apply Filters</button>
              )}
              {(isAdminView ? hasCodOrderFilters : hasCodOrderFiltersUi.showClear) && (
                <button onClick={clearCodOrderFilters}
                  className="py-2 px-4 shrink-0 rounded-[32px] border border-red-200 text-red-500 text-xs font-medium leading-[18px] hover:bg-red-50 transition-colors cursor-pointer">
                  Clear All
                </button>
              )}
              <div className="ml-auto flex items-center gap-2 shrink-0">
                <button onClick={() => { if (selectedOrders.length === 0) { showToast('error', 'Select rows to export.'); return; } const rows = codOrdersList.filter(o => selectedOrders.includes(o.id)); handleExportCsv(rows, 'cod_orders.csv'); }}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${selectedOrders.length > 0 ? 'border-[#00A86B] text-[#00A86B] hover:bg-[#00A86B]/5' : 'border-[#E2E8F0] text-[#CBD5E1] cursor-not-allowed'}`}>
                  <Download className="w-4 h-4" />
                </button>
              </div>
            </div>
            {selectedOrders.length > 0 && (
              <div className="hidden md:flex px-4 py-2 bg-emerald-50 border-b border-emerald-100 items-center gap-3 shrink-0">
                <span className="text-xs font-bold text-emerald-700">{selectedOrders.length} selected</span>
                <button onClick={() => setSelectedOrders([])} className="text-xs text-[#64748B] hover:text-red-500">Clear</button>
              </div>
            )}
            <div className="hidden md:block flex-1 overflow-y-auto overflow-x-auto no-scrollbar">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead className="sticky top-0 z-30 bg-[#E6F9F2] shadow-sm">
                  <tr className="border border-[#B9EFDB]">
                    <th className="py-2 px-4 w-10 rounded-l-lg">
                      <input type="checkbox" checked={selectedOrders.length === paginatedOrders.length && paginatedOrders.length > 0} onChange={toggleAll} className="rounded accent-[#00A86B] w-3.5 h-3.5" />
                    </th>
                    {isAdminView && <th className={thBase}><User className="w-3.5 h-3.5 inline mr-1" />User Details</th>}
                    <th className={thBase}><FileText className="w-3.5 h-3.5 inline mr-1" />Order Details</th>
                    <th className={thBase}><Truck className="w-3.5 h-3.5 inline mr-1" />Shipping Details</th>
                    <th className={thBase}><Banknote className="w-3.5 h-3.5 inline mr-1" />COD Amount</th>
                    <th className={`${thBase} rounded-r-lg`}><Check className="w-3.5 h-3.5 inline mr-1" />Status</th>
                  </tr>
                </thead>
                <tbody className="text-[11px] text-[#475569]">
                  {paginatedOrders.length === 0 ? (
                    <EmptyRow cols={isAdminView ? 6 : 5} msg="No COD orders found" />
                  ) : paginatedOrders.map((order, idx) => (
                    <tr key={order.id} className={`border-b border-[#E2E8F0] transition-colors ${idx % 2 === 0 ? 'bg-white' : 'bg-[#E6EDF7]/20'}`}>
                      <td className="p-4">
                        <input type="checkbox" checked={selectedOrders.includes(order.id)} onChange={() => toggleSelect(order.id)} className="rounded accent-[#00A86B] w-3.5 h-3.5" />
                      </td>
                      {isAdminView && (
                        <td className="p-4">
                          <div className="text-[11px] font-semibold text-[#00A86B]">{order.userId}</div>
                          <TruncatedText text={order.userName} maxLength={20} className="text-sm font-semibold text-[#0F172A] mt-0.5 max-w-[160px]" />
                          <TruncatedText text={order.userEmail} maxLength={25} className="text-xs font-normal text-[#94A3B8] max-w-[180px]" />
                        </td>
                      )}
                      <td className="p-4">
                        {order.orderID ? renderCopyable(order.orderID, 'Order ID', "text-xs font-semibold text-[#00A86B] cursor-pointer", () => navigate(`${isAdminView ? '/admin' : '/user'}/order-tracking?id=${order.orderID}`)) : <div className="text-xs font-semibold text-[#00A86B]">—</div>}
                      </td>
                      <td className="p-4">
                        <div className="text-xs font-semibold text-[#00A86B]">{order.courier}</div>
                        <div className="text-xs font-normal text-[#94A3B8] mt-0.5">Delivered On : {withOrdinalSuffix(order.date)}</div>
                        <div className="mt-0.5">
                          {order.awb ? renderCopyable(order.awb, 'AWB', "text-xs font-semibold text-[#00A86B] hover:underline cursor-pointer", () => navigate(`${isAdminView ? '/admin' : '/user'}/tracking?awb=${order.awb}`)) : <div className="text-xs font-semibold text-[#00A86B]">—</div>}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-normal text-[#0F172A] text-xs">{fmtCurrency(order.codAmount)}</div>
                      </td>
                      <td className="p-4">
                        <span className={getStatusBadgeClass(order.status)}>{order.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <DesktopPagination
              page={currentPage}
              setPage={setCurrentPage}
              totalPages={totalPages}
              rowsPerPage={codRowsPerPage}
              setRowsPerPage={setCodRowsPerPage}
              startIndex={Math.min((currentPage - 1) * codRowsPerPage + 1, codOrdersTotal)}
              endIndex={Math.min(currentPage * codRowsPerPage, codOrdersTotal)}
              totalItems={codOrdersTotal}
            />

            {/* Mobile Card Layout */}
            <div className="md:hidden flex flex-col flex-1 min-h-0 bg-[#F8FAFC]">
              <div className="flex-1 overflow-y-auto">
                {paginatedOrders.length === 0 ? (
                  <EmptyState title="No COD orders found" />
                ) : (
                  <div className="p-2 space-y-2">
                    {paginatedOrders.map((order) => {
                      const accent = order.status === 'Paid' ? '#00A86B' : '#F59E0B';
                      return (
                        <div key={order.id} className="relative bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                          {/* Ribbon Tag */}
                          <StatusRibbon label={order.status} color={accent} />
                          <div className="absolute top-1.5 right-2">
                            <input type="checkbox" checked={selectedOrders.includes(order.id)} onChange={() => toggleSelect(order.id)} className="rounded border-gray-300 accent-[#00A86B] w-4 h-4" />
                          </div>

                          <div className="pt-7 px-3 pb-3">
                            {/* User Details Row */}
                            {isAdminView && (
                              <div className="flex items-center justify-between mb-2 gap-2">
                                <span className="text-[#64748B] font-medium text-[12px]">User Details</span>
                                <span className="text-[12px] inline-flex items-baseline gap-1 max-w-[190px] justify-end text-right">
                                  <span className="font-semibold text-[#0F172A] text-[12px] truncate">{(order.userName || '—').split(' ')[0]}</span>
                                  <span className="text-[#00A86B] font-semibold shrink-0">({order.userId || '—'})</span>
                                </span>
                              </div>
                            )}

                            {/* Order ID */}
                            {order.orderID && (
                              <div className="flex items-center gap-1 group/copy mb-2">
                                <span className="text-[12px] font-medium text-[#64748B] shrink-0">Order ID: </span>
                                <div className="text-[12px] font-semibold text-[#00A86B] cursor-pointer hover:underline truncate flex-1 min-w-0" onClick={() => navigate(`${isAdminView ? '/admin' : '/user'}/order-tracking?id=${order.orderID}`)}>{order.orderID}</div>
                                <button onClick={async (e) => { e.stopPropagation(); const ok = await copyToClipboard(order.orderID); showToast(ok ? 'success' : 'error', ok ? 'Order ID copied!' : "Couldn't copy Order ID"); }} className="opacity-100 md:opacity-0 md:group-hover/copy:opacity-100 transition-opacity shrink-0 focus:outline-none" title="Copy Order ID"><Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" /></button>
                              </div>
                            )}

                            {/* Courier / AWB / Amount Card */}
                            <div className="rounded-xl p-3 bg-white" style={{ border: `1px solid ${accent}` }}>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  {order.courier ? (
                                    <CourierLogo name={order.courier} size="sm" className="shadow-sm" />
                                  ) : (
                                    <div className="w-16 h-11 bg-white border border-[#E2E8F0] rounded-lg flex items-center justify-center shrink-0 shadow-sm">
                                      <Truck className="w-4 h-4 text-[#94A3B8]" />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[12px] font-normal text-[#0F172A] truncate">{order.courier || '—'}</div>
                                    <div className="text-[11px] font-normal text-[#94A3B8] truncate mt-0.5">Delivered On: {withOrdinalSuffix(order.date)}</div>
                                    {order.awb ? (
                                      <div className="flex items-center gap-1 group/copy mt-0.5">
                                        <div className="text-[12px] font-semibold text-[#00A86B] underline truncate active:opacity-60 cursor-pointer" onClick={(e) => { e.stopPropagation(); navigate(`${isAdminView ? '/admin' : '/user'}/tracking?awb=${order.awb}`); }}>{order.awb}</div>
                                        <button onClick={async (e) => { e.stopPropagation(); const ok = await copyToClipboard(order.awb); showToast(ok ? 'success' : 'error', ok ? 'AWB copied!' : "Couldn't copy AWB"); }} className="opacity-100 md:opacity-0 md:group-hover/copy:opacity-100 transition-opacity shrink-0 focus:outline-none" title="Copy AWB"><Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" /></button>
                                      </div>
                                    ) : (
                                      <div className="text-[12px] font-semibold text-[#94A3B8] truncate mt-0.5">—</div>
                                    )}
                                  </div>
                                </div>
                                <div className="text-[12px] font-semibold text-[#00A86B] shrink-0">{fmtCurrency(order.codAmount)}</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Mobile Pagination */}
              {<MobilePaginationBar {...({
                page: currentPage,
                setPage: setCurrentPage,
                totalPages,
                rowsPerPage: codRowsPerPage,
                setRowsPerPage: setCodRowsPerPage,
                startIndex: Math.min((currentPage - 1) * codRowsPerPage + 1, codOrdersTotal),
                endIndex: Math.min(currentPage * codRowsPerPage, codOrdersTotal),
                totalItems: codOrdersTotal,
              })} />}
            </div>
          </>
        )}

        {/* Seller COD Remittance Tab */}
        {(activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance') && (
          <>
            {/* Filter Bar — desktop only */}
            <div className="hidden md:flex py-3 px-6 border-b border-[#CBD5F5] flex-wrap items-center gap-3 bg-[#F8FAFC]/50 shrink-0">
              {isAdminView && (
                <div className="relative shrink-0">
                  <div className="relative">
                    <input type="text" placeholder="Search user..." value={sellerUserQuery}
                      onChange={e => onSellerUserQueryChange(e.target.value)}
                      className="glass-search-input w-[160px]" style={{ paddingLeft: '2rem', paddingRight: '2rem' }} />
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    {sellerUserMongoId && <CheckCircle2 className="w-3.5 h-3.5 text-[#00A86B] absolute right-2.5 top-1/2 -translate-y-1/2" />}
                  </div>
                  {sellerUserSuggestions.length > 0 && !sellerUserMongoId && (
                    <div className="absolute left-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-50 w-64 max-h-52 overflow-y-auto py-1">
                      {sellerUserSuggestions.map((u: any) => (
                        <button key={u._id} type="button" onClick={() => selectSellerUserSuggestion(u)}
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
              <input type="text" placeholder="Remittance ID" value={sellerRemittanceId} onChange={e => setSellerRemittanceId(e.target.value)}
                className="glass-search-input w-[140px] shrink-0" />
              <GlassDropdown label="Status" options={STATUS_OPTIONS} selected={selectedCodStatuses} onChange={setSelectedCodStatuses} placeholder="Status..." icon={<CheckCircle2 className="w-3.5 h-3.5" />} />
              {isAdminView && <GlassDropdown label="Bank file" options={BANK_FILE_OPTIONS} selected={selectedBankFileFilter} onChange={(v: string[]) => setSelectedBankFileFilter(v.slice(-1))} placeholder="Bank file..." icon={<Upload className="w-3.5 h-3.5" />} />}
              <GlassDateFilter startDate={codDateStart} endDate={codDateEnd} onDateChange={onCodDateChange} defaultStart={defStart} defaultEnd={defEnd} />
              {/* Seller side: "Apply Filters" while changes are pending, then "Clear All" once applied */}
              {(isAdminView || hasSellerRemittanceFiltersUi.showApply) && (
                <button onClick={() => { (() => { setSellerPage(1); fetchSellerRemittance(1); })(); hasSellerRemittanceFiltersUi.markApplied(); }}
                  className="py-2 px-4 shrink-0 rounded-[32px] bg-[#009D64] border border-[#009D64] text-white text-xs font-medium leading-[18px] hover:bg-[#008a57] transition-colors cursor-pointer">Apply Filters</button>
              )}
              {(isAdminView ? hasSellerRemittanceFilters : hasSellerRemittanceFiltersUi.showClear) && (
                <button onClick={clearSellerRemittanceFilters}
                  className="py-2 px-4 shrink-0 rounded-[32px] border border-red-200 text-red-500 text-xs font-medium leading-[18px] hover:bg-red-50 transition-colors cursor-pointer">
                  Clear All
                </button>
              )}
              {/* works with nothing selected: the bank's rows are matched against every bank file waiting for the bank */}
              {isAdminView && (
                <button onClick={handleOpenBankResponseUpload}
                  className="ml-auto py-2 px-4 shrink-0 rounded-[32px] border border-orange-200 bg-white text-orange-600 text-xs font-medium leading-[18px] hover:bg-orange-50 transition-colors cursor-pointer flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />Upload Bank Response
                </button>
              )}
              <div className={`relative shrink-0 ${isAdminView ? '' : 'ml-auto'} action-dropdown-container`}>
                <button onClick={() => selectedCodOrders.length > 0 && setShowActionMenu(!showActionMenu)} disabled={selectedCodOrders.length === 0}
                  className={`py-2 pl-4 pr-8 rounded-[32px] border text-xs leading-[18px] flex items-center font-medium relative transition-colors ${selectedCodOrders.length > 0 ? 'border-[#03C27D] bg-white text-[#64748B] hover:bg-[#F0FDF9] cursor-pointer' : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#CBD5E1] cursor-not-allowed'}`}>
                  Actions <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2" />
                </button>
                {showActionMenu && selectedCodOrders.length > 0 && (
                  <div className="absolute right-0 top-full mt-2 w-[200px] bg-white rounded-xl shadow-lg border border-[#E2E8F0] py-2 z-50">
                    <button onClick={() => { const rows = sellerRemittanceList.filter(r => selectedCodOrders.includes(r.awb)); handleExportCsv(rows, 'seller_remittances.csv'); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] flex items-center gap-2"><Download className="w-4 h-4 text-[#00A86B]" />Export Data</button>
                    {isAdminView && <button onClick={handleExportBankTemplate} disabled={bankExportLoading} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] flex items-center gap-2"><FileText className="w-4 h-4 text-blue-500" />{bankExportLoading ? 'Generating…' : 'Export Bank Template'}</button>}
                    {isAdminView && <button onClick={handleOpenBankResponseUpload} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] flex items-center gap-2"><Upload className="w-4 h-4 text-orange-500" />Upload Bank Response</button>}
                    {isAdminView && <button onClick={handleCancelBankExport} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] flex items-center gap-2"><XCircle className="w-4 h-4 text-red-500" />Cancel Bank Export</button>}
                    {isAdminView && <button onClick={handleReopenPaid} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] flex items-center gap-2"><RotateCcw className="w-4 h-4 text-red-500" />Money Not Received</button>}
                    {isAdminView && <div className="border-t border-[#E2E8F0] my-1" />}
                    {isAdminView && <button onClick={() => { setShowActionMenu(false); handleTransferCOD('seller'); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#00A86B] hover:bg-[#F0FDF4] flex items-center gap-2"><Send className="w-4 h-4" />Transfer COD</button>}
                  </div>
                )}
              </div>
            </div>
            {selectedCodOrders.length > 0 && (
              <div className="hidden md:flex px-4 py-2 bg-emerald-50 border-b border-emerald-100 items-center gap-3 shrink-0">
                <span className="text-xs font-bold text-emerald-700">{selectedCodOrders.length} selected</span>
                {isAdminView && <button onClick={() => handleTransferCOD('seller')} className="h-7 px-3 rounded-md bg-[#00A86B] text-white text-xs font-bold shadow-sm hover:bg-[#009B63]">Transfer COD</button>}
                <button onClick={() => setSelectedCodOrders([])} className="text-xs text-[#64748B] hover:text-red-500">Clear</button>
              </div>
            )}
            <div className="hidden md:block flex-1 overflow-y-auto overflow-x-auto no-scrollbar">
              <table className="w-full text-left border-collapse min-w-[1200px]">
                <thead className="sticky top-0 z-30 bg-[#E6F9F2] shadow-sm">
                  <tr className="border border-[#B9EFDB]">
                    <th className="py-2 px-4 w-10 rounded-l-lg">
                      <input type="checkbox" checked={selectedCodOrders.length === filteredSellerRemittanceList.length && filteredSellerRemittanceList.length > 0} onChange={toggleAllCod} className="rounded accent-[#00A86B] w-3.5 h-3.5" />
                    </th>
                    {isAdminView && <th className={thBase}><User className="w-3.5 h-3.5 inline mr-1" />User</th>}
                    <th className={thBase}><FileText className="w-3.5 h-3.5 inline mr-1" />Remittance ID</th>
                    <th className={thBase}><FileText className="w-3.5 h-3.5 inline mr-1" />UTR</th>
                    <th className={thBase}><Banknote className="w-3.5 h-3.5 inline mr-1" />Total COD</th>
                    <th className={thBase}><Banknote className="w-3.5 h-3.5 inline mr-1" />Wallet Credit</th>
                    <th className={thBase}><Banknote className="w-3.5 h-3.5 inline mr-1" />Adjusted</th>
                    <th className={thBase}><Banknote className="w-3.5 h-3.5 inline mr-1" />Early COD Fee</th>
                    <th className={thBase}><Banknote className="w-3.5 h-3.5 inline mr-1" />Net Remittance</th>
                    <th className={`${thBase} rounded-r-lg`}><Check className="w-3.5 h-3.5 inline mr-1" />Status</th>
                  </tr>
                </thead>
                <tbody className="text-[11px] text-[#475569]">
                  {filteredSellerRemittanceList.length === 0 ? (
                    <EmptyRow cols={isAdminView ? 10 : 9} msg="No seller remittance records found" />
                  ) : filteredSellerRemittanceList.map((order, idx) => (
                    <tr key={order.id || order.awb} className={`border-b border-[#E2E8F0] transition-colors ${idx % 2 === 0 ? 'bg-white' : 'bg-[#E6EDF7]/20'}`}>
                      <td className="p-4">
                        <input type="checkbox" checked={selectedCodOrders.includes(order.awb)} onChange={() => toggleSelectCod(order.awb)} className="rounded accent-[#00A86B] w-3.5 h-3.5" />
                      </td>
                      {isAdminView && (
                        <td className="p-4">
                          <TruncatedText text={order.userName} maxLength={20} className="text-sm font-semibold text-[#0F172A] max-w-[160px]" />
                          <TruncatedText text={order.userEmail} maxLength={25} className="text-xs font-normal text-[#94A3B8] max-w-[180px]" />
                        </td>
                      )}
                      <td className="p-4">
                        {order.awb ? (
                          <div className="flex items-center gap-1.5 group/copy">
                            <button
                              onClick={(e) => { e.stopPropagation(); openRemittanceDetail(order.awb); }}
                              className="text-xs font-semibold text-[#00A86B] hover:underline cursor-pointer max-w-[90px] truncate text-left"
                              title={order.awb}
                            >
                              {order.awb}
                            </button>
                            {/* <button
                              onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(order.awb); showToast('success', 'Remittance ID copied!'); }}
                              className="opacity-100 md:opacity-0 md:group-hover/copy:opacity-100 transition-opacity focus:outline-none shrink-0"
                              title="Copy Remittance ID"
                            >
                              <Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" />
                            </button> */}
                          </div>
                        ) : 
                        <div className="text-xs font-semibold text-[#00A86B]">—</div>}
                        {/* <div className="text-xs font-normal text-[#94A3B8] mt-0.5">{order.paymentMethod}</div> */}
                        <div className="text-xs font-normal text-[#94A3B8]">{order.date}</div>
                      </td>
                      <td className="p-3 font-normal text-xs text-[#00A86B]">
                        {order.utr && order.utr !== 'N/A' ? (
                          <div className="flex items-center gap-1.5 group/copy w-max">
                            <TruncatedText text={order.utr} maxLength={10} className="text-xs font-semibold text-[#00A86B] cursor-default" />
                            <button
                              onClick={async (e) => { e.stopPropagation(); const ok = await copyToClipboard(order.utr); showToast(ok ? 'success' : 'error', ok ? 'UTR copied!' : "Couldn't copy UTR"); }}
                              className="opacity-100 md:opacity-0 md:group-hover/copy:opacity-100 transition-opacity focus:outline-none"
                              title="Copy UTR"
                            >
                              <Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" />
                            </button>
                          </div>
                        ) : order.utr}
                      </td>
                      <td className="p-3 font-normal text-xs text-[#0F172A]">{fmtCurrency(order.totalCodAmount)}</td>
                      <td className="p-3 font-normal text-xs text-red-500">{fmtCurrency(order.creditedAmount)}</td>
                      <td className="p-3 font-normal text-xs text-[#64748B]">{fmtCurrency(order.adjustedAmount)}</td>
                      <td className="p-3 font-normal text-xs text-red-700">{fmtCurrency(order.earlyCodCharges)}</td>
                      <td className="p-3 font-normal text-xs text-[#00A86B]">{fmtCurrency(order.remittanceAmount)}</td>
                      <td className="p-4">
                        <div className="flex flex-col items-start">
                          <div className="flex items-center gap-1.5">
                            <span className={getStatusBadgeClass(order.status)}>{order.status}</span>
                            {isAdminView && <BankFileBadge status={order.status} bankBatchId={order.bankBatchId} bankExportSkip={order.bankExportSkip} exportCheck={order.exportCheck} />}
                          </div>
                          <CodAdjustmentBadge adjustments={order.adjustments} remittanceId={order.awb} />
                          {isAdminView && <PaidByLine status={order.status} paidBy={order.paidBy} paidAt={order.paidAt} history={order.paymentHistory} onOpen={() => setHistoryFor(order)} />}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <DesktopPagination
              page={sellerPage}
              setPage={setSellerPage}
              totalPages={totalSellerPages}
              rowsPerPage={sellerRowsPerPage}
              setRowsPerPage={setSellerRowsPerPage}
              startIndex={Math.min((sellerPage - 1) * sellerRowsPerPage + 1, sellerRemittanceTotal)}
              endIndex={Math.min(sellerPage * sellerRowsPerPage, sellerRemittanceTotal)}
              totalItems={sellerRemittanceTotal}
            />

            {/* Mobile Card Layout */}
            <div className="md:hidden flex flex-col flex-1 min-h-0 bg-[#F8FAFC]">
              <div className="flex-1 overflow-y-auto">
                {filteredSellerRemittanceList.length === 0 ? (
                  <EmptyState title="No seller remittance records found" />
                ) : (
                  <div className="p-2 space-y-2">
                    {filteredSellerRemittanceList.map((order) => {
                      const accent = order.status === 'Paid' ? '#00A86B' : '#F59E0B';
                      return (
                        <div key={order.id || order.awb} className="relative bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                          {/* Ribbon Tag */}
                          <StatusRibbon label={order.status} color={accent} />
                          <div className="absolute top-1.5 right-2">
                            <input type="checkbox" checked={selectedCodOrders.includes(order.awb)} onChange={() => toggleSelectCod(order.awb)} className="rounded border-gray-300 accent-[#00A86B] w-4 h-4" />
                          </div>

                          <div className="pt-7 px-3 pb-3">
                            {/* User Details Row */}
                            {isAdminView && (
                              <div className="flex justify-between items-center text-[12px] mb-2">
                                <span className="text-[#64748B] font-medium text-[12px]">User Details</span>
                                <span className="text-[12px] inline-flex items-baseline gap-1 max-w-[180px]">
                                  <span className="font-semibold text-[#0F172A] text-[12px] truncate">{(order.userName || '—').split(' ')[0]}</span>
                                  <span className="text-[#94A3B8] font-semibold shrink-0">({order.userId || '—'})</span>
                                </span>
                              </div>
                            )}

                            {/* Remittance ID */}
                            <div className="flex items-center gap-1 group/copyRemit mb-2">
                              <span className="text-[12px] font-medium text-[#64748B] shrink-0">Remittance ID: </span>
                              <button onClick={() => openRemittanceDetail(order.awb)} className="text-[12px] font-semibold text-[#00A86B] hover:underline truncate text-left flex-1 min-w-0">
                                {order.awb || '—'}
                              </button>
                              {order.awb && (
                                <button onClick={async (e) => { e.stopPropagation(); const ok = await copyToClipboard(order.awb); showToast(ok ? 'success' : 'error', ok ? 'Remittance ID copied!' : "Couldn't copy Remittance ID"); }} className="opacity-100 md:opacity-0 md:group-hover/copyRemit:opacity-100 transition-opacity shrink-0 focus:outline-none" title="Copy Remittance ID">
                                  <Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" />
                                </button>
                              )}
                            </div>
                            {order.adjustments?.length > 0 && (
                              <div className="-mt-1 mb-2">
                                <CodAdjustmentBadge adjustments={order.adjustments} remittanceId={order.awb} />
                              </div>
                            )}
                            {isAdminView && order.status === 'Pending' && (order.bankBatchId || order.bankExportSkip || (order.exportCheck && !order.exportCheck.ok)) && (
                              <div className="-mt-1 mb-2 flex items-center gap-1 text-[12px] font-medium text-[#64748B]">
                                Bank file <BankFileBadge status={order.status} bankBatchId={order.bankBatchId} bankExportSkip={order.bankExportSkip} exportCheck={order.exportCheck} />
                              </div>
                            )}
                            {isAdminView && (order.status === 'Paid' || order.paymentHistory.length > 0) && (
                              <div className="-mt-1 mb-2">
                                <PaidByLine status={order.status} paidBy={order.paidBy} paidAt={order.paidAt} history={order.paymentHistory} onOpen={() => setHistoryFor(order)} />
                              </div>
                            )}

                            {/* UTR / Total COD / Wallet Credit / Adj. Amt / Early COD / Net Remittance */}
                            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 bg-[#F8FAFC] rounded-xl px-2.5 py-2">
                              <div>
                                <div className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wide">UTR</div>
                                <div className="text-[12px] font-normal text-[#0F172A] mt-0.5 truncate">{order.utr}</div>
                              </div>
                              <div>
                                <div className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wide">Total COD</div>
                                <div className="text-[12px] font-normal text-[#0F172A] mt-0.5">{fmtCurrency(order.totalCodAmount)}</div>
                              </div>
                              <div>
                                <div className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wide">Wallet Credit</div>
                                <div className="text-[12px] font-normal text-red-500 mt-0.5">{fmtCurrency(order.creditedAmount)}</div>
                              </div>
                              <div>
                                <div className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wide">Adj. Amt</div>
                                <div className="text-[12px] font-normal text-[#0F172A] mt-0.5">{fmtCurrency(order.adjustedAmount)}</div>
                              </div>
                              <div>
                                <div className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wide">Early COD</div>
                                <div className="text-[12px] font-normal text-red-700 mt-0.5">{fmtCurrency(order.earlyCodCharges)}</div>
                              </div>
                              <div>
                                <div className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wide">Net Remittance</div>
                                <div className="text-[12px] font-bold text-[#00A86B] mt-0.5">{fmtCurrency(order.remittanceAmount)}</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Mobile Pagination */}
              {<MobilePaginationBar {...({
                page: sellerPage,
                setPage: setSellerPage,
                totalPages: totalSellerPages,
                rowsPerPage: sellerRowsPerPage,
                setRowsPerPage: setSellerRowsPerPage,
                startIndex: Math.min((sellerPage - 1) * sellerRowsPerPage + 1, sellerRemittanceTotal),
                endIndex: Math.min(sellerPage * sellerRowsPerPage, sellerRemittanceTotal),
                totalItems: sellerRemittanceTotal,
              })} />}
            </div>
          </>
        )}

        {/* Courier COD Remittance Tab */}
        {activeTab === 'Courier COD Remittance' && (
          <>
            {/* Filter Bar — desktop only */}
            <div className="hidden md:flex py-3 px-6 border-b border-[#CBD5F5] flex-wrap items-center gap-3 bg-[#F8FAFC]/50 shrink-0">
              {isAdminView && (
                <div className="relative shrink-0">
                  <div className="relative">
                    <input type="text" placeholder="Search user..." value={courierUserQuery}
                      onChange={e => onCourierUserQueryChange(e.target.value)}
                      className="glass-search-input w-[160px]" style={{ paddingLeft: '2rem', paddingRight: '2rem' }} />
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    {courierUserMongoId && <CheckCircle2 className="w-3.5 h-3.5 text-[#00A86B] absolute right-2.5 top-1/2 -translate-y-1/2" />}
                  </div>
                  {courierUserSuggestions.length > 0 && !courierUserMongoId && (
                    <div className="absolute left-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-50 w-64 max-h-52 overflow-y-auto py-1">
                      {courierUserSuggestions.map((u: any) => (
                        <button key={u._id} type="button" onClick={() => selectCourierUserSuggestion(u)}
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
              <input type="text" placeholder="Order ID" value={courierOrderId} onChange={e => setCourierOrderId(e.target.value)}
                className="glass-search-input w-[120px] shrink-0" />
              <input type="text" placeholder="AWB Number" value={courierAwb} onChange={e => setCourierAwb(e.target.value)}
                className="glass-search-input w-[130px] shrink-0" />
              <GlassDropdown label="Status" options={STATUS_OPTIONS} selected={selectedCourierCodStatuses} onChange={setSelectedCourierCodStatuses} placeholder="Status..." icon={<CheckCircle2 className="w-3.5 h-3.5" />} />
              <GlassDropdown label="Courier" options={courierCourierOptions} selected={selectedCourierCouriers} onChange={setSelectedCourierCouriers} placeholder="Courier..." icon={<Truck className="w-3.5 h-3.5" />} />
              <GlassDateFilter startDate={courierCodDateStart} endDate={courierCodDateEnd} onDateChange={onCourierCodDateChange} defaultStart={defStart} defaultEnd={defEnd} />
              {/* Seller side: "Apply Filters" while changes are pending, then "Clear All" once applied */}
              {(isAdminView || hasCourierRemittanceFiltersUi.showApply) && (
                <button onClick={() => { (() => { setCourierPage(1); fetchCourierRemittance(1); })(); hasCourierRemittanceFiltersUi.markApplied(); }}
                  className="py-2 px-4 shrink-0 rounded-[32px] bg-[#009D64] border border-[#009D64] text-white text-xs font-medium leading-[18px] hover:bg-[#008a57] transition-colors cursor-pointer">Apply Filters</button>
              )}
              {(isAdminView ? hasCourierRemittanceFilters : hasCourierRemittanceFiltersUi.showClear) && (
                <button onClick={clearCourierRemittanceFilters}
                  className="py-2 px-4 shrink-0 rounded-[32px] border border-red-200 text-red-500 text-xs font-medium leading-[18px] hover:bg-red-50 transition-colors cursor-pointer">
                  Clear All
                </button>
              )}
              <button onClick={() => setShowCourierUpload(true)}
                className="py-2 px-4 shrink-0 rounded-[32px] bg-[#00A86B] text-white text-xs font-bold leading-[18px] flex items-center gap-1.5 hover:bg-[#009B63] transition-colors ml-auto cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload
              </button>
              <div className="relative shrink-0 action-dropdown-container">
                <button onClick={() => selectedCourierCodOrders.length > 0 && setShowCourierActionMenu(!showCourierActionMenu)} disabled={selectedCourierCodOrders.length === 0}
                  className={`py-2 pl-4 pr-8 rounded-[32px] border text-xs leading-[18px] flex items-center font-medium relative transition-colors ${selectedCourierCodOrders.length > 0 ? 'border-[#03C27D] bg-white text-[#64748B] hover:bg-[#F0FDF9] cursor-pointer' : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#CBD5E1] cursor-not-allowed'}`}>
                  Actions <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2" />
                </button>
                {showCourierActionMenu && selectedCourierCodOrders.length > 0 && (
                  <div className="absolute right-0 top-full mt-2 w-[180px] bg-white rounded-xl shadow-lg border border-[#E2E8F0] py-2 z-50">
                    <button onClick={() => { const rows = courierRemittanceList.filter(r => selectedCourierCodOrders.includes(r.id)); handleExportCsv(rows, 'courier_cod.csv'); setShowCourierActionMenu(false); }} className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] flex items-center gap-2"><Download className="w-4 h-4 text-[#00A86B]" />Export Data</button>
                  </div>
                )}
              </div>
            </div>
            {selectedCourierCodOrders.length > 0 && (
              <div className="hidden md:flex px-4 py-2 bg-emerald-50 border-b border-emerald-100 items-center gap-3 shrink-0">
                <span className="text-xs font-bold text-emerald-700">{selectedCourierCodOrders.length} selected</span>
                <button onClick={() => setSelectedCourierCodOrders([])} className="text-xs text-[#64748B] hover:text-red-500">Clear</button>
              </div>
            )}
            <div className="hidden md:block flex-1 overflow-y-auto overflow-x-auto no-scrollbar">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead className="sticky top-0 z-30 bg-[#E6F9F2] shadow-sm">
                  <tr className="border border-[#B9EFDB]">
                    <th className="py-2 px-4 w-10 rounded-l-lg">
                      <input type="checkbox" checked={selectedCourierCodOrders.length === filteredCourierRemittanceList.length && filteredCourierRemittanceList.length > 0} onChange={toggleAllCourierCod} className="rounded accent-[#00A86B] w-3.5 h-3.5" />
                    </th>
                    {isAdminView && <th className={thBase}><User className="w-3.5 h-3.5 inline mr-1" />User Details</th>}
                    <th className={thBase}><FileText className="w-3.5 h-3.5 inline mr-1" />Order Details</th>
                    <th className={thBase}><Truck className="w-3.5 h-3.5 inline mr-1" />Shipping Details</th>
                    <th className={thBase}><Banknote className="w-3.5 h-3.5 inline mr-1" />COD Amount</th>
                    <th className={`${thBase} rounded-r-lg`}><Check className="w-3.5 h-3.5 inline mr-1" />Status</th>
                  </tr>
                </thead>
                <tbody className="text-[11px] text-[#475569]">
                  {filteredCourierRemittanceList.length === 0 ? (
                    <EmptyRow cols={isAdminView ? 6 : 5} msg="No courier remittance records found" />
                  ) : filteredCourierRemittanceList.map((order, idx) => (
                    <tr key={order.id} className={`border-b border-[#E2E8F0] transition-colors ${idx % 2 === 0 ? 'bg-white' : 'bg-[#E6EDF7]/20'}`}>
                      <td className="p-4">
                        <input type="checkbox" checked={selectedCourierCodOrders.includes(order.id)} onChange={() => toggleSelectCourierCod(order.id)} className="rounded accent-[#00A86B] w-3.5 h-3.5" />
                      </td>
                      {isAdminView && (
                        <td className="p-4">
                          <div className="text-xs font-semibold text-[#00A86B]">{order.userId}</div>
                          <TruncatedText text={order.userName} maxLength={20} className="text-sm font-semibold text-[#0F172A] mt-0.5 max-w-[160px]" />
                          <TruncatedText text={order.userEmail} maxLength={25} className="text-xs font-normal text-[#94A3B8] max-w-[180px]" />
                        </td>
                      )}
                      <td className="p-4">
                        {order.orderID ? renderCopyable(order.orderID, 'Order ID', "text-xs font-semibold text-[#00A86B] cursor-pointer", () => navigate(`${isAdminView ? '/admin' : '/user'}/order-tracking?id=${order.orderID}`)) : <div className="text-xs font-semibold text-[#00A86B]">—</div>}
                      </td>
                      <td className="p-4">
                        <div className="text-xs font-semibold text-[#00A86B]">{order.courierName}</div>
                        <div className="text-xs font-normal text-[#94A3B8] mt-0.5">Delivered On : {withOrdinalSuffix(order.date)}</div>
                        <div className="mt-0.5">
                          {order.awb ? renderCopyable(order.awb, 'AWB', "text-xs font-semibold text-[#00A86B] hover:underline cursor-pointer", () => navigate(`${isAdminView ? '/admin' : '/user'}/tracking?awb=${order.awb}`)) : <div className="text-xs font-semibold text-[#00A86B]">—</div>}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-normal text-[#0F172A] text-xs">{fmtCurrency(order.codAmount)}</div>
                      </td>
                      <td className="p-4">
                        <span className={getStatusBadgeClass(order.status)}>{order.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <DesktopPagination
              page={courierPage}
              setPage={setCourierPage}
              totalPages={totalCourierPages}
              rowsPerPage={courierRowsPerPage}
              setRowsPerPage={setCourierRowsPerPage}
              startIndex={Math.min((courierPage - 1) * courierRowsPerPage + 1, courierRemittanceTotal)}
              endIndex={Math.min(courierPage * courierRowsPerPage, courierRemittanceTotal)}
              totalItems={courierRemittanceTotal}
            />

            {/* Mobile Card Layout */}
            <div className="md:hidden flex flex-col flex-1 min-h-0 bg-[#F8FAFC]">
              <div className="flex-1 overflow-y-auto">
                {filteredCourierRemittanceList.length === 0 ? (
                  <EmptyState title="No courier remittance records found" />
                ) : (
                  <div className="p-2 space-y-2">
                    {filteredCourierRemittanceList.map((order) => {
                      const accent = order.status === 'Paid' ? '#00A86B' : '#F59E0B';
                      return (
                        <div key={order.id} className="relative bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                          {/* Ribbon Tag */}
                          <StatusRibbon label={order.status} color={accent} />
                          <div className="absolute top-1.5 right-2">
                            <input type="checkbox" checked={selectedCourierCodOrders.includes(order.id)} onChange={() => toggleSelectCourierCod(order.id)} className="rounded border-gray-300 accent-[#00A86B] w-4 h-4" />
                          </div>

                          <div className="pt-7 px-3 pb-3">
                            {/* User Details Row */}
                            {isAdminView && (
                              <div className="flex items-center justify-between mb-2 gap-2">
                                <span className="text-[#64748B] font-medium text-[12px]">User Details</span>
                                <span className="text-[12px] inline-flex items-baseline gap-1 max-w-[190px] justify-end text-right">
                                  <span className="font-semibold text-[#0F172A] text-[12px] truncate">{(order.userName || '—').split(' ')[0]}</span>
                                  <span className="text-[#00A86B] font-semibold shrink-0">({order.userId || '—'})</span>
                                </span>
                              </div>
                            )}

                            {/* Order ID */}
                            {order.orderID && (
                              <div className="flex items-center gap-1 group/copy mb-2">
                                <span className="text-[12px] font-medium text-[#64748B] shrink-0">Order ID: </span>
                                <div className="text-[12px] font-semibold text-[#00A86B] cursor-pointer hover:underline truncate flex-1 min-w-0" onClick={() => navigate(`${isAdminView ? '/admin' : '/user'}/order-tracking?id=${order.orderID}`)}>{order.orderID}</div>
                                <button onClick={async (e) => { e.stopPropagation(); const ok = await copyToClipboard(order.orderID); showToast(ok ? 'success' : 'error', ok ? 'Order ID copied!' : "Couldn't copy Order ID"); }} className="opacity-100 md:opacity-0 md:group-hover/copy:opacity-100 transition-opacity shrink-0 focus:outline-none" title="Copy Order ID"><Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" /></button>
                              </div>
                            )}

                            {/* Courier / AWB / Amount Card */}
                            <div className="rounded-xl p-3 bg-white" style={{ border: `1px solid ${accent}` }}>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  {order.courierName ? (
                                    <CourierLogo name={order.courierName} size="sm" className="shadow-sm" />
                                  ) : (
                                    <div className="w-16 h-11 bg-white border border-[#E2E8F0] rounded-lg flex items-center justify-center shrink-0 shadow-sm">
                                      <Truck className="w-4 h-4 text-[#94A3B8]" />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[12px] font-normal text-[#0F172A] truncate">{order.courierName || '—'}</div>
                                    <div className="text-[11px] font-normal text-[#94A3B8] truncate mt-0.5">Delivered On: {withOrdinalSuffix(order.date)}</div>
                                    {order.awb ? (
                                      <div className="flex items-center gap-1 group/copy mt-0.5">
                                        <div className="text-[12px] font-semibold text-[#00A86B] underline truncate active:opacity-60 cursor-pointer" onClick={(e) => { e.stopPropagation(); navigate(`${isAdminView ? '/admin' : '/user'}/tracking?awb=${order.awb}`); }}>{order.awb}</div>
                                        <button onClick={async (e) => { e.stopPropagation(); const ok = await copyToClipboard(order.awb); showToast(ok ? 'success' : 'error', ok ? 'AWB copied!' : "Couldn't copy AWB"); }} className="opacity-100 md:opacity-0 md:group-hover/copy:opacity-100 transition-opacity shrink-0 focus:outline-none" title="Copy AWB"><Copy className="w-3 h-3 text-[#94A3B8] hover:text-[#00A86B]" /></button>
                                      </div>
                                    ) : (
                                      <div className="text-[12px] font-semibold text-[#94A3B8] truncate mt-0.5">—</div>
                                    )}
                                  </div>
                                </div>
                                <div className="text-[12px] font-semibold text-[#00A86B] shrink-0">{fmtCurrency(order.codAmount)}</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Mobile Pagination */}
              {<MobilePaginationBar {...({
                page: courierPage,
                setPage: setCourierPage,
                totalPages: totalCourierPages,
                rowsPerPage: courierRowsPerPage,
                setRowsPerPage: setCourierRowsPerPage,
                startIndex: Math.min((courierPage - 1) * courierRowsPerPage + 1, courierRemittanceTotal),
                endIndex: Math.min(courierPage * courierRowsPerPage, courierRemittanceTotal),
                totalItems: courierRemittanceTotal,
              })} />}
            </div>
          </>
        )}
      </div>
      </div>

      {/* ── Bank Response Upload Modal ── */}
      <SharedUploadModal
        open={showBankResponseUpload}
        onClose={() => setShowBankResponseUpload(false)}
        title="Upload Bank Response"
        subtitle="Upload the CSV/Excel file received from the bank"
        accept=".xlsx,.xls,.csv"
        fileHint="XLSX, XLS or CSV supported"
        chooseFileLabel="Choose Bank Response File"
        uploadButtonLabel="Confirm & Submit"
        onUpload={handleCODUpload}
        extraContent={
          <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 text-[11px] text-blue-700">
            <p className="font-bold mb-1">How it works:</p>
            <ul className="list-disc list-inside space-y-0.5">
              <li>No selection needed: rows are matched against <strong>every bank file waiting for the bank</strong> (one or several exports, any order). Selected rows make no difference.</li>
              <li>Matched by the <strong>COD Payment &lt;id&gt;</strong> remark, else by <strong>Beneficiary Account + exact Amount</strong> saved at export.</li>
              <li><strong>Success</strong> + UTR → marked <strong>Paid</strong>; failed / returned → can be paid again; pending → stays in the bank file.</li>
            </ul>
          </div>
        }
      />

      {/* ── Courier COD Upload Modal ── */}
      <SharedUploadModal
        open={showCourierUpload}
        onClose={() => setShowCourierUpload(false)}
        title="Upload Courier COD Remittance"
        subtitle="Upload the courier COD remittance file"
        chooseFileLabel="Choose Excel File"
        onDownloadSample={handleCourierCodDownloadSample}
        downloadSampleLabel="Download Sample"
        uploadButtonLabel="Submit"
        onUpload={handleCourierCodUpload}
      />

      {/* ── Remittance Detail Modal (Seller tab) ── */}
      <AnimatePresence>
        {remittanceDetailId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center p-4"
            onClick={() => setRemittanceDetailId(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full mx-auto overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
                <div>
                  <h3 className="text-[14px] font-bold text-[#0F172A]">Remittance Details</h3>
                  <p className="text-[11px] text-[#64748B] mt-0.5">ID: <span className="text-[#00A86B] font-semibold">{remittanceDetailId}</span></p>
                </div>
                <button onClick={() => setRemittanceDetailId(null)} className="p-1.5 hover:bg-[#F8FAFC] rounded-lg">
                  <X className="w-4 h-4 text-[#64748B]" />
                </button>
              </div>

              <div className="p-5 max-h-[60vh] overflow-y-auto">
                {remittanceDetailLoading ? (
                  <div className="py-12 text-center">
                    <div className="w-8 h-8 border-2 border-[#00A86B] border-t-transparent rounded-full animate-spin mx-auto" />
                    <div className="text-[12px] text-[#64748B] mt-2">Loading...</div>
                  </div>
                ) : remittanceDetail ? (
                  <>
                    <div className="flex items-center justify-between mb-4">
                      <div className="text-[12px] text-[#475569]">
                        Total: <span className="font-bold text-[#0F172A]">
                          {fmtCurrency(
                            (remittanceDetail.orderDataInArray || []).reduce(
                              (s: number, i: any) => s + (Number(i.paymentDetails?.amount) || 0), 0
                            )
                          )}
                        </span>
                      </div>
                      <span className={getStatusBadgeClass(remittanceDetail.status || 'Pending')}>
                        {remittanceDetail.status || 'Pending'}
                      </span>
                    </div>
                    {Array.isArray(remittanceDetail.adjustments) && remittanceDetail.adjustments.length > 0 && (
                      <div className="mb-4">
                        <CodAdjustmentNotes adjustments={remittanceDetail.adjustments} />
                      </div>
                    )}
                    <table className="w-full text-left border-collapse min-w-[600px] text-[12px]">
                      <thead className="bg-[#E6F9F2] sticky top-0 z-10">
                        <tr>
                          <th className="px-3 py-2 text-[10px] font-bold text-[#00A86B] uppercase">Order ID</th>
                          <th className="px-3 py-2 text-[10px] font-bold text-[#00A86B] uppercase">Courier</th>
                          <th className="px-3 py-2 text-[10px] font-bold text-[#00A86B] uppercase">AWB Number</th>
                          <th className="px-3 py-2 text-[10px] font-bold text-[#00A86B] uppercase">Order Value</th>
                          <th className="px-3 py-2 text-[10px] font-bold text-[#00A86B] uppercase">Payment Method</th>
                          <th className="px-3 py-2 text-[10px] font-bold text-[#00A86B] uppercase">Delivery Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(remittanceDetail.orderDataInArray || []).map((item: any, idx: number) => {
                          const lastTracking = item?.tracking?.at(-1);
                          return (
                            <tr key={idx} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                              <td className="px-3 py-2 text-[#00A86B] font-semibold">{item.orderId}</td>
                              <td className="px-3 py-2 text-[#64748B]">{item.courierServiceName}</td>
                              <td className="px-3 py-2">
                                <button
                                  onClick={() => {
                                    setRemittanceDetailId(null);
                                    navigate(`${isAdminView ? '/admin' : '/user'}/tracking?awb=${item.awb_number}`);
                                  }}
                                  className="text-[#00A86B] font-semibold hover:underline"
                                >
                                  {item.awb_number}
                                </button>
                              </td>
                              <td className="px-3 py-2 text-[#475569]">{fmtCurrency(item.paymentDetails?.amount)}</td>
                              <td className="px-3 py-2 text-[#475569]">{item.paymentDetails?.method || 'N/A'}</td>
                              <td className="px-3 py-2 text-[#64748B]">
                                {lastTracking
                                  ? new Date(lastTracking.StatusDateTime).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
                                  : 'N/A'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </>
                ) : (
                  <div className="py-8 text-center text-[#94A3B8] font-medium">No details available</div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Mobile Filters Bottom Sheet — All COD Orders ── */}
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
              className="bg-white rounded-t-3xl border-t border-[#E2E8F0] shadow-2xl w-full max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between sticky top-0 bg-white z-10">
                <h3 className="font-bold text-slate-800 text-base">Filters</h3>
                <button onClick={() => setIsMobileFiltersOpen(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Date Range</label>
                  <GlassDateFilter
                    className="w-full [&_.glass-dropdown-trigger]:!w-full [&_.glass-dropdown-trigger]:!h-11 [&_.glass-dropdown-trigger]:!min-w-0 [&_.glass-dropdown-trigger]:!rounded-full"
                    startDate={dateStart}
                    endDate={dateEnd}
                    onDateChange={onDateChange}
                    defaultStart={defStart}
                    defaultEnd={defEnd}
                  />
                </div>

                {isAdminView && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Search by name, email, or contact</label>
                    <input
                      type="text"
                      placeholder="Search user..."
                      value={codUserQuery}
                      onChange={(e) => onCodUserQueryChange(e.target.value)}
                      className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                    />
                    {codUserSuggestions.length > 0 && !codUserMongoId && (
                      <div className="mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-lg max-h-52 overflow-y-auto py-1">
                        {codUserSuggestions.map((u: any) => (
                          <button key={u._id} type="button" onClick={() => selectCodUserSuggestion(u)}
                            className="w-full text-left px-3 py-2 hover:bg-[#F0FDF4] flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="text-[12px] font-bold text-slate-800 truncate">{u.fullname}</div>
                              <div className="text-[11px] text-slate-400 truncate">{u.email} · {u.phoneNumber}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {!isAdminView && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Order Id</label>
                    <input
                      type="text"
                      placeholder="Order Id"
                      value={codOrderId}
                      onChange={(e) => setCodOrderId(e.target.value)}
                      className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                    />
                  </div>
                )}

                {!isAdminView && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">AWB Number</label>
                    <input
                      type="text"
                      placeholder="AWB Number"
                      value={codAwb}
                      onChange={(e) => setCodAwb(e.target.value)}
                      className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Status</label>
                  <select
                    value={selectedStatuses[0] || ''}
                    onChange={(e) => setSelectedStatuses(e.target.value ? [e.target.value] : [])}
                    className="w-full h-11 px-3 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white"
                  >
                    <option value="">All Statuses</option>
                    {STATUS_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Courier Service</label>
                  <select
                    value={selectedCouriers[0] || ''}
                    onChange={(e) => setSelectedCouriers(e.target.value ? [e.target.value] : [])}
                    className="w-full h-11 px-3 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white"
                  >
                    <option value="">All Couriers</option>
                    {codCourierOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#E2E8F0] flex items-center gap-3 sticky bottom-0 bg-white">
                <button
                  onClick={() => { clearCodOrderFilters(); setIsMobileFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full border border-[#E2E8F0] text-[#475569] text-sm font-bold hover:bg-[#F8FAFC] transition-colors"
                >
                  Reset All
                </button>
                <button
                  onClick={() => { setCurrentPage(1); fetchCodOrders(1); setIsMobileFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full bg-[#009D64] text-white text-sm font-bold hover:bg-[#009B63] transition-colors shadow-sm"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Mobile Filters Bottom Sheet — Seller COD Remittance ── */}
      <AnimatePresence>
        {isMobileSellerFiltersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[140] md:hidden flex items-end justify-center"
            onClick={() => setIsMobileSellerFiltersOpen(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="bg-white rounded-t-3xl border-t border-[#E2E8F0] shadow-2xl w-full max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between sticky top-0 bg-white z-10">
                <h3 className="font-bold text-slate-800 text-base">Filters</h3>
                <button onClick={() => setIsMobileSellerFiltersOpen(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Date Range</label>
                  <GlassDateFilter
                    className="w-full [&_.glass-dropdown-trigger]:!w-full [&_.glass-dropdown-trigger]:!h-11 [&_.glass-dropdown-trigger]:!min-w-0 [&_.glass-dropdown-trigger]:!rounded-full"
                    startDate={codDateStart}
                    endDate={codDateEnd}
                    onDateChange={onCodDateChange}
                    defaultStart={defStart}
                    defaultEnd={defEnd}
                  />
                </div>

                {isAdminView && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Search by name, email, or contact</label>
                    <input
                      type="text"
                      placeholder="Search user..."
                      value={sellerUserQuery}
                      onChange={(e) => onSellerUserQueryChange(e.target.value)}
                      className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                    />
                    {sellerUserSuggestions.length > 0 && !sellerUserMongoId && (
                      <div className="mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-lg max-h-52 overflow-y-auto py-1">
                        {sellerUserSuggestions.map((u: any) => (
                          <button key={u._id} type="button" onClick={() => selectSellerUserSuggestion(u)}
                            className="w-full text-left px-3 py-2 hover:bg-[#F0FDF4] flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="text-[12px] font-bold text-slate-800 truncate">{u.fullname}</div>
                              <div className="text-[11px] text-slate-400 truncate">{u.email} · {u.phoneNumber}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Remittance ID</label>
                  <input
                    type="text"
                    placeholder="Remittance ID"
                    value={sellerRemittanceId}
                    onChange={(e) => setSellerRemittanceId(e.target.value)}
                    className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Status</label>
                  <select
                    value={selectedCodStatuses[0] || ''}
                    onChange={(e) => setSelectedCodStatuses(e.target.value ? [e.target.value] : [])}
                    className="w-full h-11 px-3 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white"
                  >
                    <option value="">All Statuses</option>
                    {STATUS_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                {isAdminView && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Bank file</label>
                    <select
                      value={selectedBankFileFilter[0] || ''}
                      onChange={(e) => setSelectedBankFileFilter(e.target.value ? [e.target.value] : [])}
                      className="w-full h-11 px-3 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white"
                    >
                      <option value="">All</option>
                      {BANK_FILE_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-[#E2E8F0] flex items-center gap-3 sticky bottom-0 bg-white">
                <button
                  onClick={() => { clearSellerRemittanceFilters(); setIsMobileSellerFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full border border-[#E2E8F0] text-[#475569] text-sm font-bold hover:bg-[#F8FAFC] transition-colors"
                >
                  Reset All
                </button>
                <button
                  onClick={() => { setSellerPage(1); fetchSellerRemittance(1); setIsMobileSellerFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full bg-[#009D64] text-white text-sm font-bold hover:bg-[#009B63] transition-colors shadow-sm"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Mobile Filters Bottom Sheet — Courier COD Remittance ── */}
      <AnimatePresence>
        {isMobileCourierFiltersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[140] md:hidden flex items-end justify-center"
            onClick={() => setIsMobileCourierFiltersOpen(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="bg-white rounded-t-3xl border-t border-[#E2E8F0] shadow-2xl w-full max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between sticky top-0 bg-white z-10">
                <h3 className="font-bold text-slate-800 text-base">Filters</h3>
                <button onClick={() => setIsMobileCourierFiltersOpen(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Date Range</label>
                  <GlassDateFilter
                    className="w-full [&_.glass-dropdown-trigger]:!w-full [&_.glass-dropdown-trigger]:!h-11 [&_.glass-dropdown-trigger]:!min-w-0 [&_.glass-dropdown-trigger]:!rounded-full"
                    startDate={courierCodDateStart}
                    endDate={courierCodDateEnd}
                    onDateChange={onCourierCodDateChange}
                    defaultStart={defStart}
                    defaultEnd={defEnd}
                  />
                </div>

                {isAdminView && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Search by name, email, or contact</label>
                    <input
                      type="text"
                      placeholder="Search user..."
                      value={courierUserQuery}
                      onChange={(e) => onCourierUserQueryChange(e.target.value)}
                      className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                    />
                    {courierUserSuggestions.length > 0 && !courierUserMongoId && (
                      <div className="mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-lg max-h-52 overflow-y-auto py-1">
                        {courierUserSuggestions.map((u: any) => (
                          <button key={u._id} type="button" onClick={() => selectCourierUserSuggestion(u)}
                            className="w-full text-left px-3 py-2 hover:bg-[#F0FDF4] flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="text-[12px] font-bold text-slate-800 truncate">{u.fullname}</div>
                              <div className="text-[11px] text-slate-400 truncate">{u.email} · {u.phoneNumber}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {!isAdminView && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Order Id</label>
                    <input
                      type="text"
                      placeholder="Order Id"
                      value={courierOrderId}
                      onChange={(e) => setCourierOrderId(e.target.value)}
                      className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                    />
                  </div>
                )}

                {!isAdminView && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">AWB Number</label>
                    <input
                      type="text"
                      placeholder="AWB Number"
                      value={courierAwb}
                      onChange={(e) => setCourierAwb(e.target.value)}
                      className="w-full h-11 px-4 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Status</label>
                  <select
                    value={selectedCourierCodStatuses[0] || ''}
                    onChange={(e) => setSelectedCourierCodStatuses(e.target.value ? [e.target.value] : [])}
                    className="w-full h-11 px-3 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white"
                  >
                    <option value="">All Statuses</option>
                    {STATUS_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Courier Service</label>
                  <select
                    value={selectedCourierCouriers[0] || ''}
                    onChange={(e) => setSelectedCourierCouriers(e.target.value ? [e.target.value] : [])}
                    className="w-full h-11 px-3 rounded-full border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white"
                  >
                    <option value="">All Couriers</option>
                    {courierCourierOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#E2E8F0] flex items-center gap-3 sticky bottom-0 bg-white">
                <button
                  onClick={() => { clearCourierRemittanceFilters(); setIsMobileCourierFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full border border-[#E2E8F0] text-[#475569] text-sm font-bold hover:bg-[#F8FAFC] transition-colors"
                >
                  Reset All
                </button>
                <button
                  onClick={() => { setCourierPage(1); fetchCourierRemittance(1); setIsMobileCourierFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full bg-[#009D64] text-white text-sm font-bold hover:bg-[#009B63] transition-colors shadow-sm"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Transfer COD Modal ── */}
      {showTransferModal && (
        <TransferCODModal
          userId={transferUserId}
          selectedRemittanceIds={transferIds}
          type={activeTab === 'Courier COD Remittance' ? 'courier' : 'seller'}
          onClose={() => { setShowTransferModal(false); setTransferUserId(''); setTransferIds([]); }}
          onSuccess={() => {
            if ((activeTab === 'Seller COD Remittance' || activeTab === 'COD Remittance')) fetchSellerRemittance(sellerPage);
            else if (activeTab === 'Courier COD Remittance') fetchCourierRemittance(courierPage);
          }}
        />
      )}

      {/* ── COD orders returned after delivery ── */}
      <CodReversalsModal
        open={showCodReversals}
        onClose={() => setShowCodReversals(false)}
        userId={isAdminView ? (sellerUserMongoId || undefined) : undefined}
        isAdmin={isAdminView}
      />

      {showBankHolidays && isAdminView && <BankHolidaysModal onClose={() => setShowBankHolidays(false)} />}
      {historyFor && isAdminView && (
        <PaymentHistoryModal
          remittanceId={historyFor.awb}
          seller={`${historyFor.userName || 'Seller'} (${historyFor.userId || '—'})`}
          status={historyFor.status}
          utr={historyFor.utr}
          paidBy={historyFor.paidBy}
          paidAt={historyFor.paidAt}
          paidVia={historyFor.paidVia}
          history={historyFor.paymentHistory}
          onClose={() => setHistoryFor(null)}
        />
      )}
      {reopenFor && isAdminView && (
        <ReopenRemittanceModal
          remittanceId={reopenFor.id}
          seller={reopenFor.seller}
          onClose={() => setReopenFor(null)}
          onDone={(message) => { setReopenFor(null); setSelectedCodOrders([]); showToast('success', message); fetchSellerRemittance(sellerPage); }}
        />
      )}
      <Toast toast={toast} onClose={closeToast} />
    </AdminLayout>
  );
}
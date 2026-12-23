import { appConfirm } from '../../components/ui/AppDialog';
﻿import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { money2 } from "../../utils/money";
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { Search, ChevronRight, Save, Filter, X, Upload, Download, Plus, Edit2, CheckCircle2, Truck, Hash, Layers, Crown, Star } from 'lucide-react';
import { RechargePlansDialog } from '../../components/ratePlans/RechargePlansDialog';
import { Toast } from '../../components/ui/Toast';
import { useToast } from '../../hooks/useToast';
import { motion, AnimatePresence } from 'framer-motion';
import { apiClient } from '../../services/apiClient';
import { GlassDropdown } from '../../components/ui/GlassDropdown';
import { TableLoader } from '../../components/ui/TableLoader';
import { StatusRibbon } from '../../components/ui/StatusRibbon';
import { DesktopPagination, usePagination } from '../../hooks/usePagination';
import { MobilePaginationBar } from '../../hooks/useMobilePaginationBar';
import { refreshNotifications } from '../../context/NotificationListContext';

// Red banner for a refused rate-card upload. Lists every row error right here: the admin panel has no
// notification bell, so "see notifications" pointed nowhere. Errors with the same reason are grouped
// ("Provider Shadowfax is either invalid or disabled — 16 rows: 16, 17, ...").
function UploadErrorBanner({ message, errors, onClose }: { message: string; errors: string[]; onClose: () => void }) {
  const [showAll, setShowAll] = useState(false);
  const groups: { reason: string; rows: string[] }[] = [];
  for (const e of errors) {
    const m = /^Row (\d+):\s*(.*)$/.exec(e);
    const reason = m ? m[2] : e;
    const g = groups.find((x) => x.reason === reason);
    if (g) { if (m) g.rows.push(m[1]); } else groups.push({ reason, rows: m ? [m[1]] : [] });
  }
  return (
    <div className="mx-4 md:mx-6 mt-3 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 font-medium">
      <div className="flex items-start justify-between gap-2">
        <span>{message}</span>
        <button onClick={onClose} aria-label="Close"><X className="w-4 h-4" /></button>
      </div>
      {groups.length > 0 && (
        <ul className="mt-2 space-y-1 list-disc pl-5 font-normal">
          {groups.map((g) => (
            <li key={g.reason}>
              {g.reason}
              {g.rows.length > 0 && (
                <span className="text-red-500"> — {g.rows.length === 1 ? `row ${g.rows[0]}` : `${g.rows.length} rows: ${g.rows.join(', ')}`}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {errors.length > 1 && groups.length < errors.length && (
        <button onClick={() => setShowAll((v) => !v)} className="mt-2 text-xs underline font-semibold">
          {showAll ? 'Hide row-by-row list' : `Show all ${errors.length} errors row by row`}
        </button>
      )}
      {showAll && (
        <ul className="mt-2 max-h-48 overflow-y-auto space-y-0.5 text-xs font-normal">
          {errors.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}
    </div>
  );
}

const STATUS_OPTIONS = [
  { label: 'Active', value: 'Active' },
  { label: 'Inactive', value: 'Inactive' },
];
const TYPE_OPTIONS = [
  { label: 'Domestic (Surface)', value: 'Domestic (Surface)' },
  { label: 'Domestic (Air)', value: 'Domestic (Air)' },
];

const getProviderLogo = (name: string) => {
  const n = (name || '').toLowerCase();
  if (n.includes('amazon')) return '/brands/amazon.png';
  if (n.includes('delhivery')) return '/brands/delhivery.png';
  if (n.includes('dtdc')) return '/brands/dtdc.png';
  if (n.includes('ekart')) return '/brands/ekart.png';
  if (n.includes('losung') || n.includes('lousung')) return '/brands/losung.jpg';
  if (n.includes('shadowfax')) return '/brands/shadowfax.png';
  if (n.includes('shiprocket')) return '/brands/shiprocket.jpg';
  if (n.includes('maruti')) return '/brands/shree_maruti.jpg';
  if (n.includes('xpress')) return '/brands/xpressbees.png';
  if (n.includes('nimbus')) return '/brands/nimbuspost.png';
  return '';
};

function ciGet(obj: Record<string, any> | undefined, key: string): any {
  if (!obj || !key) return undefined;
  if (obj[key] !== undefined) return obj[key];
  const lk = key.toLowerCase().trim();
  const hit = Object.keys(obj).find(k => k.toLowerCase().trim() === lk);
  return hit !== undefined ? obj[hit] : undefined;
}

function buildCostingRatesMap(
  rateCards: any[],
  svcs: any[]
): Record<string, Record<string, any>> {
  const map: Record<string, Record<string, any>> = {};
  rateCards.forEach((rc: any) => {
    const svcKey = (rc.courierServiceName || '').trim();
    const svc = svcs.find((s: any) => (s.name || '').trim() === svcKey);
    const provKey = (svc?.provider || '').trim();
    if (!provKey || !svcKey) return;
    const basic = rc.weightPriceBasic?.[0] || {};
    const add = rc.weightPriceAdditional?.[0] || {};
    if (!map[provKey]) map[provKey] = {};
    map[provKey][svcKey] = {
      _id: rc._id,
      isFlatRate: rc.isFlatRate || false,
      basicWeight: basic.weight != null ? String(basic.weight) : '',
      basicZoneA: basic.zoneA != null ? String(basic.zoneA) : '',
      basicZoneB: basic.zoneB != null ? String(basic.zoneB) : '',
      basicZoneC: basic.zoneC != null ? String(basic.zoneC) : '',
      basicZoneD: basic.zoneD != null ? String(basic.zoneD) : '',
      basicZoneE: basic.zoneE != null ? String(basic.zoneE) : '',
      addWeight: add.weight != null ? String(add.weight) : '',
      addZoneA: add.zoneA != null ? String(add.zoneA) : '',
      addZoneB: add.zoneB != null ? String(add.zoneB) : '',
      addZoneC: add.zoneC != null ? String(add.zoneC) : '',
      addZoneD: add.zoneD != null ? String(add.zoneD) : '',
      addZoneE: add.zoneE != null ? String(add.zoneE) : '',
      codCharge: rc.codCharge != null ? String(rc.codCharge) : '',
      codPercentage: rc.codPercent != null ? String(rc.codPercent) : '',
      status: rc.status || 'Active',
      shipmentType: rc.shipmentType || 'Forward',
      mode: rc.mode || '',
    };
  });
  return map;
}

function buildRatesMap(
  _providers: any[],
  _services: any[],
  rateCards: any[]
): Record<string, Record<string, Record<string, any>>> {
  const map: Record<string, Record<string, Record<string, any>>> = {};
  rateCards.forEach((rc: any) => {
    const provKey = (rc.courierProviderName || '').trim();
    const svcKey = (rc.courierServiceName || '').trim();
    if (!rc.plan || !provKey || !svcKey) return;
    const basic = rc.weightPriceBasic?.[0] || {};
    const add = rc.weightPriceAdditional?.[0] || {};
    if (!map[rc.plan]) map[rc.plan] = {};
    if (!map[rc.plan][provKey]) map[rc.plan][provKey] = {};
    map[rc.plan][provKey][svcKey] = {
      _id: rc._id,
      isFlatRate: rc.isFlatRate || false,
      basicWeight: basic.weight != null ? String(basic.weight) : '',
      basicZoneA: basic.zoneA != null ? String(basic.zoneA) : '',
      basicZoneB: basic.zoneB != null ? String(basic.zoneB) : '',
      basicZoneC: basic.zoneC != null ? String(basic.zoneC) : '',
      basicZoneD: basic.zoneD != null ? String(basic.zoneD) : '',
      basicZoneE: basic.zoneE != null ? String(basic.zoneE) : '',
      addWeight: add.weight != null ? String(add.weight) : '',
      addZoneA: add.zoneA != null ? String(add.zoneA) : '',
      addZoneB: add.zoneB != null ? String(add.zoneB) : '',
      addZoneC: add.zoneC != null ? String(add.zoneC) : '',
      addZoneD: add.zoneD != null ? String(add.zoneD) : '',
      addZoneE: add.zoneE != null ? String(add.zoneE) : '',
      codCharge: rc.codCharge != null ? String(rc.codCharge) : '',
      codPercentage: rc.codPercent != null ? String(rc.codPercent) : '',
      status: rc.status || 'Active',
      shipmentType: rc.shipmentType || 'Forward',
    };
  });
  return map;
}

export function AdminRateCard() {
  const [activeTab, setActiveTab] = useState<'management' | 'costing'>('management');

  const [plans, setPlans] = useState<string[]>([]);
  // The plan every newly registered seller gets ("Set as default"; none marked = Bronze)
  const [defaultPlan, setDefaultPlan] = useState('');
  const [settingDefault, setSettingDefault] = useState(false);
  const [providers, setProviders] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');
  // every row error of the last upload, listed under the red banner (the admin panel has no notification bell)
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);

  // ─── Applied filters (only these drive filteredProviders — set by Apply/Clear All) ──
  const [appliedSearch, setAppliedSearch] = useState('');
  const [appliedStatus, setAppliedStatus] = useState<string[]>([]);
  const [appliedType, setAppliedType] = useState<string[]>([]);

  // ─── Global search from admin header navbar ──────────────────────────────────
  const [globalSearch, setGlobalSearch] = useState('');

  const [selectedPlan, setSelectedPlan] = useState('');
  const [isPlanDropdownOpen, setIsPlanDropdownOpen] = useState(false);
  const [mobilePlanDropdownPos, setMobilePlanDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const mobilePlanTriggerRef = useRef<HTMLButtonElement>(null);
  const [expandedProviderId, setExpandedProviderId] = useState<string | null>(null);
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  const [addPlanModal, setAddPlanModal] = useState(false);
  const [showRechargePlans, setShowRechargePlans] = useState(false);
  const { toast: rpToast, showToast: showRpToast, closeToast: closeRpToast } = useToast();
  const [newPlanName, setNewPlanName] = useState('');
  const [addingPlan, setAddingPlan] = useState(false);
  const [planError, setPlanError] = useState('');

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState('');

  const emptyAddRateForm = {
    plan: '', providerName: '', serviceName: '',
    basicWeight: '', basicZoneA: '', basicZoneB: '', basicZoneC: '', basicZoneD: '', basicZoneE: '',
    addWeight: '', addZoneA: '', addZoneB: '', addZoneC: '', addZoneD: '', addZoneE: '',
    codCharge: '', codPercentage: '', isFlatRate: false, status: 'Active',
  };
  const [addRateModal, setAddRateModal] = useState(false);
  const [addRateForm, setAddRateForm] = useState(emptyAddRateForm);
  const [addRateError, setAddRateError] = useState('');
  const [addingRate, setAddingRate] = useState(false);

  const [ratesMap, setRatesMap] = useState<Record<string, Record<string, Record<string, any>>>>({});

  // ─── Costing Rate Card tab ─────────────────────────────────────────────────────
  // Reuses the same providers/services state as the Management tab.
  // costingRatesMap is keyed by providerName → serviceName (no plan dimension).
  // Endpoint: GET /costingRate/getAll  POST /costingRate/save  PUT /costingRate/update/:id
  const [costingRatesMap, setCostingRatesMap] = useState<Record<string, Record<string, any>>>({});

  const [costingSearch, setCostingSearch] = useState('');
  const [costingStatusFilter, setCostingStatusFilter] = useState<string[]>([]);
  const [costingTypeFilter, setCostingTypeFilter] = useState<string[]>([]);
  const [costingAppliedSearch, setCostingAppliedSearch] = useState('');
  const [costingAppliedStatus, setCostingAppliedStatus] = useState<string[]>([]);
  const [costingAppliedType, setCostingAppliedType] = useState<string[]>([]);
  const [isCostingMobileFiltersOpen, setIsCostingMobileFiltersOpen] = useState(false);
  const [expandedCostingProviderId, setExpandedCostingProviderId] = useState<string | null>(null);
  const [editingCostingProviderId, setEditingCostingProviderId] = useState<string | null>(null);
  const [costingSaveError, setCostingSaveError] = useState('');
  const [costingUploadErrors, setCostingUploadErrors] = useState<string[]>([]);
  const [costingSavingId, setCostingSavingId] = useState<string | null>(null);
  const [costingUploading, setCostingUploading] = useState(false);
  const [costingUploadSuccess, setCostingUploadSuccess] = useState('');
  const costingUploadInputRef = useRef<HTMLInputElement>(null);

  const emptyAddCostingRateForm = {
    providerName: '', serviceName: '',
    basicWeight: '', basicZoneA: '', basicZoneB: '', basicZoneC: '', basicZoneD: '', basicZoneE: '',
    addWeight: '', addZoneA: '', addZoneB: '', addZoneC: '', addZoneD: '', addZoneE: '',
    codCharge: '', codPercentage: '', isFlatRate: false, status: 'Active',
  };
  const [addCostingRateModal, setAddCostingRateModal] = useState(false);
  const [addCostingRateForm, setAddCostingRateForm] = useState(emptyAddCostingRateForm);
  const [addCostingRateError, setAddCostingRateError] = useState('');

  const costingServicesGrouped = services.reduce((acc: Record<string, any[]>, svc: any) => {
    const key = svc.provider;
    if (!acc[key]) acc[key] = [];
    acc[key].push(svc);
    return acc;
  }, {});

  const applyCostingFilters = () => {
    setCostingAppliedSearch(costingSearch);
    setCostingAppliedStatus(costingStatusFilter);
    setCostingAppliedType(costingTypeFilter);
  };

  const resetCostingFilters = () => {
    setCostingSearch('');
    setCostingStatusFilter([]);
    setCostingTypeFilter([]);
    setCostingAppliedSearch('');
    setCostingAppliedStatus([]);
    setCostingAppliedType([]);
  };

  const hasActiveCostingFilters = !!(costingSearch || costingStatusFilter.length || costingTypeFilter.length);

  const filteredCostingProviders = providers.filter((p) => {
    const search = costingAppliedSearch;
    const matchesSearch = (p.courierName || '').toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      costingAppliedStatus.length === 0 ||
      (costingAppliedStatus.includes('Active') && p.status === 'Enable') ||
      (costingAppliedStatus.includes('Inactive') && p.status === 'Disable');
    const provSvcs: any[] = costingServicesGrouped[p.courierName] || [];
    const matchesType =
      costingAppliedType.length === 0 ||
      (costingAppliedType.includes('Domestic (Surface)') && provSvcs.some((s: any) => (s.courierType || '').toLowerCase().includes('surface'))) ||
      (costingAppliedType.includes('Domestic (Air)') && provSvcs.some((s: any) => (s.courierType || '').toLowerCase().includes('air')));
    return matchesSearch && matchesStatus && matchesType;
  });

  const handleDownloadCostingTemplate = async () => {
    try {
      const res = await apiClient.get('/costingRate/download-excel', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'costing-rate-card-template.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setCostingSaveError('Failed to download template');
    }
  };

  // Changing an existing cost reprices every seller of that service, so it is confirmed in a popup first
  const [costingConfirm, setCostingConfirm] = useState<{ changedServices: string[]; rateCards: number; plans: number; run: () => Promise<void> } | null>(null);
  const [costingConfirmBusy, setCostingConfirmBusy] = useState(false);

  const handleCostingUpload = async (file: File, confirmed = false) => {
    setCostingUploading(true);
    setCostingSaveError('');
    setCostingUploadErrors([]);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (confirmed) formData.append('confirmed', 'true');
      const res = await apiClient.post('/costingRate/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const { message, errors, needsConfirm, changedServices, rateCards, plans } = res.data || {};
      if (needsConfirm) {
        // nothing was saved: ask, then send the same file again
        setCostingConfirm({ changedServices, rateCards, plans, run: () => handleCostingUpload(file, true) });
      } else if (errors?.length) {
        setCostingSaveError(message || 'Upload failed');
        setCostingUploadErrors(errors);
      } else {
        const fresh = await apiClient.get('/costingRate/getAll');
        setCostingRatesMap(buildCostingRatesMap(fresh.data.costingRateCards || [], services));
        setCostingUploadSuccess(message || 'Costing rate card uploaded successfully!');
        setTimeout(() => setCostingUploadSuccess(''), 6000);
      }
    } catch (err: any) {
      setCostingSaveError(err?.response?.data?.message || 'Upload failed');
    } finally {
      refreshNotifications();
      setCostingUploading(false);
    }
  };

  const [addingCostingRate, setAddingCostingRate] = useState(false);

  const handleAddCostingRateCard = async (confirmed = false) => {
    if (!addCostingRateForm.providerName || !addCostingRateForm.serviceName) {
      setAddCostingRateError('Provider and service are required');
      return;
    }
    setAddingCostingRate(true);
    setAddCostingRateError('');
    try {
      const svc = services.find((s: any) => s.name === addCostingRateForm.serviceName);
      const payload = {
        courierServiceName: addCostingRateForm.serviceName,
        mode: svc?.courierType || '',
        status: addCostingRateForm.status,
        shipmentType: 'Forward',
        weightPriceBasic: [{ weight: parseFloat(addCostingRateForm.basicWeight)||0, zoneA: parseFloat(addCostingRateForm.basicZoneA)||0, zoneB: parseFloat(addCostingRateForm.basicZoneB)||0, zoneC: parseFloat(addCostingRateForm.basicZoneC)||0, zoneD: parseFloat(addCostingRateForm.basicZoneD)||0, zoneE: parseFloat(addCostingRateForm.basicZoneE)||0 }],
        weightPriceAdditional: [{ weight: parseFloat(addCostingRateForm.addWeight)||0, zoneA: parseFloat(addCostingRateForm.addZoneA)||0, zoneB: parseFloat(addCostingRateForm.addZoneB)||0, zoneC: parseFloat(addCostingRateForm.addZoneC)||0, zoneD: parseFloat(addCostingRateForm.addZoneD)||0, zoneE: parseFloat(addCostingRateForm.addZoneE)||0 }],
        codPercent: parseFloat(addCostingRateForm.codPercentage)||0,
        codCharge: parseFloat(addCostingRateForm.codCharge)||0,
        isFlatRate: addCostingRateForm.isFlatRate === true,
        confirmed,
      };
      const saved = await apiClient.post('/costingRate/save', payload);
      if (saved.data?.needsConfirm) {
        // this service already has a costing rate: nothing was saved, ask first
        const { changedServices, rateCards, plans } = saved.data;
        setCostingConfirm({ changedServices, rateCards, plans, run: () => handleAddCostingRateCard(true) });
        return;
      }
      const fresh = await apiClient.get('/costingRate/getAll');
      setCostingRatesMap(buildCostingRatesMap(fresh.data.costingRateCards || [], services));
      setAddCostingRateModal(false);
    } catch (err: any) {
      setAddCostingRateError(err?.response?.data?.message || 'Failed to save costing rate card');
    } finally {
      setAddingCostingRate(false);
    }
  };

  const handleCostingRateChange = (provKey: string, svcKey: string, field: string, value: any) => {
    setCostingRatesMap(prev => {
      const providerRates = prev[provKey] || {};
      const serviceRates = providerRates[svcKey] || {};
      let updated = { ...serviceRates, [field]: value };
      if (field === 'isFlatRate' && value === true) {
        updated.codCharge = '0';
        updated.codPercentage = '0';
      }
      return { ...prev, [provKey]: { ...providerRates, [svcKey]: updated } };
    });
  };

  const handleSaveCostingRates = async (provider: any, confirmed = false) => {
    setCostingSavingId(provider._id);
    setCostingSaveError('');
    try {
      const provKey = (provider.courierName || '').trim();
      const svcs: any[] = costingServicesGrouped[provKey] || [];
      const toSave: { rate: any; payload: any }[] = [];
      for (const svc of svcs) {
        const svcKey = (svc.name || '').trim();
        const rate = costingRatesMap[provKey]?.[svcKey];
        if (!rate) continue;
        const payload = {
          courierServiceName: svcKey,
          mode: svc.courierType || '',
          status: rate.status || 'Active',
          shipmentType: rate.shipmentType || 'Forward',
          weightPriceBasic: [{ weight: parseFloat(rate.basicWeight)||0, zoneA: parseFloat(rate.basicZoneA)||0, zoneB: parseFloat(rate.basicZoneB)||0, zoneC: parseFloat(rate.basicZoneC)||0, zoneD: parseFloat(rate.basicZoneD)||0, zoneE: parseFloat(rate.basicZoneE)||0 }],
          weightPriceAdditional: [{ weight: parseFloat(rate.addWeight)||0, zoneA: parseFloat(rate.addZoneA)||0, zoneB: parseFloat(rate.addZoneB)||0, zoneC: parseFloat(rate.addZoneC)||0, zoneD: parseFloat(rate.addZoneD)||0, zoneE: parseFloat(rate.addZoneE)||0 }],
          codPercent: parseFloat(rate.codPercentage)||0,
          codCharge: parseFloat(rate.codCharge)||0,
          isFlatRate: rate.isFlatRate === true,
          confirmed: true, // sent only after the check below (or the popup) has passed
        };
        toSave.push({ rate, payload });
      }
      // Ask once for the whole provider, before anything is saved
      if (!confirmed) {
        const check = await apiClient.post('/costingRate/check', { cards: toSave.map((s) => s.payload) });
        if (check.data?.needsConfirm) {
          const { changedServices, rateCards, plans } = check.data;
          setCostingConfirm({ changedServices, rateCards, plans, run: () => handleSaveCostingRates(provider, true) });
          return;
        }
      }
      for (const { rate, payload } of toSave) {
        if (rate._id && !String(rate._id).startsWith('cst-rate-')) {
          await apiClient.put(`/costingRate/update/${rate._id}`, payload);
        } else {
          await apiClient.post('/costingRate/save', payload);
        }
      }
      const fresh = await apiClient.get('/costingRate/getAll');
      setCostingRatesMap(buildCostingRatesMap(fresh.data.costingRateCards || [], services));
      setEditingCostingProviderId(null);
      setExpandedCostingProviderId(null);
    } catch (err: any) {
      setCostingSaveError(err?.response?.data?.message || 'Failed to save costing rates');
    } finally {
      setCostingSavingId(null);
    }
  };

  // ─── Global search listener (navbar search bar) ──────────────────────────────
  useEffect(() => {
    const handleSearch = (e: Event) => {
      const q = ((e as CustomEvent).detail || '').toLowerCase();
      setGlobalSearch(q);
    };
    window.addEventListener('admin-search', handleSearch);
    setGlobalSearch(((window as any).__adminSearchQuery || '').toLowerCase());
    return () => window.removeEventListener('admin-search', handleSearch);
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      const [plansRes, providersRes, servicesRes, rateCardsRes, costingRes] = await Promise.allSettled([
        apiClient.get('/saveRate/getPlanNames'),
        apiClient.get('/allCourier/couriers'),
        apiClient.get('/courierServices/couriers'),
        apiClient.get('/saveRate/getRateCard'),
        apiClient.get('/costingRate/getAll'),
      ]);

      const fetchedProviders: any[] = providersRes.status === 'fulfilled' && Array.isArray(providersRes.value.data)
        ? providersRes.value.data : [];
      const fetchedServices: any[] = servicesRes.status === 'fulfilled' && Array.isArray(servicesRes.value.data)
        ? servicesRes.value.data : [];
      const fetchedCards: any[] = rateCardsRes.status === 'fulfilled'
        ? (rateCardsRes.value.data.rateCards || []) : [];
      const fetchedCostingCards: any[] = costingRes.status === 'fulfilled'
        ? (costingRes.value.data.costingRateCards || []) : [];

      const namedPlans: string[] = plansRes.status === 'fulfilled'
        ? (plansRes.value.data.planNames || []) : [];
      const cardPlans: string[] = [...new Set(fetchedCards.map((rc: any) => rc.plan).filter(Boolean))] as string[];
      const fetchedPlans: string[] = [...new Set([...cardPlans, ...namedPlans])];

      setPlans(fetchedPlans);
      if (plansRes.status === 'fulfilled') setDefaultPlan(plansRes.value.data.defaultPlan || '');
      setProviders(fetchedProviders);
      setServices(fetchedServices);
      if (fetchedPlans.length > 0) setSelectedPlan(fetchedPlans[0]);
      setRatesMap(buildRatesMap(fetchedProviders, fetchedServices, fetchedCards));
      setCostingRatesMap(buildCostingRatesMap(fetchedCostingCards, fetchedServices));
      setLoading(false);
    };
    init();
  }, []);

  const servicesGrouped = services.reduce((acc: Record<string, any[]>, svc: any) => {
    const key = svc.provider;
    if (!acc[key]) acc[key] = [];
    acc[key].push(svc);
    return acc;
  }, {});

  const handleRateChange = (provKey: string, svcKey: string, field: string, value: any) => {
    setRatesMap(prev => {
      const planRates = prev[selectedPlan] || {};
      const storedProvKey = Object.keys(planRates).find(k => k.toLowerCase().trim() === provKey.toLowerCase().trim()) ?? provKey;
      const providerRates = planRates[storedProvKey] || {};
      const storedSvcKey = Object.keys(providerRates).find(k => k.toLowerCase().trim() === svcKey.toLowerCase().trim()) ?? svcKey;
      const serviceRates = providerRates[storedSvcKey] || {};
      let updated = { ...serviceRates, [field]: value };
      if (field === 'isFlatRate' && value === true) {
        updated.codCharge = '0';
        updated.codPercentage = '0';
      }
      return {
        ...prev,
        [selectedPlan]: {
          ...planRates,
          [storedProvKey]: { ...providerRates, [storedSvcKey]: updated },
        },
      };
    });
  };

  const handleSaveRates = async (provider: any) => {
    if (!selectedPlan) { setSaveError('Please select a plan first'); return; }
    const provKey = (provider.courierName || provider.courierProvider || '').trim();
    const providerRates = ciGet(ratesMap[selectedPlan], provKey) || {};
    const providerServices: any[] = servicesGrouped[provider.courierName] || servicesGrouped[provider.courierProvider] || [];

    setSavingId(provider._id);
    setSaveError('');

    try {
      const saves = providerServices
        .filter((svc: any) => {
          const r = ciGet(providerRates, (svc.name || '').trim()) || {};
          return r.basicWeight !== '' && r.basicWeight != null;
        })
        .map(async (svc: any) => {
          const r = ciGet(providerRates, (svc.name || '').trim()) || {};
          const payload = {
            plan: selectedPlan,
            courierProviderName: svc.provider,
            courierServiceName: svc.name,
            mode: svc.courierType || 'Domestic (Surface)',
            status: r.status || 'Active',
            shipmentType: r.shipmentType || 'Forward',
            isFlatRate: r.isFlatRate || false,
            weightPriceBasic: [{ weight: parseFloat(r.basicWeight)||0, zoneA: parseFloat(r.basicZoneA)||0, zoneB: parseFloat(r.basicZoneB)||0, zoneC: parseFloat(r.basicZoneC)||0, zoneD: parseFloat(r.basicZoneD)||0, zoneE: parseFloat(r.basicZoneE)||0 }],
            weightPriceAdditional: [{ weight: parseFloat(r.addWeight)||0, zoneA: parseFloat(r.addZoneA)||0, zoneB: parseFloat(r.addZoneB)||0, zoneC: parseFloat(r.addZoneC)||0, zoneD: parseFloat(r.addZoneD)||0, zoneE: parseFloat(r.addZoneE)||0 }],
            codPercent: parseFloat(r.codPercentage) || 0,
            codCharge: parseFloat(r.codCharge) || 0,
          };
          if (r._id) return apiClient.put(`/saveRate/updateRateCard/${r._id}`, payload);
          return apiClient.post('/saveRate/saveB2CRate', payload);
        });

      await Promise.all(saves);
      const fresh = await apiClient.get('/saveRate/getRateCard');
      const freshCards: any[] = fresh.data.rateCards || [];
      setRatesMap(buildRatesMap(providers, services, freshCards));
      setEditingProviderId(null);
      setExpandedProviderId(null);
    } catch (err: any) {
      setSaveError(err?.response?.data?.message || 'Failed to save rates');
    } finally {
      setSavingId(null);
    }
  };

  const handleAddPlan = async () => {
    if (!newPlanName.trim()) { setPlanError('Plan name is required'); return; }
    setAddingPlan(true);
    setPlanError('');
    try {
      await apiClient.post('/saveRate/createPlanName', { planName: newPlanName.trim() });
      const res = await apiClient.get('/saveRate/getPlanNames');
      const namedPlans: string[] = res.data.planNames || [];
      const cardPlans = [...new Set(Object.keys(ratesMap))] as string[];
      setPlans([...new Set([...cardPlans, ...namedPlans])]);
      setDefaultPlan(res.data.defaultPlan || '');
      setNewPlanName('');
      setAddPlanModal(false);
    } catch (err: any) {
      setPlanError(err?.response?.data?.message || 'Failed to create plan');
    } finally {
      setAddingPlan(false);
    }
  };

  // Make `plan` the one new sellers get at registration. Existing sellers keep their plans.
  const handleSetDefaultPlan = async (plan: string) => {
    if (!plan || plan === defaultPlan || settingDefault) return;
    if (!await appConfirm(`Give every newly registered seller the "${plan}" plan?\n\nExisting sellers keep their current plans.`)) return;
    setSettingDefault(true);
    setSaveError('');
    setUploadSuccess('');
    try {
      const res = await apiClient.post('/saveRate/setDefaultPlan', { planName: plan });
      setDefaultPlan(res.data?.defaultPlan || plan);
      setUploadSuccess(res.data?.message || `New sellers will now get the "${plan}" plan.`);
    } catch (err: any) {
      setSaveError(err?.response?.data?.message || 'Could not set the default plan.');
    } finally {
      setSettingDefault(false);
    }
  };

  const DefaultBadge = () => (
    <span className="ml-2 shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
      <Star className="w-2.5 h-2.5 fill-current" /> Default
    </span>
  );

  const handleUpload = async (file: File) => {
    setUploading(true);
    setUploadSuccess('');
    setSaveError('');
    setUploadErrors([]);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiClient.post('/saveRate/uploadRatecard', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const { message, errors } = res.data || {};
      if (errors?.length) {
        setSaveError(message || 'Upload failed');
        setUploadErrors(errors);
      } else {
        const fresh = await apiClient.get('/saveRate/getRateCard');
        const freshCards: any[] = fresh.data.rateCards || [];
        setRatesMap(buildRatesMap(providers, services, freshCards));
        setUploadSuccess(message || 'Rate card uploaded successfully!');
        setTimeout(() => setUploadSuccess(''), 6000);
      }
    } catch (err: any) {
      setSaveError(err?.response?.data?.error || err?.response?.data?.message || 'Upload failed');
    } finally {
      refreshNotifications();
      setUploading(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await apiClient.get('/saveRate/download-excel', { params: selectedPlan ? { plan: selectedPlan } : undefined, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'rate-card-template.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setSaveError('Failed to download template');
    }
  };

  const handleAddRateCard = async () => {
    if (!addRateForm.plan || !addRateForm.providerName || !addRateForm.serviceName) {
      setAddRateError('Plan, provider, and service are required');
      return;
    }
    setAddingRate(true);
    setAddRateError('');
    try {
      const svc = services.find((s: any) => s.name === addRateForm.serviceName);
      const payload = {
        plan: addRateForm.plan,
        courierProviderName: addRateForm.providerName,
        courierServiceName: addRateForm.serviceName,
        mode: svc?.courierType || 'Domestic (Surface)',
        status: addRateForm.status,
        shipmentType: 'Forward',
        isFlatRate: addRateForm.isFlatRate,
        weightPriceBasic: [{ weight: parseFloat(addRateForm.basicWeight)||0, zoneA: parseFloat(addRateForm.basicZoneA)||0, zoneB: parseFloat(addRateForm.basicZoneB)||0, zoneC: parseFloat(addRateForm.basicZoneC)||0, zoneD: parseFloat(addRateForm.basicZoneD)||0, zoneE: parseFloat(addRateForm.basicZoneE)||0 }],
        weightPriceAdditional: [{ weight: parseFloat(addRateForm.addWeight)||0, zoneA: parseFloat(addRateForm.addZoneA)||0, zoneB: parseFloat(addRateForm.addZoneB)||0, zoneC: parseFloat(addRateForm.addZoneC)||0, zoneD: parseFloat(addRateForm.addZoneD)||0, zoneE: parseFloat(addRateForm.addZoneE)||0 }],
        codPercent: parseFloat(addRateForm.codPercentage)||0,
        codCharge: parseFloat(addRateForm.codCharge)||0,
      };
      await apiClient.post('/saveRate/saveB2CRate', payload);
      const fresh = await apiClient.get('/saveRate/getRateCard');
      setRatesMap(buildRatesMap(providers, services, fresh.data.rateCards || []));
      setAddRateModal(false);
    } catch (err: any) {
      setAddRateError(err?.response?.data?.message || 'Failed to save rate card');
    } finally {
      setAddingRate(false);
    }
  };

  // ─── Apply / reset filters ──────────────────────────────────────────────────
  const applyFilters = () => {
    setAppliedSearch(searchQuery);
    setAppliedStatus(statusFilter);
    setAppliedType(typeFilter);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter([]);
    setTypeFilter([]);
    setAppliedSearch('');
    setAppliedStatus([]);
    setAppliedType([]);
  };

  const hasActiveFilters = !!(searchQuery || statusFilter.length || typeFilter.length);

  const filteredProviders = providers.filter(p => {
    const search = globalSearch || appliedSearch;
    const matchesSearch = (p.courierName || '').toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      appliedStatus.length === 0 ||
      (appliedStatus.includes('Active') && p.status === 'Enable') ||
      (appliedStatus.includes('Inactive') && p.status === 'Disable');
    const provSvcs: any[] = servicesGrouped[p.courierName] || servicesGrouped[p.courierProvider] || [];
    const matchesType =
      appliedType.length === 0 ||
      (appliedType.includes('Domestic (Surface)') && provSvcs.some((s: any) => (s.courierType || '').toLowerCase().includes('surface'))) ||
      (appliedType.includes('Domestic (Air)') && provSvcs.some((s: any) => (s.courierType || '').toLowerCase().includes('air')));
    return matchesSearch && matchesStatus && matchesType;
  });

  const Spinner = () => (
    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
    </svg>
  );

  const RoText = ({ val, prefix = '', suffix = '' }: { val?: string; prefix?: string; suffix?: string }) =>
    val ? <span className="text-[13px] font-semibold text-[#0F172A]">{prefix}{val}{suffix}</span>
         : <span className="text-[#CBD5E1] text-[13px]">—</span>;

  return (
    <AdminLayout>
      <div className="flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-white">
        <div className="bg-white relative z-50 shrink-0">

        {/* Header Tabs */}
        <div className="hidden md:block px-4 md:px-6 py-2 border-b border-[#E2E8F0]">
          <div className="flex gap-1 items-center bg-[#F7FEFC] rounded-full p-1.5 w-fit overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveTab('management')}
              className={`px-4 py-2 text-[13px] font-bold rounded-full whitespace-nowrap transition-colors ${activeTab === 'management' ? 'text-[#00A86B] underline underline-offset-4 decoration-2' : 'text-[#64748B] hover:text-[#0F172A]'}`}
            >
              Rate Card Management
            </button>
            <button
              onClick={() => setActiveTab('costing')}
              className={`px-4 py-2 text-[13px] font-bold rounded-full whitespace-nowrap transition-colors ${activeTab === 'costing' ? 'text-[#00A86B] underline underline-offset-4 decoration-2' : 'text-[#64748B] hover:text-[#0F172A]'}`}
            >
              Costing Rate Card
            </button>
          </div>
        </div>

        {/* Mobile Tabs */}
        <div className="md:hidden px-3 py-2 border-b border-[#E2E8F0] bg-white">
          <div className="flex gap-1 items-center bg-[#F7FEFC] rounded-full p-1.5">
            <button
              onClick={() => setActiveTab('management')}
              className={`flex-1 px-3 py-2 text-[12.5px] font-bold rounded-full whitespace-nowrap transition-colors ${activeTab === 'management' ? 'text-[#00A86B] bg-white shadow-sm' : 'text-[#64748B]'}`}
            >
              Rate Card
            </button>
            <button
              onClick={() => setActiveTab('costing')}
              className={`flex-1 px-3 py-2 text-[12.5px] font-bold rounded-full whitespace-nowrap transition-colors ${activeTab === 'costing' ? 'text-[#00A86B] bg-white shadow-sm' : 'text-[#64748B]'}`}
            >
              Costing Rate Card
            </button>
          </div>
        </div>

        {activeTab === 'management' && <>
        {uploadSuccess && (
          <div className="mx-4 md:mx-6 mt-3 px-4 py-3 bg-green-50 border border-green-200 rounded-xl text-sm text-green-600 font-medium">
            {uploadSuccess}
          </div>
        )}
        {saveError && (
          <UploadErrorBanner message={saveError} errors={uploadErrors} onClose={() => { setSaveError(''); setUploadErrors([]); }} />
        )}

        {/* Filters & Actions — desktop */}
        <div className="hidden md:flex py-3 px-6 border-b border-[#CBD5F5] flex-wrap items-center gap-3 bg-[#F8FAFC]/50">
          <input
            type="text"
            placeholder="Search by courier name"
            className="glass-search-input w-[220px] shrink-0"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          />

          <GlassDropdown
            label="Status"
            options={STATUS_OPTIONS}
            selected={statusFilter}
            onChange={setStatusFilter}
            placeholder="Search status..."
            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
          />

          <GlassDropdown
            label="Type"
            options={TYPE_OPTIONS}
            selected={typeFilter}
            onChange={setTypeFilter}
            placeholder="Search type..."
            icon={<Truck className="w-3.5 h-3.5" />}
          />

          {/* Plan Dropdown */}
          <div className="relative min-w-[220px] shrink-0">
            <button
              onClick={() => setIsPlanDropdownOpen(!isPlanDropdownOpen)}
              className={`w-full h-9 px-4 border rounded-full text-xs font-bold transition-all flex items-center justify-between ${isPlanDropdownOpen ? 'border-[#00A86B] ring-1 ring-[#00A86B]/20 bg-white text-[#00A86B]' : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#00A86B] hover:text-[#00A86B]'}`}
            >
              <span className="truncate pr-2">{selectedPlan || 'Select Plan'}</span>
              <motion.div animate={{ rotate: isPlanDropdownOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
              </motion.div>
            </button>
            <AnimatePresence>
              {isPlanDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setIsPlanDropdownOpen(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    transition={{ duration: 0.15, ease: 'easeOut' }}
                    className="absolute top-[calc(100%+8px)] left-0 w-full bg-white border border-[#E2E8F0] rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.1)] z-20 overflow-hidden py-1.5"
                  >
                    <div className="max-h-[280px] overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
                      {plans.map(plan => (
                        <button key={plan} onClick={() => { setSelectedPlan(plan); setIsPlanDropdownOpen(false); }}
                          className={`w-full text-left px-4 py-2.5 text-[13px] transition-colors flex items-center justify-between ${selectedPlan === plan ? 'bg-[#F0FDF4] text-[#00A86B] font-bold' : 'text-[#475569] font-semibold hover:bg-[#F8FAFC] hover:text-[#0F172A]'}`}>
                          <span className="truncate flex items-center">{plan}{plan === defaultPlan && <DefaultBadge />}</span>
                          {selectedPlan === plan && <svg className="w-4 h-4 text-[#00A86B] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* Default plan for new sellers */}
          {selectedPlan && (selectedPlan === defaultPlan ? (
            <span title="Every newly registered seller gets this plan"
              className="h-9 px-3 shrink-0 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold inline-flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 fill-current" /> Default for new sellers
            </span>
          ) : (
            <button onClick={() => handleSetDefaultPlan(selectedPlan)} disabled={settingDefault}
              title={`Give every newly registered seller the "${selectedPlan}" plan`}
              className="h-9 px-3 shrink-0 rounded-full border border-[#E2E8F0] bg-white text-[#475569] text-xs font-bold hover:border-amber-300 hover:text-amber-700 transition-colors inline-flex items-center gap-1.5 disabled:opacity-60">
              {settingDefault ? <Spinner /> : <Star className="w-3.5 h-3.5" />} Set as default
            </button>
          ))}

          <button
            onClick={applyFilters}
            className="py-2 px-4 shrink-0 rounded-[32px] bg-[#009D64] border border-[#009D64] text-white text-xs font-medium leading-[18px] hover:bg-[#008a57] transition-colors cursor-pointer"
          >
            Apply Filters
          </button>

          {hasActiveFilters && (
            <button onClick={resetFilters}
              className="py-2 px-4 shrink-0 rounded-[32px] border border-red-200 text-red-500 text-xs font-medium leading-[18px] hover:bg-red-50 transition-colors cursor-pointer">
              Clear All
            </button>
          )}

          <div className="ml-auto flex items-center gap-2 flex-wrap">
            <button
              onClick={handleDownloadTemplate}
              className="flex items-center gap-1.5 h-9 px-4 shrink-0 rounded-full border border-[#E2E8F0] bg-white text-[#475569] text-xs font-bold hover:bg-[#F8FAFC] transition-colors shadow-sm"
            >
              <Download className="w-3.5 h-3.5" /> Template
            </button>
            <label className={`flex items-center gap-1.5 h-9 px-4 shrink-0 rounded-full border border-[#E2E8F0] bg-white text-[#475569] text-xs font-bold hover:bg-[#F8FAFC] transition-colors shadow-sm cursor-pointer ${uploading ? 'opacity-60 pointer-events-none' : ''}`}>
              {uploading ? <><Spinner /> Uploading...</> : <><Upload className="w-3.5 h-3.5" /> Upload</>}
              <input
                ref={uploadInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                disabled={uploading}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) { handleUpload(f); e.target.value = ''; } }}
              />
            </label>
            <button
              onClick={() => setShowRechargePlans(true)}
              className="flex items-center gap-1.5 h-9 px-4 shrink-0 rounded-full border border-[#E2E8F0] bg-white text-[#475569] text-xs font-bold hover:bg-[#F8FAFC] transition-colors shadow-sm"
            >
              <Crown className="w-3.5 h-3.5 text-amber-500" /> Automatic Plans
            </button>
            <button
              onClick={() => { setNewPlanName(''); setPlanError(''); setAddPlanModal(true); }}
              className="flex items-center gap-1.5 h-9 px-4 shrink-0 rounded-full border border-[#00A86B] text-[#00A86B] text-xs font-bold hover:bg-[#F0FDF4] transition-colors shadow-sm bg-white"
            >
              <Plus className="w-3.5 h-3.5" /> Add Plan
            </button>
            <button
              onClick={() => { setAddRateForm({ ...emptyAddRateForm, plan: selectedPlan || plans[0] || '' }); setAddRateError(''); setAddRateModal(true); }}
              className="flex items-center gap-1.5 h-9 px-4 shrink-0 rounded-full bg-[#00A86B] text-white text-xs font-bold hover:bg-[#009B63] transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Add Rate Card
            </button>
          </div>
        </div>

        {/* Search + Filter — mobile (matches Orders page) */}
        <div className="md:hidden relative z-[60] px-3 py-2.5 border-b border-[#E2E8F0] flex items-center gap-2 bg-white shrink-0">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
            <input
              type="text"
              placeholder="Search by courier name"
              className="w-full h-9 pl-9 pr-3 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-sm outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 text-[#0F172A] placeholder:text-[#94A3B8] transition-all"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
            />
          </div>
          <button
            onClick={() => setIsMobileFiltersOpen(true)}
            className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#475569] bg-white shrink-0"
          >
            <Filter className="w-4 h-4" />
          </button>
        </div>

        {/* Actions — mobile, icon-only circular buttons */}
        <div className="md:hidden px-3 py-2.5 border-b border-[#E2E8F0] flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button onClick={handleDownloadTemplate} title="Download Template"
            className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-white text-[#475569] flex items-center justify-center shrink-0">
            <Download className="w-4 h-4" />
          </button>
          <label title="Upload Rate Card" className={`w-9 h-9 rounded-full border border-[#E2E8F0] bg-white text-[#475569] flex items-center justify-center shrink-0 cursor-pointer ${uploading ? 'opacity-60 pointer-events-none' : ''}`}>
            {uploading ? <Spinner /> : <Upload className="w-4 h-4" />}
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={uploading}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) { handleUpload(f); e.target.value = ''; } }} />
          </label>
          {selectedPlan && (
            <button onClick={() => handleSetDefaultPlan(selectedPlan)} disabled={settingDefault || selectedPlan === defaultPlan}
              title={selectedPlan === defaultPlan ? 'Default plan for new sellers' : `Set "${selectedPlan}" as the default plan for new sellers`}
              aria-label="Default plan for new sellers"
              className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${selectedPlan === defaultPlan ? 'border-amber-200 bg-amber-50 text-amber-600' : 'border-[#E2E8F0] bg-white text-[#94A3B8]'}`}>
              <Star className={`w-4 h-4 ${selectedPlan === defaultPlan ? 'fill-current' : ''}`} />
            </button>
          )}
          <button onClick={() => setShowRechargePlans(true)} title="Automatic Plans (recharge + shipment commitment)" aria-label="Automatic Plans"
            className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-white text-amber-500 flex items-center justify-center shrink-0">
            <Crown className="w-4 h-4" />
          </button>
          <button onClick={() => { setNewPlanName(''); setPlanError(''); setAddPlanModal(true); }} title="Add Plan"
            className="w-9 h-9 rounded-full border border-[#00A86B] text-[#00A86B] bg-white flex items-center justify-center shrink-0">
            <Plus className="w-4 h-4" />
          </button>
          <button onClick={() => { setAddRateForm({ ...emptyAddRateForm, plan: selectedPlan || plans[0] || '' }); setAddRateError(''); setAddRateModal(true); }} title="Add Rate Card"
            className="w-9 h-9 rounded-full bg-[#00A86B] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Plus className="w-4 h-4" />
          </button>
          <div className="relative min-w-[130px] shrink-0">
            <button
              ref={mobilePlanTriggerRef}
              onClick={() => {
                if (!isPlanDropdownOpen && mobilePlanTriggerRef.current) {
                  const r = mobilePlanTriggerRef.current.getBoundingClientRect();
                  setMobilePlanDropdownPos({ top: r.bottom + 8, left: r.left, width: r.width });
                }
                setIsPlanDropdownOpen(!isPlanDropdownOpen);
              }}
              className={`w-full h-9 px-3 border rounded-full text-[11px] font-bold transition-all flex items-center justify-between gap-1 ${isPlanDropdownOpen ? 'border-[#00A86B] ring-1 ring-[#00A86B]/20 bg-white text-[#00A86B]' : 'border-[#E2E8F0] bg-white text-[#0F172A]'}`}>
              <span className="truncate">{selectedPlan || 'Select Plan'}</span>
              <motion.div animate={{ rotate: isPlanDropdownOpen ? 180 : 0 }} transition={{ duration: 0.2 }} className="shrink-0">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
              </motion.div>
            </button>
            {isPlanDropdownOpen && mobilePlanDropdownPos && createPortal(
              <AnimatePresence>
                <div className="fixed inset-0 z-[140]" onClick={() => setIsPlanDropdownOpen(false)} />
                <motion.div initial={{ opacity: 0, y: -10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.95 }} transition={{ duration: 0.15 }}
                  style={{
                    position: 'fixed',
                    top: mobilePlanDropdownPos.top,
                    left: Math.max(8, Math.min(mobilePlanDropdownPos.left, window.innerWidth - 220)),
                    width: 210,
                  }}
                  className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.15)] z-[141] overflow-hidden py-1.5">
                  <div className="max-h-[280px] overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
                    {plans.map(plan => (
                      <button key={plan} onClick={() => { setSelectedPlan(plan); setIsPlanDropdownOpen(false); }}
                        className={`w-full text-left px-4 py-2.5 text-[13px] transition-colors flex items-center justify-between ${selectedPlan === plan ? 'bg-[#F0FDF4] text-[#00A86B] font-bold' : 'text-[#475569] font-semibold hover:bg-[#F8FAFC]'}`}>
                        <span className="truncate flex items-center">{plan}{plan === defaultPlan && <DefaultBadge />}</span>
                        {selectedPlan === plan && <svg className="w-4 h-4 text-[#00A86B] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>}
                      </button>
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>,
              document.body
            )}
          </div>
        </div>
        </>}
        </div>

        {/* Desktop Table */}
        {activeTab === 'management' && <div className="hidden md:flex bg-white flex-col flex-1 min-h-0 overflow-hidden border-t border-[#E2E8F0]">
          <div className="flex-1 overflow-y-auto overflow-x-hidden w-full relative">
          {loading && <TableLoader />}
          <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-20 bg-[#E6F9F2] shadow-sm">
                <tr className="border-b border-[#E2E8F0]">
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider w-20 rounded-l-lg">
                    <div className="flex items-center gap-1.5"><Hash className="w-3.5 h-3.5 shrink-0" /><span>S.NO.</span></div>
                  </th>
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">
                    <div className="flex items-center gap-1.5"><Truck className="w-3.5 h-3.5 shrink-0" /><span>COURIER NAME</span></div>
                  </th>
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider text-center">
                    <div className="flex items-center justify-center gap-1.5"><Filter className="w-3.5 h-3.5 shrink-0" /><span>TYPE</span></div>
                  </th>
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider text-center">
                    <div className="flex items-center justify-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /><span>STATUS</span></div>
                  </th>
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider text-right rounded-r-lg">
                    <div className="flex items-center justify-end gap-1.5"><Layers className="w-3.5 h-3.5 shrink-0" /><span>SERVICES COUNT</span></div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? null : filteredProviders.length > 0 ? (
                  filteredProviders.map((provider, index) => {
                    const isExpanded = expandedProviderId === provider._id;
                    const isEditing = editingProviderId === provider._id;
                    const items: any[] = servicesGrouped[provider.courierName] || servicesGrouped[provider.courierProvider] || [];
                    const logo = getProviderLogo(provider.courierName);

                    return (
                      <React.Fragment key={provider._id}>
                        <tr
                          className={`border-b border-[#E2E8F0] transition-colors cursor-pointer ${isExpanded ? 'bg-[#F8FAFC]' : index % 2 === 0 ? 'bg-white' : 'bg-[#E6EDF7]/20'}`}
                          onClick={() => { setExpandedProviderId(isExpanded ? null : provider._id); setEditingProviderId(null); }}
                        >
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-semibold text-[#64748B]">{index + 1}</span>
                              <ChevronRight className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-90 text-[#00A86B]' : 'text-[#CBD5E1]'}`} />
                            </div>
                          </td>
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-5">
                              <div className="w-[60px] h-[60px] bg-white border border-[#E2E8F0] rounded-2xl p-2.5 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                                {logo ? (
                                  <img src={logo} alt={provider.courierName} className="max-w-full max-h-full object-contain"
                                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; (e.target as HTMLImageElement).parentElement!.innerHTML = `<span class="text-[15px] font-bold text-[#94A3B8]">${provider.courierName.charAt(0)}</span>`; }} />
                                ) : (
                                  <span className="text-[15px] font-bold text-[#94A3B8]">{provider.courierName.charAt(0)}</span>
                                )}
                              </div>
                              <div className="text-[15px] font-extrabold text-[#0F172A]">{provider.courierName}</div>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <span className="px-3 py-1 bg-[#F1F5F9] text-[#475569] rounded-full text-xs font-bold">Domestic</span>
                          </td>
                          <td className="py-4 px-6" onClick={(e) => e.stopPropagation()}>
                            <div className="flex justify-center">
                              <span className={`text-sm font-bold ${provider.status === 'Enable' ? 'text-[#00A86B]' : 'text-[#94A3B8]'}`}>{provider.status}</span>
                            </div>
                          </td>
                          <td className="py-4 px-6">
                            <div className="flex justify-end pr-4 text-sm font-semibold text-[#64748B]">
                              {items.length} {items.length === 1 ? 'Service' : 'Services'}
                            </div>
                          </td>
                        </tr>

                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                              <td colSpan={5} className="p-0">
                                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                                  transition={{ type: 'spring', stiffness: 350, damping: 30, mass: 0.8 }} className="overflow-hidden">
                                  <div className="py-6 px-8">
                                    <div className="bg-white rounded-[20px] border border-[#E2E8F0] p-7 shadow-[0_2px_16px_rgba(0,0,0,0.02)]">
                                      {!selectedPlan ? (
                                        <p className="text-sm text-[#94A3B8] font-semibold text-center py-4">Please select a plan from the dropdown above.</p>
                                      ) : items.length > 0 ? (
                                        <div className="rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-sm bg-white">
                                          {/* Panel header */}
                                          <div className="flex items-center justify-between px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                                            <span className="text-[12px] font-bold text-[#64748B] uppercase tracking-wider">Rate Card — {selectedPlan}</span>
                                            {!isEditing && (
                                              <button
                                                onClick={(e) => { e.stopPropagation(); setEditingProviderId(provider._id); }}
                                                className="flex items-center gap-1.5 h-8 px-4 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] text-[12px] font-bold hover:bg-[#E2E8F0] transition-all"
                                              >
                                                <Edit2 className="w-3.5 h-3.5" /> Edit
                                              </button>
                                            )}
                                          </div>
                                          <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse min-w-[1000px]">
                                              <thead>
                                                <tr className="bg-[#E6F9F2] border-b border-[#E2E8F0]">
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider rounded-l-lg">Courier Service</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Mode</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Weight (gm)</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone A</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone B</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone C</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone D</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone E</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">COD</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider rounded-r-lg">Status</th>
                                                </tr>
                                              </thead>
                                              <tbody className="divide-y divide-[#E2E8F0]">
                                                {items.map((svc: any) => {
                                                  const pKey = (provider.courierName || provider.courierProvider || '').trim();
                                                  const sKey = (svc.name || '').trim();
                                                  const r = ciGet(ciGet(ratesMap[selectedPlan], pKey), sKey) || {};
                                                  return (
                                                    <React.Fragment key={svc._id}>
                                                      <tr className="hover:bg-[#F8FAFC]/50 transition-colors">
                                                        <td className="py-4 px-5" rowSpan={2} style={{ verticalAlign: 'top', paddingTop: '1.25rem' }}>
                                                          <div className="font-bold text-[13px] text-[#0F172A]">{svc.name}</div>
                                                          {r._id && <div className="text-[10px] text-[#00A86B] mt-1 font-semibold">● Saved</div>}
                                                          <div className="mt-3 flex items-center gap-2">
                                                            {isEditing ? (
                                                              <button type="button" onClick={() => handleRateChange(pKey, sKey, 'isFlatRate', !r.isFlatRate)}
                                                                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${r.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                                                <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${r.isFlatRate ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                                              </button>
                                                            ) : (
                                                              <span className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full ${r.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                                                <span className={`inline-block h-3 w-3 rounded-full bg-white ${r.isFlatRate ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                                              </span>
                                                            )}
                                                            <span className="text-[11px] font-semibold text-[#64748B] whitespace-nowrap">Flat Rate?</span>
                                                          </div>
                                                        </td>
                                                        <td className="py-4 px-5 text-[13px] text-[#64748B] font-medium" rowSpan={2} style={{ verticalAlign: 'top', paddingTop: '1.25rem' }}>
                                                          {svc.courierType || 'Surface'}
                                                        </td>
                                                        <td className="py-3 px-5">
                                                          <div className="flex items-center gap-2">
                                                            <span className="text-[12px] font-bold text-[#64748B] w-10">Basic:</span>
                                                            {isEditing
                                                              ? <input type="number" value={r.basicWeight || ''} onChange={(e) => handleRateChange(pKey, sKey, 'basicWeight', e.target.value)} className="w-16 h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" placeholder="0" />
                                                              : <RoText val={r.basicWeight} />}
                                                          </div>
                                                        </td>
                                                        {(['basicZoneA','basicZoneB','basicZoneC','basicZoneD','basicZoneE'] as const).map(field => (
                                                          <td key={field} className="py-3 px-5">
                                                            {isEditing
                                                              ? <div className="relative"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[#94A3B8]">₹</span><input type="number" value={r[field] || ''} onChange={(e) => handleRateChange(pKey, sKey, field, e.target.value)} className="w-[72px] h-8 pl-6 pr-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" /></div>
                                                              : <RoText val={r[field]} prefix="₹" />}
                                                          </td>
                                                        ))}
                                                        <td className="py-3 px-5">
                                                          {isEditing
                                                            ? <input type="number" placeholder="COD ₹" value={r.codCharge || ''} disabled={r.isFlatRate} onChange={(e) => handleRateChange(pKey, sKey, 'codCharge', e.target.value)} className={`w-[72px] h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none ${r.isFlatRate ? 'opacity-50 cursor-not-allowed' : ''}`} />
                                                            : <RoText val={r.codCharge} prefix="₹" />}
                                                        </td>
                                                        <td className="py-4 px-5" rowSpan={2} style={{ verticalAlign: 'top', paddingTop: '1.25rem' }}>
                                                          {isEditing ? (
                                                            <select value={r.status || 'Active'} onChange={(e) => handleRateChange(pKey, sKey, 'status', e.target.value)}
                                                              className="h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none appearance-none">
                                                              <option value="Active">Active</option>
                                                              <option value="Inactive">Inactive</option>
                                                            </select>
                                                          ) : (
                                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${(r.status || 'Active') === 'Active' ? 'bg-[#F0FDF4] text-[#00A86B]' : 'bg-[#FEF2F2] text-[#EF4444]'}`}>
                                                              {r.status || 'Active'}
                                                            </span>
                                                          )}
                                                        </td>
                                                      </tr>
                                                      <tr className="hover:bg-[#F8FAFC]/50 transition-colors">
                                                        <td className="py-3 px-5 pb-5">
                                                          <div className="flex items-center gap-2">
                                                            <span className="text-[12px] font-bold text-[#64748B] w-10">Add:</span>
                                                            {isEditing
                                                              ? <input type="number" value={r.addWeight || ''} onChange={(e) => handleRateChange(pKey, sKey, 'addWeight', e.target.value)} className="w-16 h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" placeholder="0" />
                                                              : <RoText val={r.addWeight} />}
                                                          </div>
                                                        </td>
                                                        {(['addZoneA','addZoneB','addZoneC','addZoneD','addZoneE'] as const).map(field => (
                                                          <td key={field} className="py-3 px-5 pb-5">
                                                            {isEditing
                                                              ? <div className="relative"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[#94A3B8]">₹</span><input type="number" value={r[field] || ''} onChange={(e) => handleRateChange(pKey, sKey, field, e.target.value)} className="w-[72px] h-8 pl-6 pr-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" /></div>
                                                              : <RoText val={r[field]} prefix="₹" />}
                                                          </td>
                                                        ))}
                                                        <td className="py-3 px-5 pb-5">
                                                          {isEditing
                                                            ? <input type="number" placeholder="COD %" value={r.codPercentage || ''} disabled={r.isFlatRate} onChange={(e) => handleRateChange(pKey, sKey, 'codPercentage', e.target.value)} className={`w-[72px] h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none ${r.isFlatRate ? 'opacity-50 cursor-not-allowed' : ''}`} />
                                                            : <RoText val={r.codPercentage} suffix="%" />}
                                                        </td>
                                                      </tr>
                                                    </React.Fragment>
                                                  );
                                                })}
                                              </tbody>
                                            </table>
                                          </div>
                                          <div className="flex justify-end gap-4 p-5 bg-[#F8FAFC] border-t border-[#E2E8F0]">
                                            {isEditing ? (
                                              <>
                                                <button onClick={() => setEditingProviderId(null)}
                                                  className="px-6 h-9 rounded-full font-bold text-[13px] text-[#475569] border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] transition-all shadow-sm">
                                                  Cancel
                                                </button>
                                                <button onClick={() => handleSaveRates(provider)} disabled={savingId === provider._id}
                                                  className="px-6 h-9 rounded-full font-bold text-[13px] text-white bg-[#00A86B] hover:bg-[#009B63] shadow-sm transition-all flex items-center gap-2 disabled:opacity-60">
                                                  {savingId === provider._id ? <><Spinner /> Saving...</> : <><Save className="w-4 h-4" /> Save Configuration</>}
                                                </button>
                                              </>
                                            ) : (
                                              <button onClick={() => setExpandedProviderId(null)}
                                                className="px-6 h-9 rounded-full font-bold text-[13px] text-[#475569] border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] transition-all shadow-sm">
                                                Close
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="text-center py-10 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0]">
                                          <p className="text-sm font-semibold text-[#94A3B8]">No services configured for this courier yet.</p>
                                          <p className="text-xs text-[#94A3B8] mt-1">Please add services in the Courier Management page first.</p>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </motion.div>
                              </td>
                            </tr>
                          )}
                        </AnimatePresence>
                      </React.Fragment>
                    );
                  })
                ) : (
                  <tr><td colSpan={5} className="py-12 text-center">
                    <div className="text-sm font-semibold text-[#64748B]">No couriers found</div>
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>}

        {/* Mobile Cards */}
        {activeTab === 'management' && <div className="md:hidden flex-1 overflow-y-auto p-2 space-y-2 relative">
          {loading && <TableLoader />}
          {loading ? null : filteredProviders.length > 0 ? (
            filteredProviders.map((provider) => {
              const isExpanded = expandedProviderId === provider._id;
              const isEditing = editingProviderId === provider._id;
              const items: any[] = servicesGrouped[provider.courierName] || servicesGrouped[provider.courierProvider] || [];
              const logo = getProviderLogo(provider.courierName);
              return (
                <div key={provider._id} className="relative bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                  <StatusRibbon label={provider.status} color={provider.status === 'Enable' ? '#00A86B' : '#94A3B8'} />
                  <button onClick={() => { setExpandedProviderId(isExpanded ? null : provider._id); setEditingProviderId(null); }} className="w-full pt-8 px-4 pb-4 text-left">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-white border border-[#E2E8F0] rounded-xl p-2 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                        {logo ? <img src={logo} alt={provider.courierName} className="max-w-full max-h-full object-contain"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; (e.target as HTMLImageElement).parentElement!.innerHTML = `<span class="text-[13px] font-bold text-[#94A3B8]">${provider.courierName.charAt(0)}</span>`; }} />
                          : <span className="text-[13px] font-bold text-[#94A3B8]">{provider.courierName.charAt(0)}</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-bold text-[#0F172A] truncate">{provider.courierName}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="px-2 py-0.5 bg-[#F1F5F9] text-[#475569] rounded-full text-[10px] font-bold">Domestic</span>
                          <span className="text-[11px] font-semibold text-[#94A3B8]">{items.length} {items.length === 1 ? 'Service' : 'Services'}</span>
                        </div>
                      </div>
                      <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${isExpanded ? 'rotate-90 text-[#00A86B]' : 'text-[#CBD5E1]'}`} />
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 350, damping: 30, mass: 0.8 }}
                        className="overflow-hidden border-t border-[#E2E8F0] bg-[#F8FAFC]">
                        <div className="p-4">
                          {!selectedPlan ? (
                            <p className="text-xs text-center text-[#94A3B8] font-semibold py-4">Please select a plan first.</p>
                          ) : items.length > 0 ? (
                            <div className="space-y-3">
                              {!isEditing && (
                                <div className="flex justify-end">
                                  <button onClick={() => setEditingProviderId(provider._id)}
                                    className="flex items-center gap-1.5 h-8 px-4 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] text-[12px] font-bold">
                                    <Edit2 className="w-3.5 h-3.5" /> Edit
                                  </button>
                                </div>
                              )}
                              {items.map((svc: any) => {
                                const pKey = (provider.courierName || provider.courierProvider || '').trim();
                                const sKey = (svc.name || '').trim();
                                const r = ciGet(ciGet(ratesMap[selectedPlan], pKey), sKey) || {};
                                return (
                                  <div key={svc._id} className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                                    <div className="flex items-start justify-between gap-2 mb-3">
                                      <div className="min-w-0">
                                        <div className="text-[13px] font-bold text-[#0F172A] truncate">{svc.name}</div>
                                        <div className="flex items-center gap-2 mt-1">
                                          <span className="inline-block px-2 py-0.5 bg-[#F1F5F9] text-[#1E293B] rounded-full text-[10px] font-medium">{svc.courierType || 'Surface'}</span>
                                          {r._id && <span className="text-[10px] text-[#00A86B] font-semibold">● Saved</span>}
                                        </div>
                                      </div>
                                      {isEditing ? (
                                        <button type="button" onClick={() => handleRateChange(pKey, sKey, 'isFlatRate', !r.isFlatRate)} className="flex items-center gap-1.5 shrink-0">
                                          <span className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${r.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                            <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${r.isFlatRate ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                          </span>
                                          <span className="text-[10px] font-semibold text-[#64748B]">Flat?</span>
                                        </button>
                                      ) : (
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <span className={`relative inline-flex h-4 w-7 items-center rounded-full ${r.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                            <span className={`inline-block h-3 w-3 rounded-full bg-white ${r.isFlatRate ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                          </span>
                                          <span className="text-[10px] font-semibold text-[#64748B]">Flat?</span>
                                        </div>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 mb-3">
                                      {[
                                        { label: 'Basic Wt. (gm)', field: 'basicWeight' },
                                        { label: 'Add. Wt. (gm)', field: 'addWeight' },
                                      ].map(({ label, field }) => (
                                        <div key={field}>
                                          <label className="block text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider mb-1">{label}</label>
                                          {isEditing
                                            ? <input type="number" value={r[field] || ''} onChange={(e) => handleRateChange(pKey, sKey, field, e.target.value)} className="w-full h-10 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" placeholder="0" />
                                            : <div className="w-full h-10 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r[field] || <span className="text-[#CBD5E1]">—</span>}</div>}
                                        </div>
                                      ))}
                                    </div>

                                    <div className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider mb-1.5">Basic Zone Rates (₹)</div>
                                    <div className="grid grid-cols-2 gap-2.5 mb-3">
                                      {(['A','B','C','D','E'] as const).map((zone) => (
                                        <div key={`b${zone}`}>
                                          <label className="block text-[10px] font-semibold text-[#64748B] mb-1">Zone {zone}</label>
                                          {isEditing
                                            ? <div className="relative"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[#94A3B8]">₹</span><input type="number" value={r[`basicZone${zone}`] || ''} onChange={(e) => handleRateChange(pKey, sKey, `basicZone${zone}`, e.target.value)} className="w-full h-9 pl-6 pr-2 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" /></div>
                                            : <div className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r[`basicZone${zone}`] ? `₹${money2(r[`basicZone${zone}`])}` : <span className="text-[#CBD5E1]">—</span>}</div>}
                                        </div>
                                      ))}
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#64748B] mb-1">COD ₹</label>
                                        {isEditing
                                          ? <input type="number" placeholder="0" value={r.codCharge || ''} disabled={r.isFlatRate} onChange={(e) => handleRateChange(pKey, sKey, 'codCharge', e.target.value)} className={`w-full h-9 px-2 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none ${r.isFlatRate ? 'opacity-50' : ''}`} />
                                          : <div className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r.codCharge ? `₹${r.codCharge}` : <span className="text-[#CBD5E1]">—</span>}</div>}
                                      </div>
                                    </div>

                                    <div className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider mb-1.5">Additional Zone Rates (₹)</div>
                                    <div className="grid grid-cols-2 gap-2.5">
                                      {(['A','B','C','D','E'] as const).map((zone) => (
                                        <div key={`a${zone}`}>
                                          <label className="block text-[10px] font-semibold text-[#64748B] mb-1">Zone {zone}</label>
                                          {isEditing
                                            ? <div className="relative"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[#94A3B8]">₹</span><input type="number" value={r[`addZone${zone}`] || ''} onChange={(e) => handleRateChange(pKey, sKey, `addZone${zone}`, e.target.value)} className="w-full h-9 pl-6 pr-2 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" /></div>
                                            : <div className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r[`addZone${zone}`] ? `₹${money2(r[`addZone${zone}`])}` : <span className="text-[#CBD5E1]">—</span>}</div>}
                                        </div>
                                      ))}
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#64748B] mb-1">COD %</label>
                                        {isEditing
                                          ? <input type="number" placeholder="0" value={r.codPercentage || ''} disabled={r.isFlatRate} onChange={(e) => handleRateChange(pKey, sKey, 'codPercentage', e.target.value)} className={`w-full h-9 px-2 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none ${r.isFlatRate ? 'opacity-50' : ''}`} />
                                          : <div className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r.codPercentage ? `${r.codPercentage}%` : <span className="text-[#CBD5E1]">—</span>}</div>}
                                      </div>
                                    </div>
                                    <div className="mt-3">
                                      <label className="block text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider mb-1.5">Rate Status</label>
                                      {isEditing ? (
                                        <select value={r.status || 'Active'} onChange={(e) => handleRateChange(pKey, sKey, 'status', e.target.value)}
                                          className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none appearance-none">
                                          <option value="Active">Active</option>
                                          <option value="Inactive">Inactive</option>
                                        </select>
                                      ) : (
                                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold ${(r.status || 'Active') === 'Active' ? 'bg-[#F0FDF4] text-[#00A86B]' : 'bg-[#FEF2F2] text-[#EF4444]'}`}>
                                          {r.status || 'Active'}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}

                              <div className="flex items-center gap-3 pt-1">
                                {isEditing ? (
                                  <>
                                    <button onClick={() => setEditingProviderId(null)}
                                      className="flex-1 h-11 rounded-full font-bold text-[13px] text-[#475569] border border-[#CBD5E1] bg-white transition-all shadow-sm">
                                      Cancel
                                    </button>
                                    <button onClick={() => handleSaveRates(provider)} disabled={savingId === provider._id}
                                      className="flex-1 h-11 rounded-full font-bold text-[13px] text-white bg-[#00A86B] shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60">
                                      {savingId === provider._id ? <><Spinner /> Saving...</> : <><Save className="w-4 h-4" /> Save</>}
                                    </button>
                                  </>
                                ) : (
                                  <button onClick={() => setExpandedProviderId(null)}
                                    className="flex-1 h-11 rounded-full font-bold text-[13px] text-[#475569] border border-[#CBD5E1] bg-white transition-all shadow-sm">
                                    Close
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="text-center py-8 bg-white rounded-xl border border-dashed border-[#E2E8F0]">
                              <p className="text-xs font-semibold text-[#94A3B8]">No services configured for this courier yet.</p>
                              <p className="text-[11px] text-[#94A3B8] mt-1">Please add services in the Courier Management page first.</p>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center bg-white rounded-2xl border border-[#E2E8F0]">
              <div className="text-sm font-semibold text-[#64748B]">No couriers found</div>
            </div>
          )}
        </div>}

        {/* ══════════════════════ COSTING RATE CARD TAB — 100% structural clone of
             Rate Card Management: same filter bar, same provider table with
             expand-to-edit rate grid, same mobile cards. Runs on local dummy data
             only — no endpoints wired up yet. ══════════════════════ */}
        {activeTab === 'costing' && <>
        {costingUploadSuccess && (
          <div className="mx-4 md:mx-6 mt-3 px-4 py-3 bg-green-50 border border-green-200 rounded-xl text-sm text-green-600 font-medium">
            {costingUploadSuccess}
          </div>
        )}
        {costingSaveError && (
          <UploadErrorBanner message={costingSaveError} errors={costingUploadErrors} onClose={() => { setCostingSaveError(''); setCostingUploadErrors([]); }} />
        )}

        {/* Filters & Actions — desktop */}
        <div className="hidden md:flex py-3 px-6 border-b border-[#CBD5F5] flex-wrap items-center gap-3 bg-[#F8FAFC]/50">
          <input
            type="text"
            placeholder="Search by courier name"
            className="glass-search-input w-[220px] shrink-0"
            value={costingSearch}
            onChange={(e) => setCostingSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyCostingFilters()}
          />

          <GlassDropdown
            label="Status"
            options={STATUS_OPTIONS}
            selected={costingStatusFilter}
            onChange={setCostingStatusFilter}
            placeholder="Search status..."
            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
          />

          <GlassDropdown
            label="Type"
            options={TYPE_OPTIONS}
            selected={costingTypeFilter}
            onChange={setCostingTypeFilter}
            placeholder="Search type..."
            icon={<Truck className="w-3.5 h-3.5" />}
          />

          <button
            onClick={applyCostingFilters}
            className="py-2 px-4 shrink-0 rounded-[32px] bg-[#009D64] border border-[#009D64] text-white text-xs font-medium leading-[18px] hover:bg-[#008a57] transition-colors cursor-pointer"
          >
            Apply Filters
          </button>

          {hasActiveCostingFilters && (
            <button onClick={resetCostingFilters}
              className="py-2 px-4 shrink-0 rounded-[32px] border border-red-200 text-red-500 text-xs font-medium leading-[18px] hover:bg-red-50 transition-colors cursor-pointer">
              Clear All
            </button>
          )}

          <div className="ml-auto flex items-center gap-2 flex-wrap">
            <button
              onClick={handleDownloadCostingTemplate}
              className="flex items-center gap-1.5 h-9 px-4 shrink-0 rounded-full border border-[#E2E8F0] bg-white text-[#475569] text-xs font-bold hover:bg-[#F8FAFC] transition-colors shadow-sm"
            >
              <Download className="w-3.5 h-3.5" /> Template
            </button>
            <label className={`flex items-center gap-1.5 h-9 px-4 shrink-0 rounded-full border border-[#E2E8F0] bg-white text-[#475569] text-xs font-bold hover:bg-[#F8FAFC] transition-colors shadow-sm cursor-pointer ${costingUploading ? 'opacity-60 pointer-events-none' : ''}`}>
              {costingUploading ? <><Spinner /> Uploading...</> : <><Upload className="w-3.5 h-3.5" /> Upload</>}
              <input
                ref={costingUploadInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                disabled={costingUploading}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) { handleCostingUpload(f); e.target.value = ''; } }}
              />
            </label>
            <button
              onClick={() => { setAddCostingRateForm(emptyAddCostingRateForm); setAddCostingRateError(''); setAddCostingRateModal(true); }}
              className="flex items-center gap-1.5 h-9 px-4 shrink-0 rounded-full bg-[#00A86B] text-white text-xs font-bold hover:bg-[#009B63] transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Add Rate Card
            </button>
          </div>
        </div>

        {/* Search + Filter — mobile (matches Orders page) */}
        <div className="md:hidden relative z-[60] px-3 py-2.5 border-b border-[#E2E8F0] flex items-center gap-2 bg-white shrink-0">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
            <input
              type="text"
              placeholder="Search by courier name"
              className="w-full h-9 pl-9 pr-3 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-sm outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10 text-[#0F172A] placeholder:text-[#94A3B8] transition-all"
              value={costingSearch}
              onChange={(e) => setCostingSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && applyCostingFilters()}
            />
          </div>
          <button
            onClick={() => setIsCostingMobileFiltersOpen(true)}
            className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#475569] bg-white shrink-0"
          >
            <Filter className="w-4 h-4" />
          </button>
        </div>

        {/* Actions — mobile, icon-only circular buttons */}
        <div className="md:hidden px-3 py-2.5 border-b border-[#E2E8F0] flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button onClick={handleDownloadCostingTemplate} title="Download Template"
            className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-white text-[#475569] flex items-center justify-center shrink-0">
            <Download className="w-4 h-4" />
          </button>
          <label title="Upload Costing Rate Card" className={`w-9 h-9 rounded-full border border-[#E2E8F0] bg-white text-[#475569] flex items-center justify-center shrink-0 cursor-pointer ${costingUploading ? 'opacity-60 pointer-events-none' : ''}`}>
            {costingUploading ? <Spinner /> : <Upload className="w-4 h-4" />}
            <input type="file" accept=".xlsx" className="hidden" disabled={costingUploading}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) { handleCostingUpload(f); e.target.value = ''; } }} />
          </label>
          <button onClick={() => { setAddCostingRateForm(emptyAddCostingRateForm); setAddCostingRateError(''); setAddCostingRateModal(true); }} title="Add Rate Card"
            className="w-9 h-9 rounded-full bg-[#00A86B] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Plus className="w-4 h-4" />
          </button>
        </div>
        </>}

        {/* Desktop Table */}
        {activeTab === 'costing' && <div className="hidden md:flex bg-white flex-col flex-1 min-h-0 overflow-hidden border-t border-[#E2E8F0]">
          <div className="flex-1 overflow-y-auto overflow-x-hidden w-full relative">
          <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-20 bg-[#E6F9F2] shadow-sm">
                <tr className="border-b border-[#E2E8F0]">
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider w-20 rounded-l-lg">
                    <div className="flex items-center gap-1.5"><Hash className="w-3.5 h-3.5 shrink-0" /><span>S.NO.</span></div>
                  </th>
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">
                    <div className="flex items-center gap-1.5"><Truck className="w-3.5 h-3.5 shrink-0" /><span>COURIER NAME</span></div>
                  </th>
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider text-center">
                    <div className="flex items-center justify-center gap-1.5"><Filter className="w-3.5 h-3.5 shrink-0" /><span>TYPE</span></div>
                  </th>
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider text-center">
                    <div className="flex items-center justify-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /><span>STATUS</span></div>
                  </th>
                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider text-right rounded-r-lg">
                    <div className="flex items-center justify-end gap-1.5"><Layers className="w-3.5 h-3.5 shrink-0" /><span>SERVICES COUNT</span></div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredCostingProviders.length > 0 ? (
                  filteredCostingProviders.map((provider, index) => {
                    const isExpanded = expandedCostingProviderId === provider._id;
                    const isEditing = editingCostingProviderId === provider._id;
                    const items: any[] = costingServicesGrouped[provider.courierName] || [];
                    const logo = getProviderLogo(provider.courierName);

                    return (
                      <React.Fragment key={provider._id}>
                        <tr
                          className={`border-b border-[#E2E8F0] transition-colors cursor-pointer ${isExpanded ? 'bg-[#F8FAFC]' : index % 2 === 0 ? 'bg-white' : 'bg-[#E6EDF7]/20'}`}
                          onClick={() => { setExpandedCostingProviderId(isExpanded ? null : provider._id); setEditingCostingProviderId(null); }}
                        >
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-semibold text-[#64748B]">{index + 1}</span>
                              <ChevronRight className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-90 text-[#00A86B]' : 'text-[#CBD5E1]'}`} />
                            </div>
                          </td>
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-5">
                              <div className="w-[60px] h-[60px] bg-white border border-[#E2E8F0] rounded-2xl p-2.5 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                                {logo ? (
                                  <img src={logo} alt={provider.courierName} className="max-w-full max-h-full object-contain"
                                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; (e.target as HTMLImageElement).parentElement!.innerHTML = `<span class="text-[15px] font-bold text-[#94A3B8]">${provider.courierName.charAt(0)}</span>`; }} />
                                ) : (
                                  <span className="text-[15px] font-bold text-[#94A3B8]">{provider.courierName.charAt(0)}</span>
                                )}
                              </div>
                              <div className="text-[15px] font-extrabold text-[#0F172A]">{provider.courierName}</div>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <span className="px-3 py-1 bg-[#F1F5F9] text-[#475569] rounded-full text-xs font-bold">Domestic</span>
                          </td>
                          <td className="py-4 px-6" onClick={(e) => e.stopPropagation()}>
                            <div className="flex justify-center">
                              <span className={`text-sm font-bold ${provider.status === 'Enable' ? 'text-[#00A86B]' : 'text-[#94A3B8]'}`}>{provider.status}</span>
                            </div>
                          </td>
                          <td className="py-4 px-6">
                            <div className="flex justify-end pr-4 text-sm font-semibold text-[#64748B]">
                              {items.length} {items.length === 1 ? 'Service' : 'Services'}
                            </div>
                          </td>
                        </tr>

                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                              <td colSpan={5} className="p-0">
                                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                                  transition={{ type: 'spring', stiffness: 350, damping: 30, mass: 0.8 }} className="overflow-hidden">
                                  <div className="py-6 px-8">
                                    <div className="bg-white rounded-[20px] border border-[#E2E8F0] p-7 shadow-[0_2px_16px_rgba(0,0,0,0.02)]">
                                      {items.length > 0 ? (
                                        <div className="rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-sm bg-white">
                                          {/* Panel header */}
                                          <div className="flex items-center justify-between px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                                            <span className="text-[12px] font-bold text-[#64748B] uppercase tracking-wider">Costing Rate Card</span>
                                            {!isEditing && (
                                              <button
                                                onClick={(e) => { e.stopPropagation(); setEditingCostingProviderId(provider._id); }}
                                                className="flex items-center gap-1.5 h-8 px-4 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] text-[12px] font-bold hover:bg-[#E2E8F0] transition-all"
                                              >
                                                <Edit2 className="w-3.5 h-3.5" /> Edit
                                              </button>
                                            )}
                                          </div>
                                          <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse min-w-[1000px]">
                                              <thead>
                                                <tr className="bg-[#E6F9F2] border-b border-[#E2E8F0]">
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider rounded-l-lg">Courier Service</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Mode</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Weight (gm)</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone A</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone B</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone C</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone D</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">Zone E</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider">COD</th>
                                                  <th className="py-2 px-3 text-xs font-medium text-[#64748B] uppercase tracking-wider rounded-r-lg">Status</th>
                                                </tr>
                                              </thead>
                                              <tbody className="divide-y divide-[#E2E8F0]">
                                                {items.map((svc: any) => {
                                                  const pKey = (provider.courierName || '').trim();
                                                  const sKey = (svc.name || '').trim();
                                                  const r = ciGet(ciGet(costingRatesMap, pKey), sKey) || {};
                                                  return (
                                                    <React.Fragment key={svc._id}>
                                                      <tr className="hover:bg-[#F8FAFC]/50 transition-colors">
                                                        <td className="py-4 px-5" rowSpan={2} style={{ verticalAlign: 'top', paddingTop: '1.25rem' }}>
                                                          <div className="font-bold text-[13px] text-[#0F172A]">{svc.name}</div>
                                                          {r._id && <div className="text-[10px] text-[#00A86B] mt-1 font-semibold">● Saved</div>}
                                                          <div className="mt-3 flex items-center gap-2">
                                                            {isEditing ? (
                                                              <button type="button" onClick={() => handleCostingRateChange(pKey, sKey, 'isFlatRate', !r.isFlatRate)}
                                                                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${r.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                                                <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${r.isFlatRate ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                                              </button>
                                                            ) : (
                                                              <span className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full ${r.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                                                <span className={`inline-block h-3 w-3 rounded-full bg-white ${r.isFlatRate ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                                              </span>
                                                            )}
                                                            <span className="text-[11px] font-semibold text-[#64748B] whitespace-nowrap">Flat Rate?</span>
                                                          </div>
                                                        </td>
                                                        <td className="py-4 px-5 text-[13px] text-[#64748B] font-medium" rowSpan={2} style={{ verticalAlign: 'top', paddingTop: '1.25rem' }}>
                                                          {svc.courierType || 'Surface'}
                                                        </td>
                                                        <td className="py-3 px-5">
                                                          <div className="flex items-center gap-2">
                                                            <span className="text-[12px] font-bold text-[#64748B] w-10">Basic:</span>
                                                            {isEditing
                                                              ? <input type="number" value={r.basicWeight || ''} onChange={(e) => handleCostingRateChange(pKey, sKey, 'basicWeight', e.target.value)} className="w-16 h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" placeholder="0" />
                                                              : <RoText val={r.basicWeight} />}
                                                          </div>
                                                        </td>
                                                        {(['basicZoneA','basicZoneB','basicZoneC','basicZoneD','basicZoneE'] as const).map(field => (
                                                          <td key={field} className="py-3 px-5">
                                                            {isEditing
                                                              ? <div className="relative"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[#94A3B8]">₹</span><input type="number" value={r[field] || ''} onChange={(e) => handleCostingRateChange(pKey, sKey, field, e.target.value)} className="w-[72px] h-8 pl-6 pr-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" /></div>
                                                              : <RoText val={r[field]} prefix="₹" />}
                                                          </td>
                                                        ))}
                                                        <td className="py-3 px-5">
                                                          {isEditing
                                                            ? <input type="number" placeholder="COD ₹" value={r.codCharge || ''} disabled={r.isFlatRate} onChange={(e) => handleCostingRateChange(pKey, sKey, 'codCharge', e.target.value)} className={`w-[72px] h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none ${r.isFlatRate ? 'opacity-50 cursor-not-allowed' : ''}`} />
                                                            : <RoText val={r.codCharge} prefix="₹" />}
                                                        </td>
                                                        <td className="py-4 px-5" rowSpan={2} style={{ verticalAlign: 'top', paddingTop: '1.25rem' }}>
                                                          {isEditing ? (
                                                            <select value={r.status || 'Active'} onChange={(e) => handleCostingRateChange(pKey, sKey, 'status', e.target.value)}
                                                              className="h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none appearance-none">
                                                              <option value="Active">Active</option>
                                                              <option value="Inactive">Inactive</option>
                                                            </select>
                                                          ) : (
                                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${(r.status || 'Active') === 'Active' ? 'bg-[#F0FDF4] text-[#00A86B]' : 'bg-[#FEF2F2] text-[#EF4444]'}`}>
                                                              {r.status || 'Active'}
                                                            </span>
                                                          )}
                                                        </td>
                                                      </tr>
                                                      <tr className="hover:bg-[#F8FAFC]/50 transition-colors">
                                                        <td className="py-3 px-5 pb-5">
                                                          <div className="flex items-center gap-2">
                                                            <span className="text-[12px] font-bold text-[#64748B] w-10">Add:</span>
                                                            {isEditing
                                                              ? <input type="number" value={r.addWeight || ''} onChange={(e) => handleCostingRateChange(pKey, sKey, 'addWeight', e.target.value)} className="w-16 h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" placeholder="0" />
                                                              : <RoText val={r.addWeight} />}
                                                          </div>
                                                        </td>
                                                        {(['addZoneA','addZoneB','addZoneC','addZoneD','addZoneE'] as const).map(field => (
                                                          <td key={field} className="py-3 px-5 pb-5">
                                                            {isEditing
                                                              ? <div className="relative"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[#94A3B8]">₹</span><input type="number" value={r[field] || ''} onChange={(e) => handleCostingRateChange(pKey, sKey, field, e.target.value)} className="w-[72px] h-8 pl-6 pr-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" /></div>
                                                              : <RoText val={r[field]} prefix="₹" />}
                                                          </td>
                                                        ))}
                                                        <td className="py-3 px-5 pb-5">
                                                          {isEditing
                                                            ? <input type="number" placeholder="COD %" value={r.codPercentage || ''} disabled={r.isFlatRate} onChange={(e) => handleCostingRateChange(pKey, sKey, 'codPercentage', e.target.value)} className={`w-[72px] h-8 px-2 bg-white border border-[#E2E8F0] rounded-md text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none ${r.isFlatRate ? 'opacity-50 cursor-not-allowed' : ''}`} />
                                                            : <RoText val={r.codPercentage} suffix="%" />}
                                                        </td>
                                                      </tr>
                                                    </React.Fragment>
                                                  );
                                                })}
                                              </tbody>
                                            </table>
                                          </div>
                                          <div className="flex justify-end gap-4 p-5 bg-[#F8FAFC] border-t border-[#E2E8F0]">
                                            {isEditing ? (
                                              <>
                                                <button onClick={() => setEditingCostingProviderId(null)}
                                                  className="px-6 h-9 rounded-full font-bold text-[13px] text-[#475569] border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] transition-all shadow-sm">
                                                  Cancel
                                                </button>
                                                <button onClick={() => handleSaveCostingRates(provider)} disabled={costingSavingId === provider._id}
                                                  className="px-6 h-9 rounded-full font-bold text-[13px] text-white bg-[#00A86B] hover:bg-[#009B63] shadow-sm transition-all flex items-center gap-2 disabled:opacity-60">
                                                  {costingSavingId === provider._id ? <><Spinner /> Saving...</> : <><Save className="w-4 h-4" /> Save Configuration</>}
                                                </button>
                                              </>
                                            ) : (
                                              <button onClick={() => setExpandedCostingProviderId(null)}
                                                className="px-6 h-9 rounded-full font-bold text-[13px] text-[#475569] border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] transition-all shadow-sm">
                                                Close
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="text-center py-10 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0]">
                                          <p className="text-sm font-semibold text-[#94A3B8]">No services configured for this courier yet.</p>
                                          <p className="text-xs text-[#94A3B8] mt-1">Please add services in the Courier Management page first.</p>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </motion.div>
                              </td>
                            </tr>
                          )}
                        </AnimatePresence>
                      </React.Fragment>
                    );
                  })
                ) : (
                  <tr><td colSpan={5} className="py-12 text-center">
                    <div className="text-sm font-semibold text-[#64748B]">No couriers found</div>
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>}

        {/* Mobile Cards */}
        {activeTab === 'costing' && <div className="md:hidden flex-1 overflow-y-auto p-2 space-y-2 relative">
          {filteredCostingProviders.length > 0 ? (
            filteredCostingProviders.map((provider) => {
              const isExpanded = expandedCostingProviderId === provider._id;
              const isEditing = editingCostingProviderId === provider._id;
              const items: any[] = costingServicesGrouped[provider.courierName] || [];
              const logo = getProviderLogo(provider.courierName);
              return (
                <div key={provider._id} className="relative bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                  <StatusRibbon label={provider.status} color={provider.status === 'Enable' ? '#00A86B' : '#94A3B8'} />
                  <button onClick={() => { setExpandedCostingProviderId(isExpanded ? null : provider._id); setEditingCostingProviderId(null); }} className="w-full pt-8 px-4 pb-4 text-left">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-white border border-[#E2E8F0] rounded-xl p-2 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                        {logo ? <img src={logo} alt={provider.courierName} className="max-w-full max-h-full object-contain"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; (e.target as HTMLImageElement).parentElement!.innerHTML = `<span class="text-[13px] font-bold text-[#94A3B8]">${provider.courierName.charAt(0)}</span>`; }} />
                          : <span className="text-[13px] font-bold text-[#94A3B8]">{provider.courierName.charAt(0)}</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-bold text-[#0F172A] truncate">{provider.courierName}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="px-2 py-0.5 bg-[#F1F5F9] text-[#475569] rounded-full text-[10px] font-bold">Domestic</span>
                          <span className="text-[11px] font-semibold text-[#94A3B8]">{items.length} {items.length === 1 ? 'Service' : 'Services'}</span>
                        </div>
                      </div>
                      <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${isExpanded ? 'rotate-90 text-[#00A86B]' : 'text-[#CBD5E1]'}`} />
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 350, damping: 30, mass: 0.8 }}
                        className="overflow-hidden border-t border-[#E2E8F0] bg-[#F8FAFC]">
                        <div className="p-4">
                          {items.length > 0 ? (
                            <div className="space-y-3">
                              {!isEditing && (
                                <div className="flex justify-end">
                                  <button onClick={() => setEditingCostingProviderId(provider._id)}
                                    className="flex items-center gap-1.5 h-8 px-4 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] text-[12px] font-bold">
                                    <Edit2 className="w-3.5 h-3.5" /> Edit
                                  </button>
                                </div>
                              )}
                              {items.map((svc: any) => {
                                const pKey = (provider.courierName || '').trim();
                                const sKey = (svc.name || '').trim();
                                const r = ciGet(ciGet(costingRatesMap, pKey), sKey) || {};
                                return (
                                  <div key={svc._id} className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                                    <div className="flex items-start justify-between gap-2 mb-3">
                                      <div className="min-w-0">
                                        <div className="text-[13px] font-bold text-[#0F172A] truncate">{svc.name}</div>
                                        <div className="flex items-center gap-2 mt-1">
                                          <span className="inline-block px-2 py-0.5 bg-[#F1F5F9] text-[#1E293B] rounded-full text-[10px] font-medium">{svc.courierType || 'Surface'}</span>
                                          {r._id && <span className="text-[10px] text-[#00A86B] font-semibold">● Saved</span>}
                                        </div>
                                      </div>
                                      {isEditing ? (
                                        <button type="button" onClick={() => handleCostingRateChange(pKey, sKey, 'isFlatRate', !r.isFlatRate)} className="flex items-center gap-1.5 shrink-0">
                                          <span className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${r.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                            <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${r.isFlatRate ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                          </span>
                                          <span className="text-[10px] font-semibold text-[#64748B]">Flat?</span>
                                        </button>
                                      ) : (
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <span className={`relative inline-flex h-4 w-7 items-center rounded-full ${r.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                            <span className={`inline-block h-3 w-3 rounded-full bg-white ${r.isFlatRate ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                          </span>
                                          <span className="text-[10px] font-semibold text-[#64748B]">Flat?</span>
                                        </div>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 mb-3">
                                      {[
                                        { label: 'Basic Wt. (gm)', field: 'basicWeight' },
                                        { label: 'Add. Wt. (gm)', field: 'addWeight' },
                                      ].map(({ label, field }) => (
                                        <div key={field}>
                                          <label className="block text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider mb-1">{label}</label>
                                          {isEditing
                                            ? <input type="number" value={r[field] || ''} onChange={(e) => handleCostingRateChange(pKey, sKey, field, e.target.value)} className="w-full h-10 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" placeholder="0" />
                                            : <div className="w-full h-10 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r[field] || <span className="text-[#CBD5E1]">—</span>}</div>}
                                        </div>
                                      ))}
                                    </div>

                                    <div className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider mb-1.5">Basic Zone Rates (₹)</div>
                                    <div className="grid grid-cols-2 gap-2.5 mb-3">
                                      {(['A','B','C','D','E'] as const).map((zone) => (
                                        <div key={`b${zone}`}>
                                          <label className="block text-[10px] font-semibold text-[#64748B] mb-1">Zone {zone}</label>
                                          {isEditing
                                            ? <div className="relative"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[#94A3B8]">₹</span><input type="number" value={r[`basicZone${zone}`] || ''} onChange={(e) => handleCostingRateChange(pKey, sKey, `basicZone${zone}`, e.target.value)} className="w-full h-9 pl-6 pr-2 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" /></div>
                                            : <div className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r[`basicZone${zone}`] ? `₹${money2(r[`basicZone${zone}`])}` : <span className="text-[#CBD5E1]">—</span>}</div>}
                                        </div>
                                      ))}
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#64748B] mb-1">COD ₹</label>
                                        {isEditing
                                          ? <input type="number" placeholder="0" value={r.codCharge || ''} disabled={r.isFlatRate} onChange={(e) => handleCostingRateChange(pKey, sKey, 'codCharge', e.target.value)} className={`w-full h-9 px-2 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none ${r.isFlatRate ? 'opacity-50' : ''}`} />
                                          : <div className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r.codCharge ? `₹${r.codCharge}` : <span className="text-[#CBD5E1]">—</span>}</div>}
                                      </div>
                                    </div>

                                    <div className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider mb-1.5">Additional Zone Rates (₹)</div>
                                    <div className="grid grid-cols-2 gap-2.5">
                                      {(['A','B','C','D','E'] as const).map((zone) => (
                                        <div key={`a${zone}`}>
                                          <label className="block text-[10px] font-semibold text-[#64748B] mb-1">Zone {zone}</label>
                                          {isEditing
                                            ? <div className="relative"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[#94A3B8]">₹</span><input type="number" value={r[`addZone${zone}`] || ''} onChange={(e) => handleCostingRateChange(pKey, sKey, `addZone${zone}`, e.target.value)} className="w-full h-9 pl-6 pr-2 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" /></div>
                                            : <div className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r[`addZone${zone}`] ? `₹${money2(r[`addZone${zone}`])}` : <span className="text-[#CBD5E1]">—</span>}</div>}
                                        </div>
                                      ))}
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#64748B] mb-1">COD %</label>
                                        {isEditing
                                          ? <input type="number" placeholder="0" value={r.codPercentage || ''} disabled={r.isFlatRate} onChange={(e) => handleCostingRateChange(pKey, sKey, 'codPercentage', e.target.value)} className={`w-full h-9 px-2 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none ${r.isFlatRate ? 'opacity-50' : ''}`} />
                                          : <div className="w-full h-9 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center text-[13px] font-semibold text-[#0F172A]">{r.codPercentage ? `${r.codPercentage}%` : <span className="text-[#CBD5E1]">—</span>}</div>}
                                      </div>
                                    </div>
                                    <div className="mt-3">
                                      <label className="block text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider mb-1.5">Rate Status</label>
                                      {isEditing ? (
                                        <select value={r.status || 'Active'} onChange={(e) => handleCostingRateChange(pKey, sKey, 'status', e.target.value)}
                                          className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none appearance-none">
                                          <option value="Active">Active</option>
                                          <option value="Inactive">Inactive</option>
                                        </select>
                                      ) : (
                                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold ${(r.status || 'Active') === 'Active' ? 'bg-[#F0FDF4] text-[#00A86B]' : 'bg-[#FEF2F2] text-[#EF4444]'}`}>
                                          {r.status || 'Active'}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}

                              <div className="flex items-center gap-3 pt-1">
                                {isEditing ? (
                                  <>
                                    <button onClick={() => setEditingCostingProviderId(null)}
                                      className="flex-1 h-11 rounded-full font-bold text-[13px] text-[#475569] border border-[#CBD5E1] bg-white transition-all shadow-sm">
                                      Cancel
                                    </button>
                                    <button onClick={() => handleSaveCostingRates(provider)} disabled={costingSavingId === provider._id}
                                      className="flex-1 h-11 rounded-full font-bold text-[13px] text-white bg-[#00A86B] shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60">
                                      {costingSavingId === provider._id ? <><Spinner /> Saving...</> : <><Save className="w-4 h-4" /> Save</>}
                                    </button>
                                  </>
                                ) : (
                                  <button onClick={() => setExpandedCostingProviderId(null)}
                                    className="flex-1 h-11 rounded-full font-bold text-[13px] text-[#475569] border border-[#CBD5E1] bg-white transition-all shadow-sm">
                                    Close
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="text-center py-8 bg-white rounded-xl border border-dashed border-[#E2E8F0]">
                              <p className="text-xs font-semibold text-[#94A3B8]">No services configured for this courier yet.</p>
                              <p className="text-[11px] text-[#94A3B8] mt-1">Please add services in the Courier Management page first.</p>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center bg-white rounded-2xl border border-[#E2E8F0]">
              <div className="text-sm font-semibold text-[#64748B]">No couriers found</div>
            </div>
          )}
        </div>}
      </div>

      {/* Mobile Filters Bottom Sheet */}
      <AnimatePresence>
        {isMobileFiltersOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[140] md:hidden flex items-end justify-center"
            onClick={() => setIsMobileFiltersOpen(false)}>
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="bg-white rounded-t-3xl border-t border-[#E2E8F0] shadow-2xl w-full max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}>
              <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between sticky top-0 bg-white z-10">
                <h3 className="font-bold text-slate-800 text-base flex items-center gap-2"><Filter className="w-5 h-5 text-[#00A86B]" /> Filters</h3>
                <button onClick={() => setIsMobileFiltersOpen(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 rounded-lg transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Status</label>
                  <select className="w-full h-11 px-3 rounded-xl border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white" value={statusFilter[0] || ''} onChange={(e) => setStatusFilter(e.target.value ? [e.target.value] : [])}>
                    <option value="">All Status</option>
                    {STATUS_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Type</label>
                  <select className="w-full h-11 px-3 rounded-xl border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white" value={typeFilter[0] || ''} onChange={(e) => setTypeFilter(e.target.value ? [e.target.value] : [])}>
                    <option value="">All Types</option>
                    {TYPE_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="px-6 py-4 border-t border-[#E2E8F0] flex items-center gap-3 sticky bottom-0 bg-white">
                <button onClick={() => { resetFilters(); setIsMobileFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full border border-[#E2E8F0] text-[#475569] text-sm font-bold hover:bg-[#F8FAFC] transition-colors">
                  Reset All
                </button>
                <button onClick={() => { applyFilters(); setIsMobileFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full bg-[#009D64] text-white text-sm font-bold hover:bg-[#009B63] transition-colors shadow-sm">
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Costing — Mobile Filters Bottom Sheet */}
      <AnimatePresence>
        {isCostingMobileFiltersOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[140] md:hidden flex items-end justify-center"
            onClick={() => setIsCostingMobileFiltersOpen(false)}>
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="bg-white rounded-t-3xl border-t border-[#E2E8F0] shadow-2xl w-full max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}>
              <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between sticky top-0 bg-white z-10">
                <h3 className="font-bold text-slate-800 text-base flex items-center gap-2"><Filter className="w-5 h-5 text-[#00A86B]" /> Filters</h3>
                <button onClick={() => setIsCostingMobileFiltersOpen(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 rounded-lg transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Status</label>
                  <select className="w-full h-11 px-3 rounded-xl border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white" value={costingStatusFilter[0] || ''} onChange={(e) => setCostingStatusFilter(e.target.value ? [e.target.value] : [])}>
                    <option value="">All Status</option>
                    {STATUS_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Type</label>
                  <select className="w-full h-11 px-3 rounded-xl border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#00A86B] bg-white" value={costingTypeFilter[0] || ''} onChange={(e) => setCostingTypeFilter(e.target.value ? [e.target.value] : [])}>
                    <option value="">All Types</option>
                    {TYPE_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="px-6 py-4 border-t border-[#E2E8F0] flex items-center gap-3 sticky bottom-0 bg-white">
                <button onClick={() => { resetCostingFilters(); setIsCostingMobileFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full border border-[#E2E8F0] text-[#475569] text-sm font-bold hover:bg-[#F8FAFC] transition-colors">
                  Reset All
                </button>
                <button onClick={() => { applyCostingFilters(); setIsCostingMobileFiltersOpen(false); }}
                  className="flex-1 h-11 rounded-full bg-[#009D64] text-white text-sm font-bold hover:bg-[#009B63] transition-colors shadow-sm">
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Plan Modal */}
      <AnimatePresence>
        {addPlanModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4"
            onClick={() => setAddPlanModal(false)}>
            <motion.div initial={{ opacity: 0, scale: 0.96, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              className="w-full max-w-[420px] bg-white rounded-[24px] shadow-[0_40px_80px_-16px_rgba(0,0,0,0.2)] border border-[#E2E8F0] overflow-hidden"
              onClick={(e) => e.stopPropagation()}>
              <div className="px-6 py-5 border-b border-[#E2E8F0] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">Add New Plan</h3>
                  <p className="text-xs text-[#94A3B8] mt-0.5">Create a new rate card plan</p>
                </div>
                <button onClick={() => setAddPlanModal(false)} className="w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-6">
                <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Plan Name</label>
                <input
                  type="text"
                  placeholder="e.g. Standard Plan, Premium Plan"
                  value={newPlanName}
                  onChange={(e) => setNewPlanName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddPlan()}
                  autoFocus
                  className="w-full h-12 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]"
                />
                {planError && <p className="text-xs text-red-500 font-medium mt-2">{planError}</p>}
              </div>
              <div className="px-6 py-5 border-t border-[#E2E8F0] flex justify-end gap-3">
                <button onClick={() => setAddPlanModal(false)}
                  className="px-5 h-11 rounded-[14px] font-semibold text-sm text-[#475569] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] transition-all">
                  Cancel
                </button>
                <button onClick={handleAddPlan} disabled={addingPlan}
                  className="px-6 h-11 rounded-[14px] font-semibold text-sm text-white bg-[#00A86B] hover:bg-[#009B63] transition-all shadow-sm flex items-center gap-2 disabled:opacity-60">
                  {addingPlan ? <><Spinner /> Creating...</> : <><Plus className="w-4 h-4" /> Create Plan</>}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {showRechargePlans && <RechargePlansDialog onClose={() => setShowRechargePlans(false)} onSaved={msg => showRpToast('success', msg)} />}
      <Toast toast={rpToast} onClose={closeRpToast} />

      {/* Add Rate Card Modal */}
      <AnimatePresence>
        {addRateModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4"
            onClick={() => setAddRateModal(false)}>
            <motion.div initial={{ opacity: 0, scale: 0.96, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              className="w-full max-w-[560px] bg-white rounded-[24px] shadow-[0_40px_80px_-16px_rgba(0,0,0,0.2)] border border-[#E2E8F0] overflow-hidden max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}>
              <div className="px-6 py-5 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">Add Rate Card</h3>
                  <p className="text-xs text-[#94A3B8] mt-0.5">Create a new rate card entry</p>
                </div>
                <button onClick={() => setAddRateModal(false)} className="w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5">
                {/* Plan + Provider + Service */}
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Plan</label>
                    <select value={addRateForm.plan} onChange={(e) => setAddRateForm(f => ({ ...f, plan: e.target.value }))}
                      className="w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] appearance-none">
                      <option value="">Select Plan</option>
                      {plans.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Courier Provider</label>
                    <select value={addRateForm.providerName}
                      onChange={(e) => setAddRateForm(f => ({ ...f, providerName: e.target.value, serviceName: '' }))}
                      className="w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] appearance-none">
                      <option value="">Select Provider</option>
                      {providers.map(p => <option key={p._id} value={p.courierName}>{p.courierName}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Courier Service</label>
                    <select value={addRateForm.serviceName} onChange={(e) => setAddRateForm(f => ({ ...f, serviceName: e.target.value }))}
                      disabled={!addRateForm.providerName}
                      className="w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] appearance-none disabled:opacity-50">
                      <option value="">Select Service</option>
                      {services.filter((s: any) => s.provider === addRateForm.providerName).map((s: any) => (
                        <option key={s._id} value={s.name}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Flat Rate + Status */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Flat Rate</label>
                    <button type="button" onClick={() => setAddRateForm(f => ({ ...f, isFlatRate: !f.isFlatRate, codCharge: !f.isFlatRate ? '0' : f.codCharge, codPercentage: !f.isFlatRate ? '0' : f.codPercentage }))}
                      className="flex items-center gap-2 h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] w-full">
                      <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${addRateForm.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${addRateForm.isFlatRate ? 'translate-x-4' : 'translate-x-0.5'}`} />
                      </span>
                      <span className="text-sm font-semibold text-[#475569]">{addRateForm.isFlatRate ? 'Yes' : 'No'}</span>
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Status</label>
                    <select value={addRateForm.status} onChange={(e) => setAddRateForm(f => ({ ...f, status: e.target.value }))}
                      className="w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] appearance-none">
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                {/* Basic Weight + Zones */}
                <div>
                  <p className="text-xs font-bold text-[#64748B] uppercase tracking-wide mb-3">Basic Rate</p>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-[#94A3B8] mb-1">Weight (gm)</label>
                      <input type="number" placeholder="0" value={addRateForm.basicWeight} onChange={(e) => setAddRateForm(f => ({ ...f, basicWeight: e.target.value }))}
                        className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" />
                    </div>
                    {(['A','B','C','D','E'] as const).map(z => (
                      <div key={z}>
                        <label className="block text-[10px] font-semibold text-[#94A3B8] mb-1">Zone {z} (₹)</label>
                        <input type="number" placeholder="0" value={(addRateForm as any)[`basicZone${z}`]} onChange={(e) => setAddRateForm(f => ({ ...f, [`basicZone${z}`]: e.target.value }))}
                          className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Additional Weight + Zones */}
                <div>
                  <p className="text-xs font-bold text-[#64748B] uppercase tracking-wide mb-3">Additional Rate</p>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-[#94A3B8] mb-1">Weight (gm)</label>
                      <input type="number" placeholder="0" value={addRateForm.addWeight} onChange={(e) => setAddRateForm(f => ({ ...f, addWeight: e.target.value }))}
                        className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" />
                    </div>
                    {(['A','B','C','D','E'] as const).map(z => (
                      <div key={z}>
                        <label className="block text-[10px] font-semibold text-[#94A3B8] mb-1">Zone {z} (₹)</label>
                        <input type="number" placeholder="0" value={(addRateForm as any)[`addZone${z}`]} onChange={(e) => setAddRateForm(f => ({ ...f, [`addZone${z}`]: e.target.value }))}
                          className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* COD */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">COD Charge (₹)</label>
                    <input type="number" placeholder="0" value={addRateForm.codCharge} disabled={addRateForm.isFlatRate}
                      onChange={(e) => setAddRateForm(f => ({ ...f, codCharge: e.target.value }))}
                      className={`w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] ${addRateForm.isFlatRate ? 'opacity-50' : ''}`} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">COD % </label>
                    <input type="number" placeholder="0" value={addRateForm.codPercentage} disabled={addRateForm.isFlatRate}
                      onChange={(e) => setAddRateForm(f => ({ ...f, codPercentage: e.target.value }))}
                      className={`w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] ${addRateForm.isFlatRate ? 'opacity-50' : ''}`} />
                  </div>
                </div>

                {addRateError && <p className="text-xs text-red-500 font-medium">{addRateError}</p>}
              </div>

              <div className="px-6 py-5 border-t border-[#E2E8F0] flex justify-end gap-3 shrink-0">
                <button onClick={() => setAddRateModal(false)}
                  className="px-5 h-11 rounded-[14px] font-semibold text-sm text-[#475569] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] transition-all">
                  Cancel
                </button>
                <button onClick={handleAddRateCard} disabled={addingRate}
                  className="px-6 h-11 rounded-[14px] font-semibold text-sm text-white bg-[#00A86B] hover:bg-[#009B63] transition-all shadow-sm flex items-center gap-2 disabled:opacity-60">
                  {addingRate ? <><Spinner /> Saving...</> : <><Save className="w-4 h-4" /> Save Rate Card</>}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Costing — confirm before an existing cost changes every seller's rate */}
      <AnimatePresence>
        {costingConfirm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0, scale: 0.96, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              role="alertdialog" aria-modal="true" aria-labelledby="costing-confirm-title"
              className="w-full max-w-[480px] bg-white rounded-[24px] shadow-[0_40px_80px_-16px_rgba(0,0,0,0.2)] border border-[#E2E8F0] overflow-hidden max-h-[90vh] flex flex-col">
              <div className="px-6 py-5 border-b border-[#E2E8F0] shrink-0">
                <h3 id="costing-confirm-title" className="text-base font-bold text-[#0F172A]">Please cross check all the rates</h3>
                <p className="text-[13px] text-[#64748B] mt-1">
                  This will update your existing rate cards. The increase or decrease is applied automatically to <b>{costingConfirm.rateCards} rate card(s)</b> and <b>{costingConfirm.plans} seller plan(s)</b>, and it cannot be undone automatically.
                </p>
              </div>
              <div className="px-6 py-4 overflow-y-auto">
                <p className="text-xs font-bold text-[#475569] mb-2">Services with a changed rate ({costingConfirm.changedServices.length})</p>
                <ul className="text-[13px] text-[#0F172A] list-disc pl-5 space-y-1">
                  {costingConfirm.changedServices.map((s) => <li key={s}>{s}</li>)}
                </ul>
              </div>
              <div className="px-6 py-4 border-t border-[#E2E8F0] flex flex-col-reverse sm:flex-row sm:justify-end gap-2 shrink-0">
                <button type="button" disabled={costingConfirmBusy} onClick={() => setCostingConfirm(null)}
                  className="h-10 px-4 rounded-full border border-[#E2E8F0] bg-white text-[#475569] text-xs font-bold hover:bg-[#F8FAFC] disabled:opacity-60">
                  Cancel, let me check
                </button>
                <button type="button" disabled={costingConfirmBusy}
                  onClick={async () => {
                    setCostingConfirmBusy(true);
                    try { await costingConfirm.run(); } finally { setCostingConfirmBusy(false); setCostingConfirm(null); }
                  }}
                  className="h-10 px-4 rounded-full bg-[#00A86B] text-white text-xs font-bold hover:opacity-90 disabled:opacity-60">
                  {costingConfirmBusy ? 'Updating...' : 'Yes, I have checked. Update all rates'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Costing — Add Rate Card Modal */}
      <AnimatePresence>
        {addCostingRateModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4"
            onClick={() => setAddCostingRateModal(false)}>
            <motion.div initial={{ opacity: 0, scale: 0.96, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              className="w-full max-w-[560px] bg-white rounded-[24px] shadow-[0_40px_80px_-16px_rgba(0,0,0,0.2)] border border-[#E2E8F0] overflow-hidden max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}>
              <div className="px-6 py-5 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">Add Rate Card</h3>
                  <p className="text-xs text-[#94A3B8] mt-0.5">Create a new costing rate card entry</p>
                </div>
                <button onClick={() => setAddCostingRateModal(false)} className="w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5">
                {/* Provider + Service */}
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Courier Provider</label>
                    <select value={addCostingRateForm.providerName}
                      onChange={(e) => setAddCostingRateForm(f => ({ ...f, providerName: e.target.value, serviceName: '' }))}
                      className="w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] appearance-none">
                      <option value="">Select Provider</option>
                      {providers.map((p: any) => <option key={p._id} value={p.courierName}>{p.courierName}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Courier Service</label>
                    <select value={addCostingRateForm.serviceName} onChange={(e) => setAddCostingRateForm(f => ({ ...f, serviceName: e.target.value }))}
                      disabled={!addCostingRateForm.providerName}
                      className="w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] appearance-none disabled:opacity-50">
                      <option value="">Select Service</option>
                      {services.filter((s: any) => s.provider === addCostingRateForm.providerName).map((s: any) => (
                        <option key={s._id} value={s.name}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Flat Rate + Status */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Flat Rate</label>
                    <button type="button" onClick={() => setAddCostingRateForm(f => ({ ...f, isFlatRate: !f.isFlatRate, codCharge: !f.isFlatRate ? '0' : f.codCharge, codPercentage: !f.isFlatRate ? '0' : f.codPercentage }))}
                      className="flex items-center gap-2 h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] w-full">
                      <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${addCostingRateForm.isFlatRate ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${addCostingRateForm.isFlatRate ? 'translate-x-4' : 'translate-x-0.5'}`} />
                      </span>
                      <span className="text-sm font-semibold text-[#475569]">{addCostingRateForm.isFlatRate ? 'Yes' : 'No'}</span>
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">Status</label>
                    <select value={addCostingRateForm.status} onChange={(e) => setAddCostingRateForm(f => ({ ...f, status: e.target.value }))}
                      className="w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] appearance-none">
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                {/* Basic Weight + Zones */}
                <div>
                  <p className="text-xs font-bold text-[#64748B] uppercase tracking-wide mb-3">Basic Rate</p>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-[#94A3B8] mb-1">Weight (gm)</label>
                      <input type="number" placeholder="0" value={addCostingRateForm.basicWeight} onChange={(e) => setAddCostingRateForm(f => ({ ...f, basicWeight: e.target.value }))}
                        className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" />
                    </div>
                    {(['A','B','C','D','E'] as const).map(z => (
                      <div key={z}>
                        <label className="block text-[10px] font-semibold text-[#94A3B8] mb-1">Zone {z} (₹)</label>
                        <input type="number" placeholder="0" value={(addCostingRateForm as any)[`basicZone${z}`]} onChange={(e) => setAddCostingRateForm(f => ({ ...f, [`basicZone${z}`]: e.target.value }))}
                          className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Additional Weight + Zones */}
                <div>
                  <p className="text-xs font-bold text-[#64748B] uppercase tracking-wide mb-3">Additional Rate</p>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-[#94A3B8] mb-1">Weight (gm)</label>
                      <input type="number" placeholder="0" value={addCostingRateForm.addWeight} onChange={(e) => setAddCostingRateForm(f => ({ ...f, addWeight: e.target.value }))}
                        className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" />
                    </div>
                    {(['A','B','C','D','E'] as const).map(z => (
                      <div key={z}>
                        <label className="block text-[10px] font-semibold text-[#94A3B8] mb-1">Zone {z} (₹)</label>
                        <input type="number" placeholder="0" value={(addCostingRateForm as any)[`addZone${z}`]} onChange={(e) => setAddCostingRateForm(f => ({ ...f, [`addZone${z}`]: e.target.value }))}
                          className="w-full h-9 px-3 bg-white border border-[#E2E8F0] rounded-lg text-[13px] font-semibold text-[#0F172A] focus:border-[#00A86B] focus:outline-none" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* COD */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">COD Charge (₹)</label>
                    <input type="number" placeholder="0" value={addCostingRateForm.codCharge} disabled={addCostingRateForm.isFlatRate}
                      onChange={(e) => setAddCostingRateForm(f => ({ ...f, codCharge: e.target.value }))}
                      className={`w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] ${addCostingRateForm.isFlatRate ? 'opacity-50' : ''}`} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] mb-2 uppercase tracking-wide">COD % </label>
                    <input type="number" placeholder="0" value={addCostingRateForm.codPercentage} disabled={addCostingRateForm.isFlatRate}
                      onChange={(e) => setAddCostingRateForm(f => ({ ...f, codPercentage: e.target.value }))}
                      className={`w-full h-11 px-4 bg-white border border-[#E2E8F0] rounded-[14px] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#00A86B] ${addCostingRateForm.isFlatRate ? 'opacity-50' : ''}`} />
                  </div>
                </div>

                {addCostingRateError && <p className="text-xs text-red-500 font-medium">{addCostingRateError}</p>}
              </div>

              <div className="px-6 py-5 border-t border-[#E2E8F0] flex justify-end gap-3 shrink-0">
                <button onClick={() => setAddCostingRateModal(false)}
                  className="px-5 h-11 rounded-[14px] font-semibold text-sm text-[#475569] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] transition-all">
                  Cancel
                </button>
                <button onClick={() => handleAddCostingRateCard()} disabled={addingCostingRate}
                  className="px-6 h-11 rounded-[14px] font-semibold text-sm text-white bg-[#00A86B] hover:bg-[#009B63] transition-all shadow-sm flex items-center gap-2 disabled:opacity-60">
                  <Save className="w-4 h-4" /> {addingCostingRate ? 'Saving...' : 'Save Rate Card'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AdminLayout>
  );
}

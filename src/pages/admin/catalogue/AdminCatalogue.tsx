import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Plus, Search, Download, RefreshCw, MoreHorizontal, Pencil, Copy, Trash2, Power, ChevronDown, Upload, FileDown,
  Boxes, CheckCircle2, AlertTriangle, IndianRupee, Package, X, Tag, Barcode, Hash, Layers, Ruler, ShoppingCart, Settings,
} from 'lucide-react';
import { AdminLayout } from '../../../components/admin/layout/AdminLayout';
import { apiClient } from '../../../services/apiClient';
import { useAdminTab } from '../../../context/AdminUserContext';
import { TruncatedText } from '../../../components/ui/TruncatedText';
import { StatusRibbon } from '../../../components/ui/StatusRibbon';
import { AnchoredMenu } from '../../../components/ui/AnchoredMenu';
import { GlassDropdown } from '../../../components/ui/GlassDropdown';
import { usePagination, DesktopPagination } from '../../../hooks/usePagination';
import { MobilePaginationBar } from '../../../hooks/useMobilePaginationBar';
import { CatalogueEmptyState } from './CatalogueEmptyState';
import { ProductFormModal } from './ProductFormModal';
import { TableLoader } from '../../../components/ui/TableLoader';
import {
  deleteProducts, dimsOf, fetchProducts, importProducts, inr, saveProduct, setProductsStatus, EMPTY_PRODUCT,
  type Product, type ProductInput, type ProductStatus,
} from './catalogueStore';

/* Setup & Manage → Catalogue. The seller's products (SKU, price, tax, box size) to pick from on new orders.
   Stored in the backend (/catalogue, per seller and company); Add Order searches the active ones. */

const LOW_STOCK = 5;
type SearchField = 'name' | 'sku' | 'hsn';
const SEARCH_FIELDS: { value: SearchField; label: string }[] = [
  { value: 'name', label: 'Name' }, { value: 'sku', label: 'SKU' }, { value: 'hsn', label: 'HSN' },
];
const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'all', label: 'All statuses' },
];

function StatusSwitch({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onToggle}
      className={`relative inline-flex items-center w-9 h-5 rounded-full transition-colors ${on ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
      <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} className={`absolute w-4 h-4 rounded-full bg-white shadow ${on ? 'right-0.5' : 'left-0.5'}`} />
    </button>
  );
}

/** Circular status filter (the shared glass select is see-through on a white page). */
function StatusSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  const current = STATUS_OPTIONS.find(o => o.value === value);
  const dot = (v: string) => (v === 'active' ? 'bg-[#00A86B]' : v === 'inactive' ? 'bg-[#94A3B8]' : 'bg-[#CBD5E1]');
  return (
    <div ref={ref} className="relative w-[160px] shrink-0">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}
        className={`w-full h-10 pl-4 pr-3 rounded-full border bg-white text-[12.5px] font-semibold text-[#334155] flex items-center gap-2 transition-all ${open ? 'border-[#00A86B] ring-2 ring-[#00A86B]/10' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}>
        <span className={`w-2 h-2 rounded-full ${dot(value)}`} />
        <span className="truncate">{current?.label}</span>
        <ChevronDown className={`w-4 h-4 ml-auto text-[#94A3B8] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="listbox" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.12 }}
            className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_8px_24px_-8px_rgba(15,23,42,0.2)] p-1 z-50">
            {STATUS_OPTIONS.map(o => (
              <button key={o.value} role="option" aria-selected={o.value === value} onClick={() => { onChange(o.value); setOpen(false); }}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-full text-[12.5px] text-left ${o.value === value ? 'bg-[#F0FDF4] text-[#00875A] font-semibold' : 'text-[#334155] hover:bg-[#F8FAFC]'}`}>
                <span className={`w-2 h-2 rounded-full ${dot(o.value)}`} />{o.label}
                {o.value === value && <CheckCircle2 className="w-3.5 h-3.5 ml-auto" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ChannelTag({ channel }: { channel: string }) {
  const custom = !channel || channel === 'Custom';
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap ${custom ? 'bg-[#F1F5F9] text-[#475569]' : 'bg-[#EEF2FF] text-[#4338CA]'}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${custom ? 'bg-[#94A3B8]' : 'bg-[#6366F1]'}`} />{custom ? 'Custom' : channel}
    </span>
  );
}

const csvEsc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const CSV_HEAD = ['Name', 'Category', 'SKU', 'HSN', 'Quantity', 'Unit Price', 'Weight (kg)', 'Length (cm)', 'Width (cm)', 'Height (cm)', 'Package', 'Channel', 'Status'];

function downloadCsv(name: string, rows: (string | number | null)[][]) {
  const blob = new Blob(['﻿' + rows.map(r => r.map(csvEsc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Tiny CSV parser (quoted fields, commas, newlines inside quotes). */
function parseCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out.filter(r => r.some(c => c.trim()));
}

export function AdminCatalogue() {
  const { currentUserId } = useAdminTab();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [channelOptions, setChannelOptions] = useState<string[]>([]);

  const [searchField, setSearchField] = useState<SearchField>('name');
  const [fieldOpen, setFieldOpen] = useState(false);
  const [q, setQ] = useState('');
  const [channels, setChannels] = useState<string[]>([]);
  const [status, setStatus] = useState<'active' | 'inactive' | 'all'>('active');

  const [selected, setSelected] = useState<string[]>([]);
  const [showAction, setShowAction] = useState(false);
  const [menu, setMenu] = useState<{ id: string; top: number; anchorTop: number; left: number } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); window.setTimeout(() => setToast(null), kind === 'err' ? 6000 : 3200); };
  const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message) || fallback;

  const reload = useCallback(async () => {
    try { setProducts(await fetchProducts()); setLoadError(''); }
    catch (e) { setLoadError(errText(e, 'Could not load your catalogue')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { setLoading(true); reload(); }, [reload, currentUserId]);

  // channel names for the filter: connected stores (read-only) + "Custom"
  useEffect(() => {
    apiClient.get('/channel/getAllChannel')
      .then(res => setChannelOptions(((res.data?.data || []) as { storeName?: string; channel?: string }[]).map(c => c.storeName || c.channel || '').filter(Boolean)))
      .catch(() => setChannelOptions([]));
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (showAction && !actionRef.current?.contains(e.target as Node)) setShowAction(false);
      if (fieldOpen && !fieldRef.current?.contains(e.target as Node)) setFieldOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showAction, fieldOpen]);

  const refresh = () => {
    setRefreshing(true);
    reload().finally(() => setRefreshing(false));
  };

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter(p => {
      if (status !== 'all' && p.status !== status) return false;
      if (channels.length && !channels.includes(p.channel || 'Custom')) return false;
      if (!term) return true;
      const v = searchField === 'name' ? `${p.name} ${p.category}` : searchField === 'sku' ? p.sku : p.hsn;
      return v.toLowerCase().includes(term);
    });
  }, [products, q, searchField, channels, status]);

  const { page, setPage, totalPages, paginatedData, startIndex, endIndex, totalItems, rowsPerPage, setRowsPerPage } =
    usePagination({ data: filtered, perPage: 20 });

  useEffect(() => { setSelected(s => s.filter(id => products.some(p => p.id === id))); }, [products]);

  const stats = useMemo(() => ([
    { label: 'Total products', value: products.length.toLocaleString('en-IN'), icon: Boxes },
    { label: 'Active', value: products.filter(p => p.status === 'active').length.toLocaleString('en-IN'), icon: CheckCircle2 },
    { label: `Low stock (≤ ${LOW_STOCK})`, value: products.filter(p => p.quantity <= LOW_STOCK).length.toLocaleString('en-IN'), icon: AlertTriangle, warn: true },
    { label: 'Stock value', value: inr(products.reduce((s, p) => s + p.unitPrice * p.quantity, 0)), icon: IndianRupee },
  ]), [products]);

  const pageIds = paginatedData.map(p => p.id);
  const allOnPage = pageIds.length > 0 && pageIds.every(id => selected.includes(id));
  const toggle = (id: string) => setSelected(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const togglePage = () => setSelected(s => (allOnPage ? s.filter(id => !pageIds.includes(id)) : Array.from(new Set([...s, ...pageIds]))));

  const channelFilterOptions = useMemo(() => {
    const names = new Set(['Custom', ...channelOptions, ...products.map(p => p.channel || 'Custom')]);
    return Array.from(names).map(n => ({ value: n, label: n }));
  }, [channelOptions, products]);

  const hasFilters = q.trim() !== '' || channels.length > 0 || status !== 'active';
  const clearFilters = () => { setQ(''); setChannels([]); setStatus('active'); };

  // ── actions ──
  const openAdd = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (p: Product) => { setEditing(p); setFormOpen(true); };

  const onSaved = async (input: ProductInput, id?: string, addAnother?: boolean) => {
    await saveProduct(input, id); // throws with the reason: the form shows it and stays open
    await reload();
    flash('ok', id ? 'Product updated' : `“${input.name}” added to your catalogue`);
    if (!addAnother) setFormOpen(false);
  };

  // opens the form pre-filled as a NEW product (empty id) with a distinct SKU
  const duplicate = (p: Product) => {
    setEditing({ ...p, id: '', sku: `${p.sku}-COPY`, name: `${p.name} (copy)` });
    setFormOpen(true);
  };

  const setStatusFor = async (ids: string[], s: ProductStatus) => {
    try { await setProductsStatus(ids, s); } catch (e) { flash('err', errText(e, 'Could not update the products')); return; }
    await reload();
    flash('ok', `${ids.length} product${ids.length === 1 ? '' : 's'} marked ${s}`);
  };

  const doDelete = async (ids: string[]) => {
    try { await deleteProducts(ids); } catch (e) { flash('err', errText(e, 'Could not delete the products')); return; }
    await reload();
    setConfirmDelete(null);
    setSelected(s => s.filter(id => !ids.includes(id)));
    flash('ok', `${ids.length} product${ids.length === 1 ? '' : 's'} deleted`);
  };

  const exportCsv = (ids?: string[]) => {
    const list = ids?.length ? products.filter(p => ids.includes(p.id)) : filtered;
    if (!list.length) { flash('err', 'Nothing to export'); return; }
    downloadCsv(`catalogue-${new Date().toISOString().slice(0, 10)}.csv`, [CSV_HEAD, ...list.map(p => {
      const d = dimsOf(p);
      return [p.name, p.category, p.sku, p.hsn, p.quantity, p.unitPrice, d.weight, d.length, d.width, d.height, d.preset?.name || '', p.channel || 'Custom', p.status];
    })]);
  };

  const downloadTemplate = () => downloadCsv('catalogue-template.csv', [CSV_HEAD.slice(0, 10), ['Cotton Kurta Blue M', 'Apparel', 'KUR-BLU-M', '6109', 25, 799, 0.4, 30, 25, 4]]);

  const importCsv = async (file: File) => {
    const rows = parseCsv(await file.text());
    if (rows.length < 2) { flash('err', 'The file has no product rows'); return; }
    const head = rows[0].map(h => h.trim().toLowerCase());
    const col = (name: string) => head.findIndex(h => h.startsWith(name));
    const idx = { name: col('name'), category: col('category'), sku: col('sku'), hsn: col('hsn'), gst: col('gst'), qty: col('quantity'), price: col('unit price'), weight: col('weight'), length: col('length'), width: col('width'), height: col('height') };
    if (idx.name < 0 || idx.sku < 0 || idx.price < 0) { flash('err', 'Use the template: Name, SKU and Unit Price columns are required'); return; }
    const existing = new Set(products.map(p => p.sku.toLowerCase()));
    const batch: ProductInput[] = [];
    let skipped = 0;
    const num = (r: string[], i: number) => (i >= 0 && r[i]?.trim() !== '' && !Number.isNaN(Number(r[i])) ? Number(r[i]) : null);
    for (const r of rows.slice(1)) {
      const name = r[idx.name]?.trim(); const sku = r[idx.sku]?.trim().toUpperCase(); const price = num(r, idx.price);
      if (!name || !sku || !price || existing.has(sku.toLowerCase())) { skipped++; continue; }
      batch.push({
        ...EMPTY_PRODUCT, name, sku, unitPrice: price,
        category: idx.category >= 0 ? r[idx.category]?.trim() || '' : '',
        hsn: idx.hsn >= 0 ? (r[idx.hsn] || '').replace(/\D/g, '').slice(0, 8) : '',
        gst: null, quantity: Math.max(1, Math.floor(num(r, idx.qty) ?? 1)),
        weight: num(r, idx.weight), length: num(r, idx.length), width: num(r, idx.width), height: num(r, idx.height),
      });
      existing.add(sku.toLowerCase());
    }
    if (!batch.length) { flash('err', `No products imported${skipped ? `: ${skipped} skipped (missing fields or duplicate SKU)` : ''}`); return; }
    try {
      const r = await importProducts(batch);
      skipped += r.skipped;
      await reload();
      flash(r.added ? 'ok' : 'err', `${r.added} product${r.added === 1 ? '' : 's'} imported${skipped ? `, ${skipped} skipped (missing fields, invalid values or duplicate SKU)` : ''}`);
    } catch (e) { flash('err', errText(e, 'Could not import the products')); }
  };

  const dimsCell = (p: Product) => {
    const d = dimsOf(p);
    if (!d.length && !d.weight) return <span className="text-[#94A3B8]">—</span>;
    return (
      <div className="leading-[18px]">
        {d.length && d.width && d.height ? <div className="tabular-nums">{d.length}×{d.width}×{d.height} cm</div> : null}
        {d.weight != null && <div className="text-[#94A3B8] tabular-nums">{d.weight} kg</div>}
      </div>
    );
  };

  const rowMenu = menu && products.find(p => p.id === menu.id);

  return (
    <AdminLayout>
      <div className="qp-jakarta flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-white overflow-hidden">

        {/* Top bar — desktop */}
        <div className="hidden md:flex items-center justify-between gap-3 px-6 py-4 border-b border-[#E2E8F0] shrink-0">
          <div>
            <h1 className="text-[20px] leading-[28px] font-extrabold tracking-[-0.02em] text-[#0F172A]">Catalogue</h1>
            <p className="text-[13px] text-[#64748B] mt-0.5">Your products with SKU, price, tax and box size — ready to pick on new orders</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => fileRef.current?.click()} className="h-9 px-3.5 rounded-full border border-[#E2E8F0] text-[13px] font-semibold text-[#475569] inline-flex items-center gap-1.5 hover:border-[#00A86B] hover:text-[#00A86B] transition-colors">
              <Upload className="w-3.5 h-3.5" /> Import
            </button>
            <button onClick={openAdd} className="h-9 pl-3 pr-4 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shadow-[0_6px_14px_-8px_rgba(0,168,107,0.8)] active:scale-[0.97] transition-all">
              <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center"><Plus className="w-3.5 h-3.5" strokeWidth={2.75} /></span>
              Add Product
            </button>
          </div>
        </div>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importCsv(f); e.target.value = ''; }} />

        {/* Top bar — mobile */}
        <div className="md:hidden px-3 py-2.5 border-b border-[#E2E8F0] flex items-center gap-2 bg-white shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or SKU…"
              className="w-full h-9 pl-9 pr-3 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-2 focus:ring-[#00A86B]/10" />
          </div>
          <button onClick={() => exportCsv()} aria-label="Export CSV" className="w-9 h-9 rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569] bg-white shrink-0"><Download className="w-4 h-4" /></button>
          <button onClick={openAdd} aria-label="Add product" className="w-9 h-9 rounded-full bg-[#00A86B] text-white flex items-center justify-center shrink-0 shadow-sm"><Plus className="w-4 h-4" /></button>
        </div>

        {/* Stats */}
        {products.length > 0 && (
          <div className="px-3 md:px-6 pt-3 md:pt-4 pb-3 shrink-0">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 md:gap-3">
              {stats.map((s, i) => (
                <motion.div key={s.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                  className="group rounded-xl border border-[#E2E8F0] px-3 py-2.5 md:px-5 md:py-2.5 flex items-center justify-between gap-2 md:gap-4 md:bg-white md:border-[#EEF2F6] md:shadow-[0_1px_2px_rgba(16,24,40,0.04),0_6px_18px_-10px_rgba(16,24,40,0.10)] md:transition-[border-color,box-shadow] md:duration-200 md:hover:border-[#E2E8F0] md:hover:shadow-[0_2px_4px_rgba(16,24,40,0.05),0_12px_24px_-12px_rgba(16,24,40,0.16)]">
                  <div className="min-w-0">
                    <div className="text-[11.5px] md:text-[12.5px] font-medium text-[#64748B] leading-tight md:truncate">{s.label}</div>
                    <div className="text-[18px] md:text-[22px] font-bold md:tracking-[-0.02em] text-[#0F172A] tabular-nums leading-tight md:leading-none mt-0.5 md:mt-1.5 truncate">{s.value}</div>
                  </div>
                  {/* phones: the original small tile; md+: a larger neutral tile with a duotone icon (amber stays for low stock) */}
                  <span className={`md:hidden w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${s.warn ? 'bg-[#FFF7ED] text-[#EA580C]' : 'bg-[#F0FDF4] text-[#00A86B]'}`}><s.icon className="w-4 h-4" /></span>
                  <span aria-hidden className={`hidden md:flex w-11 h-11 rounded-xl border items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${s.warn ? 'bg-[#FFF7ED] border-[#FDE7CF] text-[#EA580C]' : 'bg-[#F8FAFC] border-[#EEF2F6] text-[#334155] group-hover:text-[#0F172A]'}`}>
                    <s.icon className="w-[22px] h-[22px]" strokeWidth={1.6} fill="currentColor" fillOpacity={0.08} />
                  </span>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* Filter bar — desktop */}
        <div className="hidden md:flex items-center gap-3 px-6 py-3 border-y border-[#F1F5F9] bg-white shrink-0">
          {/* field + search */}
          <div ref={fieldRef} className="relative flex items-center h-10 w-[300px] shrink-0 rounded-full border border-[#E2E8F0] bg-white focus-within:border-[#00A86B] focus-within:ring-2 focus-within:ring-[#00A86B]/10 transition-all">
            <button type="button" onClick={() => setFieldOpen(o => !o)} className="h-full pl-4 pr-2.5 flex items-center gap-1 text-[12.5px] font-semibold text-[#334155] border-r border-[#E2E8F0] shrink-0">
              {SEARCH_FIELDS.find(f => f.value === searchField)?.label}
              <ChevronDown className={`w-3.5 h-3.5 text-[#94A3B8] transition-transform ${fieldOpen ? 'rotate-180' : ''}`} />
            </button>
            <Search className="w-3.5 h-3.5 text-[#94A3B8] ml-2.5 shrink-0" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={`Search by ${searchField === 'name' ? 'name' : searchField.toUpperCase()}`}
              className="flex-1 min-w-0 h-full px-2 bg-transparent text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none" />
            {q && <button onClick={() => setQ('')} aria-label="Clear search" className="mr-2 text-[#94A3B8] hover:text-[#475569]"><X className="w-3.5 h-3.5" /></button>}
            <AnimatePresence>
              {fieldOpen && (
                <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.12 }}
                  className="absolute left-0 top-full mt-1.5 w-32 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_8px_24px_-8px_rgba(15,23,42,0.2)] p-1 z-50">
                  {SEARCH_FIELDS.map(f => (
                    <button key={f.value} onClick={() => { setSearchField(f.value); setFieldOpen(false); }}
                      className={`w-full text-left px-3 py-2 rounded-full text-[12.5px] ${searchField === f.value ? 'text-[#00A86B] font-semibold bg-[#F0FDF4]' : 'text-[#334155] hover:bg-[#F8FAFC]'}`}>{f.label}</button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <GlassDropdown label="Channels" options={channelFilterOptions} selected={channels} onChange={setChannels} className="w-[190px] shrink-0 [&_.glass-dropdown-trigger]:w-full! [&_.glass-dropdown-trigger]:h-10! [&_.glass-dropdown-trigger]:min-w-0!" />
          <StatusSelect value={status} onChange={v => setStatus(v as typeof status)} />
          {hasFilters && <button onClick={clearFilters} className="text-[12px] font-semibold text-[#00A86B] hover:underline px-1">Clear all</button>}

          <div className="ml-auto flex items-center gap-2">
            {selected.length > 0 && (
              <span className="text-[12px] text-[#475569] whitespace-nowrap"><b className="text-[#0F172A]">{selected.length}</b> selected · <button onClick={() => setSelected([])} className="text-[#94A3B8] hover:text-[#475569]">Clear</button></span>
            )}
            <div className="relative" ref={actionRef}>
              <button onClick={() => selected.length && setShowAction(v => !v)} disabled={!selected.length}
                className={`py-2 pl-4 pr-8 rounded-[32px] border text-xs leading-[18px] flex items-center font-medium relative transition-colors ${!selected.length ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#CBD5E1] cursor-not-allowed' : 'border-[#03C27D] bg-white text-[#64748B] hover:bg-[#F0FDF9]'}`}>
                Action <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              </button>
              {showAction && (
                <div className="absolute right-0 top-full mt-2 w-[190px] bg-white rounded-xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.1)] border border-[#E2E8F0] py-2 z-50">
                  <button onClick={() => { setShowAction(false); setStatusFor(selected, 'active'); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-[13px] text-[#334155] hover:bg-[#F0FDF4]"><CheckCircle2 className="w-3.5 h-3.5 text-[#00A86B]" /> Mark active</button>
                  <button onClick={() => { setShowAction(false); setStatusFor(selected, 'inactive'); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-[13px] text-[#334155] hover:bg-[#F0FDF4]"><Power className="w-3.5 h-3.5 text-[#64748B]" /> Mark inactive</button>
                  <button onClick={() => { setShowAction(false); exportCsv(selected); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-[13px] text-[#334155] hover:bg-[#F0FDF4]"><Download className="w-3.5 h-3.5 text-[#64748B]" /> Export selected</button>
                  <button onClick={() => { setShowAction(false); setConfirmDelete(selected); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-[13px] text-red-600 hover:bg-red-50 border-t border-[#F1F5F9]"><Trash2 className="w-3.5 h-3.5" /> Delete selected</button>
                </div>
              )}
            </div>
            <button onClick={() => exportCsv()} title="Export CSV" aria-label="Export CSV" className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:border-[#00A86B] hover:text-[#00A86B] transition-colors"><Download className="w-4 h-4" /></button>
            <button onClick={refresh} title="Refresh" aria-label="Refresh" className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:border-[#00A86B] hover:text-[#00A86B] transition-colors">
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Body */}
        {loading ? (
          <div className="relative flex-1 min-h-[240px]"><TableLoader /></div>
        ) : loadError ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-[13px] text-red-600">{loadError}</p>
            <button onClick={refresh} className="h-9 px-4 rounded-full border border-[#E2E8F0] text-[13px] font-semibold text-[#475569] hover:border-[#00A86B] hover:text-[#00A86B]">Try again</button>
          </div>
        ) : products.length === 0 ? (
          <CatalogueEmptyState onAdd={openAdd} onImport={() => fileRef.current?.click()} />
        ) : filtered.length === 0 ? (
          <CatalogueEmptyState filtered />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-auto w-full relative">
                <table className="w-full text-left border-collapse min-w-[1180px]">
                  <thead className="sticky top-0 z-40 bg-[#E6F9F2] shadow-sm">
                    <tr className="text-xs leading-[18px] font-medium text-[#64748B] capitalize border border-[#B9EFDB]">
                      <th className="py-2 pl-6 pr-2 w-10"><input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={togglePage} className="rounded border-[#00A86B] accent-[#00A86B] w-3.5 h-3.5 cursor-pointer" /></th>
                      <th className="py-2 px-3 whitespace-nowrap"><div className="flex items-center gap-1"><Tag className="w-3.5 h-3.5 shrink-0" /><span>Name</span></div></th>
                      <th className="py-2 px-3 whitespace-nowrap"><div className="flex items-center gap-1"><Barcode className="w-3.5 h-3.5 shrink-0" /><span>SKU</span></div></th>
                      <th className="py-2 px-3 whitespace-nowrap"><div className="flex items-center gap-1"><Hash className="w-3.5 h-3.5 shrink-0" /><span>HSN</span></div></th>
                      <th className="py-2 px-3 whitespace-nowrap"><div className="flex items-center gap-1"><Layers className="w-3.5 h-3.5 shrink-0" /><span>Quantity</span></div></th>
                      <th className="py-2 px-3 whitespace-nowrap"><div className="flex items-center gap-1"><IndianRupee className="w-3.5 h-3.5 shrink-0" /><span>Unit Price (₹)</span></div></th>
                      <th className="py-2 px-3 whitespace-nowrap"><div className="flex items-center gap-1"><Ruler className="w-3.5 h-3.5 shrink-0" /><span>Dimension &amp; Weight</span></div></th>
                      <th className="py-2 px-3 whitespace-nowrap"><div className="flex items-center gap-1"><Package className="w-3.5 h-3.5 shrink-0" /><span>Package</span></div></th>
                      <th className="py-2 px-3 whitespace-nowrap"><div className="flex items-center gap-1"><ShoppingCart className="w-3.5 h-3.5 shrink-0" /><span>Channel</span></div></th>
                      <th className="py-2 px-3 whitespace-nowrap text-center"><div className="flex items-center justify-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 shrink-0" /><span>Status</span></div></th>
                      <th className="py-2 px-3 whitespace-nowrap text-center sticky right-0 bg-[#E6F9F2] w-[84px]"><div className="flex items-center justify-center gap-1"><Settings className="w-3.5 h-3.5 shrink-0" /><span>Action</span></div></th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedData.map((p, i) => {
                      const on = selected.includes(p.id);
                      const bg = on ? 'bg-[#F0FDF4]' : i % 2 === 0 ? 'bg-white' : 'bg-[#FAFBFD]';
                      const d = dimsOf(p);
                      return (
                        <motion.tr key={p.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`border-b border-[#E2E8F0] transition-colors hover:bg-[#F8FAFC] ${bg}`}>
                          <td className="py-3 pl-6 pr-2"><input type="checkbox" aria-label={`Select ${p.name}`} checked={on} onChange={() => toggle(p.id)} className="rounded border-gray-300 accent-[#00A86B] w-3.5 h-3.5 cursor-pointer" /></td>
                          <td className="p-3 max-w-[240px]">
                            <button onClick={() => openEdit(p)} className="text-left flex items-center gap-2.5 min-w-0">
                              <span className="w-8 h-8 rounded-lg bg-[#E6F9F2] text-[#00875A] text-[11px] font-bold flex items-center justify-center shrink-0">{p.name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
                              <span className="min-w-0">
                                <TruncatedText text={p.name} maxLength={26} className="text-[13.5px] leading-[20px] font-semibold text-[#0F172A] hover:text-[#00A86B]" />
                                {p.category && <span className="block text-[11.5px] leading-[16px] text-[#94A3B8] truncate">{p.category}</span>}
                              </span>
                            </button>
                          </td>
                          <td className="p-3 text-[12px] font-semibold text-[#334155] tracking-wide whitespace-nowrap">{p.sku}</td>
                          <td className="p-3 text-[12px] text-[#475569] tabular-nums">{p.hsn || '—'}</td>
                          <td className="p-3 text-[12px] tabular-nums whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1.5 font-semibold ${p.quantity <= LOW_STOCK ? 'text-[#EA580C]' : 'text-[#0F172A]'}`}>
                              {p.quantity <= LOW_STOCK && <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />}{p.quantity.toLocaleString('en-IN')}
                            </span>
                          </td>
                          <td className="p-3 text-[12px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">{inr(p.unitPrice)}</td>
                          <td className="p-3 text-[12px] text-[#475569] whitespace-nowrap">{dimsCell(p)}</td>
                          <td className="p-3 text-[12px] text-[#475569] whitespace-nowrap">{d.preset ? <span className="inline-flex items-center gap-1"><Package className="w-3.5 h-3.5 text-[#94A3B8]" />{d.preset.name}</span> : <span className="text-[#94A3B8]">Custom size</span>}</td>
                          <td className="p-3"><ChannelTag channel={p.channel} /></td>
                          <td className="p-3 text-center"><StatusSwitch on={p.status === 'active'} label={`${p.name} active`} onToggle={() => setStatusFor([p.id], p.status === 'active' ? 'inactive' : 'active')} /></td>
                          <td className={`p-3 sticky right-0 ${bg}`}>
                            <div className="flex justify-center">
                              <button aria-label="Product actions"
                                onClick={e => { if (menu?.id === p.id) { setMenu(null); return; } const r = e.currentTarget.getBoundingClientRect(); setMenu({ id: p.id, top: r.bottom + 4, anchorTop: r.top, left: r.right - 176 }); }}
                                className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors ${menu?.id === p.id ? 'bg-green-100 border-[#00A86B] text-[#00A86B]' : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9]'}`}>
                                <MoreHorizontal className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <DesktopPagination page={page} setPage={setPage} totalPages={totalPages} rowsPerPage={rowsPerPage} setRowsPerPage={setRowsPerPage}
                startIndex={startIndex} endIndex={endIndex} totalItems={totalItems} />
            </div>

            {/* Mobile cards */}
            <div className="md:hidden flex flex-col flex-1 min-h-0 bg-[#F8FAFC]">
              <div className="flex-1 overflow-y-auto">
                <div className="p-2 space-y-2">
                  {paginatedData.map(p => {
                    const d = dimsOf(p);
                    return (
                      <div key={p.id} className="relative bg-white rounded-2xl border border-[#E2E8F0] shadow-sm">
                        <StatusRibbon label={p.status === 'active' ? 'Active' : 'Inactive'} color={p.status === 'active' ? '#00A86B' : '#94A3B8'} />
                        <div className="pt-7 px-3 pb-3">
                          <div className="flex items-start gap-2.5">
                            <span className="w-9 h-9 rounded-lg bg-[#E6F9F2] text-[#00875A] text-[12px] font-bold flex items-center justify-center shrink-0">{p.name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-semibold text-[#0F172A] truncate">{p.name}</div>
                              <div className="text-[11.5px] text-[#64748B] truncate">{p.sku}{p.category && ` · ${p.category}`}</div>
                            </div>
                            <div className="text-[13px] font-bold text-[#0F172A] tabular-nums">{inr(p.unitPrice)}</div>
                          </div>
                          <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11.5px]">
                            <div className="bg-[#F8FAFC] rounded-lg px-2 py-1.5"><div className="text-[#94A3B8]">Qty</div><div className={`font-semibold tabular-nums ${p.quantity <= LOW_STOCK ? 'text-[#EA580C]' : 'text-[#0F172A]'}`}>{p.quantity}</div></div>
                            <div className="bg-[#F8FAFC] rounded-lg px-2 py-1.5"><div className="text-[#94A3B8]">HSN</div><div className="font-semibold text-[#0F172A]">{p.hsn || '—'}</div></div>
                            <div className="bg-[#F8FAFC] rounded-lg px-2 py-1.5"><div className="text-[#94A3B8]">Weight</div><div className="font-semibold text-[#0F172A]">{d.weight != null ? `${d.weight} kg` : '—'}</div></div>
                          </div>
                          <div className="mt-2.5 flex items-center gap-2">
                            <StatusSwitch on={p.status === 'active'} label={`${p.name} active`} onToggle={() => setStatusFor([p.id], p.status === 'active' ? 'inactive' : 'active')} />
                            <ChannelTag channel={p.channel} />
                            <button onClick={() => setConfirmDelete([p.id])} aria-label="Delete" className="ml-auto w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#94A3B8]"><Trash2 className="w-3.5 h-3.5" /></button>
                            <button onClick={() => openEdit(p)} className="h-8 px-3.5 rounded-full border border-[#E2E8F0] text-[12px] font-semibold text-[#475569] inline-flex items-center gap-1"><Pencil className="w-3 h-3" />Edit</button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <MobilePaginationBar {...({ page, setPage, totalPages, rowsPerPage, setRowsPerPage, startIndex, endIndex, totalItems })} />
            </div>
          </>
        )}
      </div>

      {/* Row action menu */}
      {menu && rowMenu && createPortal(
        <>
          <div className="fixed inset-0 z-[998]" onClick={() => setMenu(null)} />
          <AnchoredMenu key={menu.id} anchorTop={menu.anchorTop} anchorBottom={menu.top - 4} left={menu.left}
            className="qp-jakarta z-[999] w-44 bg-white rounded-xl shadow-[0_4px_24px_-4px_rgba(0,0,0,0.15)] border border-[#E2E8F0] py-2">
            <button onClick={() => { setMenu(null); openEdit(rowMenu); }} className="w-full flex items-center gap-2 px-4 py-2 text-[13px] text-[#334155] hover:bg-[#F0FDF4] hover:text-[#00A86B]"><Pencil className="w-3.5 h-3.5" /> Edit</button>
            <button onClick={() => { setMenu(null); duplicate(rowMenu); }} className="w-full flex items-center gap-2 px-4 py-2 text-[13px] text-[#334155] hover:bg-[#F0FDF4] hover:text-[#00A86B]"><Copy className="w-3.5 h-3.5" /> Duplicate</button>
            <button onClick={() => { setMenu(null); setStatusFor([rowMenu.id], rowMenu.status === 'active' ? 'inactive' : 'active'); }} className="w-full flex items-center gap-2 px-4 py-2 text-[13px] text-[#334155] hover:bg-[#F0FDF4] hover:text-[#00A86B]"><Power className="w-3.5 h-3.5" /> Mark {rowMenu.status === 'active' ? 'inactive' : 'active'}</button>
            <button onClick={() => { setMenu(null); setConfirmDelete([rowMenu.id]); }} className="w-full flex items-center gap-2 px-4 py-2 text-[13px] text-red-600 hover:bg-red-50 border-t border-[#F1F5F9] mt-1"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
          </AnchoredMenu>
        </>,
        document.body,
      )}

      <ProductFormModal
        open={formOpen}
        skuTaken={(sku, exceptId) => products.some(p => p.sku.trim().toLowerCase() === sku.trim().toLowerCase() && p.id !== exceptId)}
        editing={editing && editing.id ? editing : null}
        prefill={editing && !editing.id ? editing : null}
        categories={products.map(p => p.category)}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSaved={onSaved}
      />

      {/* Delete confirm */}
      {createPortal(
        <AnimatePresence>
          {confirmDelete && (
            <div className="qp-jakarta fixed inset-0 z-[960] flex items-center justify-center p-4">
              <motion.div className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirmDelete(null)} />
              <motion.div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" initial={{ opacity: 0, scale: 0.96, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center shrink-0"><Trash2 className="w-5 h-5 text-red-500" /></div>
                  <h3 className="text-[15px] font-bold text-[#0F172A]">Delete {confirmDelete.length} product{confirmDelete.length === 1 ? '' : 's'}?</h3>
                </div>
                <p className="text-[13px] text-[#64748B] mb-5">{confirmDelete.length === 1 ? 'This product' : 'These products'} will be removed from your catalogue. Orders already created are not affected.</p>
                <div className="flex gap-3">
                  <button onClick={() => doDelete(confirmDelete)} className="flex-1 h-10 rounded-full bg-red-500 hover:bg-red-600 text-white text-[13px] font-bold">Delete</button>
                  <button onClick={() => setConfirmDelete(null)} className="flex-1 h-10 rounded-full border border-[#E2E8F0] text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC]">Cancel</button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* Template hint for import (desktop) */}
      {products.length > 0 && (
        <button onClick={downloadTemplate} className="qp-jakarta hidden md:inline-flex fixed bottom-4 right-6 z-30 items-center gap-1.5 h-8 px-3 rounded-full bg-white border border-[#E2E8F0] shadow-sm text-[11.5px] font-semibold text-[#64748B] hover:text-[#00A86B] hover:border-[#00A86B]">
          <FileDown className="w-3.5 h-3.5" /> CSV template
        </button>
      )}

      {/* Toast */}
      {createPortal(
        <AnimatePresence>
          {toast && (
            <div className="qp-jakarta fixed inset-x-0 bottom-6 z-[1000] flex justify-center px-4 pointer-events-none">
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
                className={`px-4 py-2.5 rounded-full text-white text-[13px] font-medium shadow-lg inline-flex items-center gap-2 ${toast.kind === 'ok' ? 'bg-[#0F172A]' : 'bg-red-600'}`}>
                {toast.kind === 'ok' ? <CheckCircle2 className="w-4 h-4 text-[#34D399]" /> : <AlertTriangle className="w-4 h-4" />}{toast.msg}
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </AdminLayout>
  );
}

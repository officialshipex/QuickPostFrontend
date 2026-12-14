import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Minus, Plus, Wand2, Package, Ruler, Info, Check, Tag, IndianRupee, Boxes, Loader2 } from 'lucide-react';
import {
  EMPTY_PRODUCT, GST_SLABS, PACKAGE_PRESETS, dimsOf, findBySku, inr, suggestSku, volumetricKg,
  type Product, type ProductInput,
} from './catalogueStore';

/* Add / edit product. Left: the form in three short sections. Right (desktop): a live preview of the product as it
   will appear on an order — price with GST and the weight couriers will bill (dead vs volumetric). */

type Errors = Partial<Record<keyof ProductInput | 'dims', string>>;

const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));
const label = 'block text-[12px] font-semibold text-[#334155] mb-1.5';
const field = (err?: string) =>
  `w-full h-10 px-4 rounded-full border bg-white text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-[3px] transition-[border-color,box-shadow] ${err ? 'border-red-400 focus:ring-red-100' : 'border-[#E2E8F0] hover:border-[#CBD5E1] focus:border-[#00A86B] focus:ring-[#00A86B]/12'}`;

function Err({ msg }: { msg?: string }) {
  return (
    <AnimatePresence initial={false}>
      {msg && (
        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-[11.5px] text-red-500 mt-1 overflow-hidden">
          {msg}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

/** Number input with a unit pinned on the right (Kg / CM / %). */
function UnitInput({ value, onChange, unit, placeholder, err, step = 'any' }: { value: string; onChange: (v: string) => void; unit: string; placeholder: string; err?: string; step?: string }) {
  return (
    <div className="relative">
      <input type="number" inputMode="decimal" min={0} step={step} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className={`${field(err)} pr-12 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`} />
      <span className="absolute right-1.5 top-1.5 bottom-1.5 px-2.5 rounded-full bg-[#F1F5F9] text-[11px] font-semibold text-[#64748B] flex items-center">{unit}</span>
    </div>
  );
}

function Section({ icon: Icon, title, hint, children }: { icon: typeof Tag; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="py-5 first:pt-1 border-b border-[#F1F5F9] last:border-0">
      <div className="flex items-center gap-2 mb-3.5">
        <span className="w-7 h-7 rounded-lg bg-[#E6F9F2] text-[#00A86B] flex items-center justify-center"><Icon className="w-3.5 h-3.5" /></span>
        <h3 className="text-[13.5px] font-bold text-[#0F172A]">{title}</h3>
        {hint && <span className="text-[11.5px] text-[#94A3B8]">· {hint}</span>}
      </div>
      {children}
    </section>
  );
}

/** Isometric box that stretches with the entered dimensions. */
function BoxPreview({ l, w, h }: { l: number; w: number; h: number }) {
  const max = Math.max(l, w, h, 1);
  const L = 26 + (l / max) * 44, Wd = 22 + (w / max) * 36, Ht = 18 + (h / max) * 40;
  const cx = 90, base = 112;
  const c = 0.866, s = 0.5;
  const p = (x: number, y: number, z: number) => `${cx + (x - y) * c},${base - z - (x + y) * s}`;
  return (
    <svg viewBox="0 0 180 130" className="w-full h-[120px]">
      <ellipse cx={cx} cy={base + 6} rx={(L + Wd) * 0.62} ry="7" fill="#0F172A" opacity="0.07" />
      <motion.g initial={false} animate={{ opacity: 1 }}>
        <polygon points={`${p(0, 0, 0)} ${p(L, 0, 0)} ${p(L, 0, Ht)} ${p(0, 0, Ht)}`} fill="#D2F1E3" stroke="#7FD8B2" strokeWidth="1" />
        <polygon points={`${p(0, 0, 0)} ${p(0, Wd, 0)} ${p(0, Wd, Ht)} ${p(0, 0, Ht)}`} fill="#E9F9F2" stroke="#7FD8B2" strokeWidth="1" />
        <polygon points={`${p(0, 0, Ht)} ${p(L, 0, Ht)} ${p(L, Wd, Ht)} ${p(0, Wd, Ht)}`} fill="#F6FDF9" stroke="#7FD8B2" strokeWidth="1" />
        <line x1={p(L / 2, 0, Ht).split(',')[0]} y1={p(L / 2, 0, Ht).split(',')[1]} x2={p(L / 2, Wd, Ht).split(',')[0]} y2={p(L / 2, Wd, Ht).split(',')[1]} stroke="#00A86B" strokeWidth="3" opacity="0.35" />
      </motion.g>
    </svg>
  );
}

export function ProductFormModal({ open, owner, editing, prefill, categories, onClose, onSaved }: {
  open: boolean;
  owner: string;
  editing?: Product | null;
  /** Fills the form for a NEW product (Duplicate). */
  prefill?: Product | null;
  categories: string[];
  onClose: () => void;
  onSaved: (input: ProductInput, id?: string, addAnother?: boolean) => Promise<void> | void;
}) {
  const [form, setForm] = useState<ProductInput>(EMPTY_PRODUCT);
  const [text, setText] = useState({ gst: '', price: '', weight: '', length: '', width: '', height: '' });
  const [mode, setMode] = useState<'custom' | 'package'>('custom');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const reset = (p?: Product | null) => {
    const base: ProductInput = p
      ? (({ id: _i, createdAt: _c, updatedAt: _u, ...rest }) => { void _i; void _c; void _u; return rest; })(p)
      : { ...EMPTY_PRODUCT };
    setForm(base);
    const s = (n: number | null | undefined) => (n == null || n === 0 && !p ? '' : String(n));
    setText({ gst: s(base.gst), price: p ? String(base.unitPrice) : '', weight: s(base.weight), length: s(base.length), width: s(base.width), height: s(base.height) });
    setMode(base.packageId ? 'package' : 'custom');
    setErrors({});
  };

  useEffect(() => { if (open) { reset(editing ?? prefill); setTimeout(() => nameRef.current?.focus(), 120); } }, [open, editing, prefill]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => {
    setForm(f => ({ ...f, [k]: v }));
    setErrors(e => ({ ...e, [k]: undefined, ...(k === 'packageId' || k === 'length' || k === 'width' || k === 'height' ? { dims: undefined } : {}) }));
  };
  const setNum = (k: keyof typeof text, v: string) => {
    setText(t => ({ ...t, [k]: v }));
    const map = { gst: 'gst', price: 'unitPrice', weight: 'weight', length: 'length', width: 'width', height: 'height' } as const;
    const key = map[k];
    if (key === 'unitPrice') set('unitPrice', Number(v) || 0);
    else set(key, numOrNull(v) as never);
  };

  // live numbers for the preview
  const d = dimsOf({ ...form, packageId: mode === 'package' ? form.packageId : '' });
  const vol = volumetricKg(d.length, d.width, d.height);
  const dead = d.weight ?? null;
  const chargeable = vol != null || dead != null ? Math.max(vol ?? 0, dead ?? 0) : null;
  const gstAmt = form.gst ? (form.unitPrice * form.gst) / 100 : 0;
  const stockValue = form.unitPrice * (form.quantity || 0);

  const validate = (): Errors => {
    const e: Errors = {};
    if (!form.name.trim()) e.name = 'Enter the product name';
    if (!form.sku.trim()) e.sku = 'Enter a SKU or generate one';
    else if (findBySku(owner, form.sku, editing?.id)) e.sku = 'Another product already uses this SKU';
    if (form.hsn && !/^\d{4,8}$/.test(form.hsn)) e.hsn = 'HSN is 4 to 8 digits';
    if (form.gst != null && (form.gst < 0 || form.gst > 28)) e.gst = 'GST must be between 0 and 28%';
    if (!form.quantity || form.quantity < 1 || !Number.isInteger(form.quantity)) e.quantity = 'At least 1';
    if (!(form.unitPrice > 0)) e.unitPrice = 'Enter the unit price';
    if (mode === 'custom') {
      const filled = [form.length, form.width, form.height].filter(v => v != null).length;
      if (filled > 0 && filled < 3) e.dims = 'Enter length, width and height — or leave all three empty';
      if ([form.length, form.width, form.height, form.weight].some(v => v != null && !(v > 0))) e.dims = 'Dimensions and weight must be more than 0';
    } else if (!form.packageId) e.dims = 'Pick a package';
    return e;
  };

  const submit = async (addAnother = false) => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const out: ProductInput = {
        ...form,
        name: form.name.trim(), sku: form.sku.trim(), category: form.category.trim(), hsn: form.hsn.trim(),
        ...(mode === 'custom' ? { packageId: '' } : { length: null, width: null, height: null }),
      };
      await onSaved(out, editing?.id, addAnother);
      if (addAnother) { reset(null); setTimeout(() => nameRef.current?.focus(), 50); }
    } finally { setSaving(false); }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const catList = useMemo(() => Array.from(new Set(categories.filter(Boolean))).sort(), [categories]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="qp-jakarta fixed inset-0 z-[950] flex items-end md:items-center justify-center md:p-6">
          <motion.div className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog" aria-modal="true" aria-label={editing ? 'Edit product' : 'Add product'}
            className="relative w-full md:max-w-[980px] max-h-[94vh] md:max-h-[88vh] bg-white rounded-t-[22px] md:rounded-[20px] shadow-[0_30px_80px_-20px_rgba(15,23,42,0.45)] flex flex-col overflow-hidden"
            initial={{ opacity: 0, y: 40, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            {/* header */}
            <div className="flex items-center gap-3 px-5 md:px-6 py-4 border-b border-[#F1F5F9] shrink-0">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00A86B] to-[#008F5B] text-white flex items-center justify-center shadow-[0_6px_14px_-6px_rgba(0,168,107,0.7)]"><Boxes className="w-[18px] h-[18px]" /></span>
              <div className="min-w-0">
                <h2 className="text-[16px] font-bold text-[#0F172A] leading-tight">{editing ? 'Edit product' : 'Add product'}</h2>
                <p className="text-[12px] text-[#64748B] mt-0.5">Saved products can be picked in one click on new orders</p>
              </div>
              <button onClick={onClose} aria-label="Close" className="ml-auto w-9 h-9 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] transition-colors"><X className="w-[18px] h-[18px]" /></button>
            </div>

            <div className="flex-1 min-h-0 flex">
              {/* form */}
              <div className="flex-1 min-w-0 overflow-y-auto px-5 md:px-6">
                <Section icon={Tag} title="Product details">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5">
                    <div className="sm:col-span-2">
                      <label className={label}>Product name <span className="text-red-500">*</span></label>
                      <input ref={nameRef} value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Cotton Kurta — Blue, M" maxLength={120} className={field(errors.name)} />
                      <Err msg={errors.name} />
                    </div>
                    <div>
                      <label className={label}>SKU <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <input value={form.sku} onChange={e => set('sku', e.target.value.toUpperCase().replace(/\s+/g, '-'))} placeholder="e.g. KUR-BLU-M" maxLength={40} className={`${field(errors.sku)} pr-[92px] font-medium tracking-wide`} />
                        <button type="button" onClick={() => set('sku', suggestSku(form.name))}
                          className="absolute right-1.5 top-1.5 bottom-1.5 px-2.5 rounded-full bg-[#E6F9F2] text-[#00875A] text-[11.5px] font-semibold inline-flex items-center gap-1 hover:bg-[#D1F4E5] transition-colors">
                          <Wand2 className="w-3 h-3" /> Generate
                        </button>
                      </div>
                      <Err msg={errors.sku} />
                    </div>
                    <div>
                      <label className={label}>Category</label>
                      <input value={form.category} onChange={e => set('category', e.target.value)} list="qp-cat-list" placeholder="e.g. Apparel" maxLength={60} className={field()} />
                      <datalist id="qp-cat-list">{catList.map(c => <option key={c} value={c} />)}</datalist>
                    </div>
                    <div>
                      <label className={label}>HSN code</label>
                      <input value={form.hsn} onChange={e => set('hsn', e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" placeholder="e.g. 6109" className={field(errors.hsn)} />
                      <Err msg={errors.hsn} />
                    </div>
                    <div>
                      <label className={label}>Status</label>
                      <div className="h-10 p-1 rounded-full bg-[#F1F5F9] grid grid-cols-2 relative">
                        {(['active', 'inactive'] as const).map(s => (
                          <button key={s} type="button" onClick={() => set('status', s)} className={`relative z-10 rounded-full text-[12.5px] font-semibold capitalize transition-colors ${form.status === s ? (s === 'active' ? 'text-[#00875A]' : 'text-[#334155]') : 'text-[#64748B]'}`}>
                            {form.status === s && <motion.span layoutId="qp-status-pill" className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </Section>

                <Section icon={IndianRupee} title="Price, tax & stock">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3.5">
                    <div>
                      <label className={label}>Unit price <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[#64748B]">₹</span>
                        <input type="number" inputMode="decimal" min={0} value={text.price} onChange={e => setNum('price', e.target.value)} placeholder="0.00"
                          className={`${field(errors.unitPrice)} pl-8 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`} />
                      </div>
                      <Err msg={errors.unitPrice} />
                    </div>
                    <div>
                      <label className={label}>Quantity <span className="text-red-500">*</span></label>
                      <div className={`h-10 rounded-full border flex items-center overflow-hidden ${errors.quantity ? 'border-red-400' : 'border-[#E2E8F0]'}`}>
                        <button type="button" aria-label="Decrease" onClick={() => set('quantity', Math.max(1, (form.quantity || 1) - 1))} className="w-10 h-full flex items-center justify-center text-[#475569] hover:bg-[#F8FAFC] active:bg-[#F1F5F9] border-r border-[#E2E8F0]"><Minus className="w-3.5 h-3.5" /></button>
                        <input type="number" min={1} value={form.quantity || ''} onChange={e => set('quantity', Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                          className="flex-1 min-w-0 h-full text-center text-[13px] font-semibold text-[#0F172A] tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
                        <button type="button" aria-label="Increase" onClick={() => set('quantity', (form.quantity || 0) + 1)} className="w-10 h-full flex items-center justify-center text-[#475569] hover:bg-[#F8FAFC] active:bg-[#F1F5F9] border-l border-[#E2E8F0]"><Plus className="w-3.5 h-3.5" /></button>
                      </div>
                      <Err msg={errors.quantity} />
                    </div>
                    <div>
                      <label className={label}>GST</label>
                      <UnitInput value={text.gst} onChange={v => setNum('gst', v)} unit="%" placeholder="e.g. 12" err={errors.gst} />
                      <Err msg={errors.gst} />
                    </div>
                    <div className="sm:col-span-3 -mt-1 flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11.5px] text-[#94A3B8] mr-0.5">GST slab</span>
                      {GST_SLABS.map(g => (
                        <button key={g} type="button" onClick={() => setNum('gst', String(g))}
                          className={`h-7 px-2.5 rounded-full border text-[11.5px] font-semibold transition-colors ${form.gst === g ? 'border-[#00A86B] bg-[#E6F9F2] text-[#00875A]' : 'border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]'}`}>
                          {g}%
                        </button>
                      ))}
                    </div>
                  </div>
                </Section>

                <Section icon={Ruler} title="Shipping size" hint="used for courier rates">
                  <div className="h-10 p-1 rounded-full bg-[#F1F5F9] grid grid-cols-2 max-w-[340px] mb-4">
                    {([['custom', 'Enter dimensions', Ruler], ['package', 'Use a package', Package]] as const).map(([m, t, I]) => (
                      <button key={m} type="button" onClick={() => { setMode(m); setErrors(e => ({ ...e, dims: undefined })); }}
                        className={`relative z-10 rounded-full text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${mode === m ? 'text-[#0F172A]' : 'text-[#64748B]'}`}>
                        {mode === m && <motion.span layoutId="qp-ship-pill" className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
                        <I className="w-3.5 h-3.5" /> {t}
                      </button>
                    ))}
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    {mode === 'custom' ? (
                      <motion.div key="custom" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}
                        className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div><label className={label}>Weight</label><UnitInput value={text.weight} onChange={v => setNum('weight', v)} unit="Kg" placeholder="0.5" /></div>
                        <div><label className={label}>Length</label><UnitInput value={text.length} onChange={v => setNum('length', v)} unit="CM" placeholder="20" /></div>
                        <div><label className={label}>Width</label><UnitInput value={text.width} onChange={v => setNum('width', v)} unit="CM" placeholder="15" /></div>
                        <div><label className={label}>Height</label><UnitInput value={text.height} onChange={v => setNum('height', v)} unit="CM" placeholder="10" /></div>
                      </motion.div>
                    ) : (
                      <motion.div key="package" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {PACKAGE_PRESETS.map(pk => {
                            const on = form.packageId === pk.id;
                            return (
                              <button key={pk.id} type="button" onClick={() => set('packageId', pk.id)}
                                className={`relative text-left rounded-xl border px-3 py-2.5 transition-all ${on ? 'border-[#00A86B] bg-[#F3FCF8] shadow-[0_0_0_3px_rgba(0,168,107,0.12)]' : 'border-[#E2E8F0] hover:border-[#CBD5E1] bg-white'}`}>
                                {on && <span className="absolute right-2 top-2 w-4 h-4 rounded-full bg-[#00A86B] text-white flex items-center justify-center"><Check className="w-2.5 h-2.5" strokeWidth={3} /></span>}
                                <div className="text-[12.5px] font-semibold text-[#0F172A] pr-5">{pk.name}</div>
                                <div className="text-[11.5px] text-[#64748B] mt-0.5 tabular-nums">{pk.length}×{pk.width}×{pk.height} cm · {pk.weight} kg</div>
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-3 max-w-[220px]">
                          <label className={label}>Product weight <span className="font-normal text-[#94A3B8]">(optional)</span></label>
                          <UnitInput value={text.weight} onChange={v => setNum('weight', v)} unit="Kg" placeholder="Package default" />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <Err msg={errors.dims} />
                </Section>
              </div>

              {/* live preview — desktop */}
              <aside className="hidden lg:flex w-[300px] shrink-0 border-l border-[#F1F5F9] bg-[linear-gradient(180deg,#F8FDFB,#FFFFFF)] flex-col overflow-y-auto">
                <div className="p-5">
                  <div className="text-[11px] font-bold text-[#94A3B8] uppercase tracking-[0.12em] mb-3">Live preview</div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_10px_30px_-18px_rgba(15,23,42,0.25)]">
                    <div className="flex items-start gap-3">
                      <span className="w-10 h-10 rounded-xl bg-[#E6F9F2] text-[#00875A] text-[13px] font-bold flex items-center justify-center shrink-0">
                        {(form.name.trim() || 'P').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold text-[#0F172A] truncate">{form.name.trim() || 'Product name'}</div>
                        <div className="text-[11.5px] text-[#64748B] truncate">{form.sku || 'SKU'}{form.category && ` · ${form.category}`}</div>
                      </div>
                    </div>
                    <div className="mt-3.5 pt-3.5 border-t border-dashed border-[#E2E8F0] space-y-1.5 text-[12px]">
                      <div className="flex justify-between text-[#64748B]"><span>Unit price</span><span className="tabular-nums text-[#0F172A]">{inr(form.unitPrice)}</span></div>
                      <div className="flex justify-between text-[#64748B]"><span>GST {form.gst != null ? `(${form.gst}%)` : ''}</span><span className="tabular-nums text-[#0F172A]">{inr(gstAmt)}</span></div>
                      <div className="flex justify-between font-bold text-[#0F172A] text-[13px] pt-1"><span>Price incl. GST</span><span className="tabular-nums">{inr(form.unitPrice + gstAmt)}</span></div>
                      <div className="flex justify-between text-[#64748B]"><span>Stock value ({form.quantity || 0} units)</span><span className="tabular-nums">{inr(stockValue)}</span></div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-white p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[12.5px] font-bold text-[#0F172A]">Shipping</span>
                      {d.preset && <span className="text-[10.5px] font-semibold text-[#00875A] bg-[#E6F9F2] px-1.5 py-0.5 rounded">{d.preset.name}</span>}
                    </div>
                    {d.length && d.width && d.height ? (
                      <>
                        <BoxPreview l={d.length} w={d.width} h={d.height} />
                        <div className="text-center text-[11.5px] text-[#64748B] -mt-1 tabular-nums">{d.length} × {d.width} × {d.height} cm</div>
                      </>
                    ) : (
                      <div className="h-[110px] flex items-center justify-center text-[12px] text-[#94A3B8]">Add dimensions to see the box</div>
                    )}
                    <div className="grid grid-cols-3 gap-1.5 mt-3">
                      {[['Dead', dead], ['Volumetric', vol], ['Billed', chargeable]].map(([t, v], i) => (
                        <div key={t as string} className={`rounded-lg px-2 py-1.5 text-center ${i === 2 ? 'bg-[#E6F9F2]' : 'bg-[#F8FAFC]'}`}>
                          <div className={`text-[10.5px] ${i === 2 ? 'text-[#00875A] font-semibold' : 'text-[#64748B]'}`}>{t as string}</div>
                          <div className={`text-[12.5px] font-bold tabular-nums ${i === 2 ? 'text-[#00875A]' : 'text-[#0F172A]'}`}>{v != null ? `${(v as number).toFixed(2)} kg` : '—'}</div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2.5 text-[11px] text-[#94A3B8] flex gap-1.5 leading-snug"><Info className="w-3.5 h-3.5 shrink-0 mt-px" />Couriers bill the higher of dead and volumetric weight (L×W×H ÷ 5000).</p>
                  </div>
                </div>
              </aside>
            </div>

            {/* footer */}
            <div className="flex items-center gap-2 px-5 md:px-6 py-3.5 border-t border-[#F1F5F9] bg-[#FAFBFC] shrink-0 pb-[max(14px,env(safe-area-inset-bottom))]">
              <span className="hidden md:inline text-[11.5px] text-[#94A3B8]"><kbd className="px-1.5 py-0.5 rounded border border-[#E2E8F0] bg-white text-[10.5px] font-semibold">Ctrl</kbd> + <kbd className="px-1.5 py-0.5 rounded border border-[#E2E8F0] bg-white text-[10.5px] font-semibold">Enter</kbd> to save</span>
              <button onClick={onClose} className="ml-auto h-10 px-4 rounded-full border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC] transition-colors">Cancel</button>
              {!editing && (
                <button onClick={() => submit(true)} disabled={saving} className="hidden sm:inline-flex h-10 px-4 rounded-full border border-[#00A86B] bg-white text-[13px] font-semibold text-[#00875A] hover:bg-[#F3FCF8] items-center transition-colors disabled:opacity-60">Save & add another</button>
              )}
              <button onClick={() => submit()} disabled={saving} className="h-10 px-5 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-[0_6px_14px_-8px_rgba(0,168,107,0.8)] active:scale-[0.98] transition-all disabled:opacity-60">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} {editing ? 'Save changes' : 'Save product'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

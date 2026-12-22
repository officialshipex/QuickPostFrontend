import { Fragment, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, ChevronDown, Clock, Loader2, MapPin, Plane, Plus, Scale, Trash2, Truck, Zap, BadgeIndianRupee } from 'lucide-react';
import { getCourierBrandLogo } from '../../utils/courierLogo';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { apiClient } from '../../services/apiClient';
import { lookupPincode } from '../../utils/pincodeLookup';
import { b2bBreakupRows, b2bIfApplicable, b2bTentativeOdaNote, B2B_VOLUMETRIC_DIVISOR, type B2BWorking } from '../../utils/b2bPriceBreakup';

/* QuickPost Cargo — Shipment Rate Calculator (B2B / multi-box), single column.
   Pincodes resolve city/state underneath; service options are compact toggles; box rows carry
   per-unit weight and dimensions; a weights strip shows actual / volumetric / chargeable.
   Rates come from the seller's active B2B rate cards (POST /b2b/rateCalculator/calculateB2BRateWithoutOrder,
   the same call ShipexFrontend's B2B cost estimation makes). */

const MIN_CHARGEABLE_KG = 20;
const VOL_DIVISOR_CM = B2B_VOLUMETRIC_DIVISOR; // L×W×H (cm) / 4500 → kg (each courier's card may use its own)
const INCH_TO_CM = 2.54;

type Unit = 'cm' | 'inch';
interface BoxRow { id: string; count: string; weight: string; length: string; width: string; height: string }
interface Place { city: string; state: string }
/** One rate from the B2B rate calculator. */
interface CargoQuote {
  courierServiceName: string;
  provider?: string;
  mode_name?: string;
  tat?: number;
  /** extra delivery days the courier adds for an out-of-delivery-area pickup / delivery (Gati) */
  odaExtraDays?: number;
  working?: B2BWorking;
}
const extraDaysOf = (q: CargoQuote) => (typeof q.odaExtraDays === 'number' && q.odaExtraDays > 0 ? q.odaExtraDays : 0);
/** whole transit time: normal days + the out-of-area days */
const daysOf = (q: CargoQuote) => (typeof q.tat === 'number' && q.tat > 0 ? q.tat + extraDaysOf(q) : Infinity);

const newBox = (): BoxRow => ({ id: Math.random().toString(36).slice(2), count: '', weight: '', length: '', width: '', height: '' });
const num = (v: string) => Number(v) || 0;

// Secure Shipment = carrier-risk ROV ("ROV Carrier"); without it the owner carries the risk ("ROV Owner").
const SERVICES = [
  { key: 'secure', label: 'Secure Shipment' },
  { key: 'cod', label: 'Cash on Delivery' },
] as const;
type ServiceKey = typeof SERVICES[number]['key'];
const NO_SERVICES: Record<ServiceKey, boolean> = { secure: false, cod: false };

const IMPORTANT_TERMS = [
  'All rates shown are inclusive of GST.',
  'Additional charges such as address correction, shipment destruction, demurrage, mall delivery and time-bound or appointment delivery are billed extra when the service is opted for or applicable.',
  'Handling charges, where applicable, are billed at actuals as levied by the carrier partner.',
  `Chargeable weight is the higher of actual and volumetric weight, subject to the minimum weight of the courier service (shown here as ${MIN_CHARGEABLE_KG} kg).`,
  `Volumetric weight is calculated per box as L × W × H (in cm) ÷ ${VOL_DIVISOR_CM}, multiplied by the number of boxes. Dimensions entered in inches are converted to centimetres.`,
  'Secure Shipment (carrier risk) / owner risk and COD charges are calculated on the declared invoice value.',
  'Rates are indicative and may change with fuel surcharge revisions and carrier base-rate updates.',
  'A rate marked "Tentative" does not include the ODA (out of delivery area) charge. If the pickup or delivery pincode is out of the carrier\'s delivery area, the ODA amount shown with that rate is added. Ship Now on the order shows the exact price.',
];

const labelCls = 'block text-[12px] font-semibold text-[#475569] mb-1.5';
const inputCls = 'w-full h-10 px-4 bg-white border border-[#E2E8F0] rounded-full text-[13px] font-medium text-[#0F172A] placeholder:text-[#94A3B8] placeholder:font-normal focus:outline-none focus:border-[#00A86B] focus:ring-1 focus:ring-[#00A86B] transition-colors';
const errInput = 'border-red-400 focus:border-red-500 focus:ring-red-500';
const suffixCls = 'absolute right-4 top-1/2 -translate-y-1/2 text-[12px] font-medium text-[#94A3B8] pointer-events-none';
const sectionTitle = 'text-[13px] font-bold text-[#0F172A] mb-3';

/** Resolves a 6-digit pincode to city/state (backend pincode list). Empty until resolved. */
function usePincodePlace(pincode: string): Place {
  const [place, setPlace] = useState<Place & { pin: string }>({ pin: '', city: '', state: '' });
  useEffect(() => {
    if (pincode.length !== 6) return;
    let alive = true;
    lookupPincode(pincode)
      .then(place => { if (alive && place) setPlace({ pin: pincode, ...place }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [pincode]);
  return place.pin === pincode ? place : { city: '', state: '' };
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onChange}
      className="flex items-center gap-2.5 h-10 px-3.5 rounded-full border border-[#E2E8F0] bg-white hover:border-[#CBD5E1] transition-colors text-left">
      <span className={`relative w-8 h-[18px] rounded-full shrink-0 transition-colors ${on ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
        <span className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow-sm transition-all ${on ? 'left-[16px]' : 'left-[2px]'}`} />
      </span>
      <span className={`text-[12.5px] font-semibold whitespace-nowrap ${on ? 'text-[#0F172A]' : 'text-[#475569]'}`}>{label}</span>
    </button>
  );
}

const inr2 = (v: number) => `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const total = (q: CargoQuote) => Number(q.working?.grand_total) || 0;

// The charges of one rate, from the backend's `working` (B2B/utils/b2bRateEngine.js calculateB2BCargoRate — the
// same numbers the booking charges). Exactly the rows Cargo Ship Now shows (utils/b2bPriceBreakup.ts), every
// charge line even when ₹0, then the total.
function PriceBreakup({ w }: { w: B2BWorking }) {
  const rows = b2bBreakupRows(w);
  return (
    <div className="text-[12.5px]">
      {rows.map(([label, value]) => (
        <div key={label} className={`flex justify-between gap-4 py-1 text-[#475569] ${label === 'GST' ? 'border-t border-dashed border-[#E2E8F0] mt-1 pt-1.5' : ''}`}>
          <span>{label}</span>
          <span className="tabular-nums font-medium text-[#0F172A]">{value}</span>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t border-[#E2E8F0] mt-1 pt-1.5 font-bold text-[#0F172A]">
        <span>Total</span>
        <span className="tabular-nums">{inr2(Number(w.grand_total) || 0)}</span>
      </div>
      {b2bIfApplicable(w).length > 0 && (
        <div className="border-t border-dashed border-[#E2E8F0] mt-2 pt-1.5">
          <p className="font-semibold text-[#475569] mb-0.5">If applicable (not in total)</p>
          {b2bIfApplicable(w).map((t) => <p key={t} className="text-[11.5px] text-[#64748B] leading-snug">{t}</p>)}
        </div>
      )}
    </div>
  );
}

function CarrierRow({ q, cheapest, fastest, delta, index }: { q: CargoQuote; cheapest: boolean; fastest: boolean; delta: number; index: number }) {
  const logo = getCourierBrandLogo(q.courierServiceName || q.provider || '');
  const air = (q.mode_name || '').toLowerCase() === 'air';
  const [showBreakup, setShowBreakup] = useState(false);
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: Math.min(index, 8) * 0.04 }}
      className={`rounded-2xl border bg-white transition-shadow hover:shadow-[0_10px_28px_-18px_rgba(15,23,42,0.35)] ${cheapest ? 'border-[#00A86B]/40 ring-1 ring-[#00A86B]/15' : 'border-[#E2E8F0]'}`}
    >
      <div className="p-4 grid grid-cols-[56px_minmax(0,1fr)] md:grid-cols-[56px_minmax(0,1fr)_auto] gap-x-4 gap-y-3 items-center">
        <span className="w-14 h-14 rounded-xl border border-[#EEF2F6] bg-white flex items-center justify-center overflow-hidden">
          {logo ? <img src={logo} alt="" className="max-w-[44px] max-h-[34px] object-contain" /> : <Truck className="w-6 h-6 text-[#94A3B8]" />}
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[14.5px] font-bold text-[#0F172A] truncate">{q.courierServiceName || 'Carrier'}</span>
            {cheapest && <span className="inline-flex items-center gap-1 h-5 px-2 rounded-full bg-[#F0FDF4] text-[10.5px] font-bold text-[#00A86B]"><BadgeIndianRupee className="w-3 h-3" />Cheapest</span>}
            {fastest && <span className="inline-flex items-center gap-1 h-5 px-2 rounded-full bg-sky-50 text-[10.5px] font-bold text-sky-700"><Zap className="w-3 h-3" />Fastest</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#64748B]">
            <span className="inline-flex items-center gap-1">{air ? <Plane className="w-3.5 h-3.5" /> : <Truck className="w-3.5 h-3.5" />}{air ? 'Air' : 'Surface'}</span>
            {q.tat != null && q.tat > 0 && (extraDaysOf(q) > 0 ? (
              <span className="inline-flex items-center gap-1" title={`${q.tat} days + ${extraDaysOf(q)} extra days: the pickup or delivery pincode is outside the courier's regular delivery area (ODA)`}>
                <Clock className="w-3.5 h-3.5" />{q.tat} + {extraDaysOf(q)} days
                <span className="inline-flex items-center h-[18px] px-1.5 rounded-full bg-amber-50 text-[10.5px] font-semibold text-amber-700 ring-1 ring-amber-200">ODA +{extraDaysOf(q)} day{extraDaysOf(q) > 1 ? 's' : ''}</span>
              </span>
            ) : <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{q.tat} day{q.tat > 1 ? 's' : ''}</span>)}
            {q.working?.billable_weight != null && <span className="inline-flex items-center gap-1"><Scale className="w-3.5 h-3.5" />{q.working.billable_weight} kg chargeable</span>}
          </div>
        </div>

        <div className="col-span-2 md:col-span-1 flex md:block items-baseline justify-between md:text-right">
          <div className="text-[20px] font-bold text-[#0F172A] tabular-nums leading-tight">{inr2(total(q))}</div>
          <div className="text-[11.5px] text-[#94A3B8]">{cheapest ? 'Lowest price' : `+${inr2(delta)} vs cheapest`}</div>
          {q.working && (
            <button type="button" onClick={() => setShowBreakup((v) => !v)} aria-expanded={showBreakup}
              className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-[#00A86B] hover:underline">
              {showBreakup ? 'Hide' : 'View'} price breakup
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showBreakup ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>

      </div>
      {b2bTentativeOdaNote(q.working) && (
        <div className="mx-4 mb-3 -mt-1 flex items-start gap-2 rounded-xl bg-amber-50 ring-1 ring-amber-200 px-3 py-2 text-[12px] leading-snug text-amber-800">
          <AlertTriangle className="w-3.5 h-3.5 mt-[1px] shrink-0" />
          <span>{b2bTentativeOdaNote(q.working)}</span>
        </div>
      )}
      {showBreakup && q.working && (
        <div className="mx-4 mb-4 p-3 rounded-xl bg-[#F8FAFC] border border-[#EEF2F6]">
          <PriceBreakup w={q.working} />
        </div>
      )}
    </motion.li>
  );
}

export function CargoRateCalculator() {
  const [fromPin, setFromPin] = useState('');
  const [toPin, setToPin] = useState('');
  const [invoiceValue, setInvoiceValue] = useState('');
  const [services, setServices] = useState<Record<ServiceKey, boolean>>(NO_SERVICES);
  const [unit, setUnit] = useState<Unit>('cm');
  const [boxes, setBoxes] = useState<BoxRow[]>([newBox()]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [quotes, setQuotes] = useState<CargoQuote[] | null>(null);
  const [sortBy, setSortBy] = useState<'price' | 'speed'>('price');

  const from = usePincodePlace(fromPin);
  const to = usePincodePlace(toPin);

  const touch = (key?: string) => {
    if (key) setErrors(e => ({ ...e, [key]: '' }));
    setQuotes(null);
    setApiError('');
  };
  const setBox = (id: string, k: keyof BoxRow, v: string) => {
    setBoxes(rows => rows.map(r => (r.id === id ? { ...r, [k]: v } : r)));
    touch('boxes');
  };

  const totals = useMemo(() => {
    const f = unit === 'inch' ? INCH_TO_CM : 1;
    let count = 0, actual = 0, vol = 0;
    for (const b of boxes) {
      const n = num(b.count);
      count += n;
      actual += n * num(b.weight);
      vol += n * (num(b.length) * f * num(b.width) * f * num(b.height) * f) / VOL_DIVISOR_CM;
    }
    return { count, actual, vol, chargeable: Math.max(actual, vol, count > 0 ? MIN_CHARGEABLE_KG : 0) };
  }, [boxes, unit]);

  const validate = () => {
    const e: Record<string, string> = {};
    if (fromPin.length !== 6) e.fromPin = 'Enter a valid 6-digit pincode';
    if (toPin.length !== 6) e.toPin = 'Enter a valid 6-digit pincode';
    // ROV (owner or carrier risk) is always charged on the invoice value, so it is always needed
    if (!(num(invoiceValue) > 0)) e.invoiceValue = 'Enter the invoice value';
    if (boxes.some(b => !(num(b.count) > 0) || !(num(b.weight) > 0) || !(num(b.length) > 0) || !(num(b.width) > 0) || !(num(b.height) > 0)))
      e.boxes = 'Fill in boxes, weight and all dimensions for every row';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleCalculate = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setLoading(true);
    touch();
    try {
      // The rate engine works in cm — inch dimensions are converted before sending
      const f = unit === 'inch' ? INCH_TO_CM : 1;
      const res = await apiClient.post('/b2b/rateCalculator/calculateB2BRateWithoutOrder', {
        pickupPincode: fromPin,
        deliveryPincode: toPin,
        paymentType: services.cod ? 'COD' : 'Prepaid',
        paymentValue: num(invoiceValue),
        rovType: services.secure ? 'ROV Carrier' : 'ROV Owner',
        packages: boxes.map(b => ({
          noOfBox: num(b.count),
          weightPerBox: num(b.weight),
          length: Number((num(b.length) * f).toFixed(2)),
          width: Number((num(b.width) * f).toFixed(2)),
          height: Number((num(b.height) * f).toFixed(2)),
        })),
      });
      const list: CargoQuote[] = res.data?.rates || [];
      setQuotes(list);
      // the backend says why when the plan itself has nothing to price with (e.g. no rates assigned yet)
      if (list.length === 0) setApiError(res.data?.message || 'No carrier is serviceable for this route on your rate card.');
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      // e.g. "Plan not found" (no B2B rate card assigned yet) or "Invalid pickup pincode: …"
      setApiError(err?.response?.data?.error || err?.response?.data?.message || 'Failed to calculate rates. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFromPin(''); setToPin(''); setInvoiceValue(''); setServices(NO_SERVICES);
    setUnit('cm'); setBoxes([newBox()]); setErrors({}); touch();
  };

  const pinField = (label: string, value: string, set: (v: string) => void, place: Place, errKey: string, dot: string) => (
    <div className="min-w-0">
      <label className={labelCls}>{label} <span className="text-red-500">*</span></label>
      <div className="relative">
        <span className={`absolute left-4 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full ${dot}`} />
        <input inputMode="numeric" value={value} placeholder="Enter 6-digit pincode"
          onChange={e => { set(e.target.value.replace(/\D/g, '').slice(0, 6)); touch(errKey); }}
          className={`${inputCls} pl-9 tracking-wide ${errors[errKey] ? errInput : ''}`} />
      </div>
      {errors[errKey] ? (
        <p className="text-[11.5px] text-red-500 mt-1.5 pl-1">{errors[errKey]}</p>
      ) : (
        <p className={`flex items-center gap-1 text-[11.5px] mt-1.5 pl-1 min-h-[16px] ${place.city ? 'text-[#00A86B] font-medium' : 'text-[#94A3B8]'}`}>
          {place.city ? <><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{place.city}{place.state ? `, ${place.state}` : ''}</span></> : 'City and state appear here'}
        </p>
      )}
    </div>
  );

  return (
    <AdminLayout>
      <div className="w-full max-w-[960px] mx-auto pb-10 space-y-5">
        <h1 className="text-[18px] font-bold text-[#0F172A]">Cargo Rate Calculator</h1>

        <form onSubmit={handleCalculate} noValidate
          className="bg-white rounded-2xl p-5 md:p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)] divide-y divide-[#F1F5F9]">

          {/* Route */}
          <section className="pb-5">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-x-3 gap-y-4 sm:items-start">
              {pinField('Pickup Pincode', fromPin, setFromPin, from, 'fromPin', 'bg-[#2563EB]')}
              <div className="hidden sm:flex items-center justify-center h-10 mt-[22px]">
                <span className="w-7 h-7 rounded-full bg-[#F0FDF4] border border-[#DCFCE7] flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5 text-[#00A86B]" />
                </span>
              </div>
              {pinField('Delivery Pincode', toPin, setToPin, to, 'toPin', 'bg-[#00A86B]')}
            </div>
          </section>

          {/* Shipment details */}
          <section className="py-5">
            <div className="space-y-4">
              <div className="max-w-[260px]">
                <label className={labelCls}>Invoice Value <span className="text-red-500">*</span></label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[#64748B] pointer-events-none">₹</span>
                  <input inputMode="numeric" value={invoiceValue} placeholder="Enter value"
                    onChange={e => { setInvoiceValue(e.target.value.replace(/\D/g, '')); touch('invoiceValue'); }}
                    className={`${inputCls} pl-8 ${errors.invoiceValue ? errInput : ''}`} />
                </div>
                {errors.invoiceValue && <p className="text-[11.5px] text-red-500 mt-1.5 pl-1">{errors.invoiceValue}</p>}
              </div>
              <div>
                <label className={labelCls}>Services</label>
                <div className="flex flex-wrap gap-2">
                  {SERVICES.map(s => (
                    <Toggle key={s.key} label={s.label} on={services[s.key]}
                      onChange={() => { setServices(v => ({ ...v, [s.key]: !v[s.key] })); touch('invoiceValue'); }} />
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Boxes */}
          <section className="py-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className={sectionTitle.replace(' mb-3', '')}>Box Details</h2>
              <div role="radiogroup" aria-label="Dimension unit" className="grid grid-cols-2 p-0.5 h-8 rounded-full bg-[#F1F5F9] border border-[#E2E8F0]">
                {(['cm', 'inch'] as const).map(u => (
                  <button key={u} type="button" role="radio" aria-checked={unit === u} onClick={() => { setUnit(u); touch(); }}
                    className={`px-3 rounded-full text-[12px] font-semibold transition-all ${unit === u ? 'bg-white text-[#00A86B] shadow-sm' : 'text-[#64748B]'}`}>
                    {u}
                  </button>
                ))}
              </div>
            </div>

            {/* Column headers (desktop) */}
            <div className="hidden md:grid grid-cols-[110px_150px_1fr_36px] gap-3 px-1 mb-1.5">
              <span className={labelCls.replace(' mb-1.5', '')}>No. of Boxes</span>
              <span className={labelCls.replace(' mb-1.5', '')}>Weight / Box</span>
              <span className={labelCls.replace(' mb-1.5', '')}>Dimensions L × W × H ({unit})</span>
              <span />
            </div>

            <div className="space-y-3 md:space-y-2">
              {boxes.map((b, i) => (
                <div key={b.id} className="relative grid grid-cols-2 md:grid-cols-[110px_150px_1fr_36px] gap-3 items-center rounded-xl md:rounded-none border md:border-0 border-[#E2E8F0] p-3 pt-3 md:p-0">
                  <div>
                    <label className={`${labelCls} md:hidden`}>No. of Boxes</label>
                    <input inputMode="numeric" value={b.count} placeholder="Boxes" aria-label={`Row ${i + 1} number of boxes`}
                      onChange={e => setBox(b.id, 'count', e.target.value.replace(/\D/g, '').slice(0, 4))} className={inputCls} />
                  </div>
                  <div>
                    <label className={`${labelCls} md:hidden`}>Weight / Box</label>
                    <div className="relative">
                      <input inputMode="decimal" value={b.weight} placeholder="Weight" aria-label={`Row ${i + 1} weight per box`}
                        onChange={e => { if (/^\d*\.?\d*$/.test(e.target.value)) setBox(b.id, 'weight', e.target.value); }}
                        className={`${inputCls} pr-10`} />
                      <span className={suffixCls}>kg</span>
                    </div>
                  </div>
                  <div className="col-span-2 md:col-span-1">
                    <label className={`${labelCls} md:hidden`}>Dimensions L × W × H ({unit})</label>
                    <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1.5">
                      {(['length', 'width', 'height'] as const).map((k, j) => (
                        <Fragment key={k}>
                          {j > 0 && <span className="text-[12px] font-semibold text-[#94A3B8]">×</span>}
                          <input inputMode="decimal" value={b[k]} placeholder={k === 'length' ? 'L' : k === 'width' ? 'W' : 'H'}
                            aria-label={`Row ${i + 1} ${k} (${unit})`}
                            onChange={e => { if (/^\d*\.?\d*$/.test(e.target.value)) setBox(b.id, k, e.target.value); }}
                            className={`${inputCls} px-3 text-center`} />
                        </Fragment>
                      ))}
                    </div>
                  </div>
                  <div className="absolute top-1.5 right-1.5 md:static flex justify-end">
                    <button type="button" disabled={boxes.length === 1} aria-label={`Remove row ${i + 1}`}
                      onClick={() => { setBoxes(rows => rows.filter(r => r.id !== b.id)); touch(); }}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#EF4444] hover:bg-[#FEF2F2] transition-colors disabled:opacity-30 disabled:pointer-events-none">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {errors.boxes && <p className="text-[11.5px] text-red-500 mt-2 pl-1">{errors.boxes}</p>}
            <button type="button" onClick={() => { setBoxes(rows => [...rows, newBox()]); touch(); }}
              className="mt-3 text-[12.5px] font-semibold text-[#00A86B] hover:text-[#009B63] inline-flex items-center gap-1">
              <Plus className="w-4 h-4" /> Add box type
            </button>
          </section>

          {/* Weights + actions */}
          <section className="pt-5 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] divide-x divide-[#E2E8F0]">
              {[
                ['Total Boxes', totals.count ? String(totals.count) : '0', false],
                ['Actual Weight', `${totals.actual.toFixed(2)} kg`, false],
                ['Volumetric Weight', `${totals.vol.toFixed(2)} kg`, false],
                ['Chargeable Weight', `${totals.chargeable.toFixed(2)} kg`, true],
              ].map(([k, v, hi], i) => (
                <div key={k as string} className={`px-4 py-2.5 ${i >= 2 ? 'border-t md:border-t-0 border-[#E2E8F0]' : ''}`}>
                  <div className="text-[11.5px] text-[#64748B]">{k as string}</div>
                  <div className={`text-[14px] font-bold tabular-nums ${hi ? 'text-[#00A86B]' : 'text-[#0F172A]'}`}>{v as string}</div>
                </div>
              ))}
            </div>
            <p className="text-[11.5px] text-[#94A3B8] -mt-2 pl-1">Chargeable weight is the higher of actual and volumetric weight, minimum {MIN_CHARGEABLE_KG} kg.</p>

            <div className="flex gap-3">
              <button type="submit" disabled={loading}
                className="px-7 h-10 min-w-[150px] rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-bold shadow-sm transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60">
                {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Calculating…</> : 'Calculate Rates'}
              </button>
              <button type="button" onClick={handleReset}
                className="px-7 h-10 rounded-full border border-[#E2E8F0] text-[#475569] text-[13px] font-bold hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors">
                Reset
              </button>
            </div>
          </section>
        </form>

        {/* Results */}
        <AnimatePresence>
          {(apiError || quotes) && (
            <motion.section initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="bg-white rounded-2xl p-5 md:p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)]">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-[16px] font-bold text-[#0F172A]">Available carriers</h2>
                  {quotes && quotes.length > 0 && (
                    <p className="text-[12px] text-[#64748B]">{quotes.length} option{quotes.length > 1 ? 's' : ''} for {totals.chargeable.toFixed(2)} kg · {from.city || fromPin} → {to.city || toPin}</p>
                  )}
                </div>
                {quotes && quotes.length > 1 && (
                  <div role="radiogroup" aria-label="Sort carriers" className="grid grid-cols-2 p-0.5 h-9 rounded-full bg-[#F1F5F9] border border-[#E2E8F0]">
                    {([['price', 'Cheapest'], ['speed', 'Fastest']] as const).map(([k, l]) => (
                      <button key={k} type="button" role="radio" aria-checked={sortBy === k} onClick={() => setSortBy(k)}
                        className={`px-4 rounded-full text-[12.5px] font-semibold transition-all ${sortBy === k ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B]'}`}>{l}</button>
                    ))}
                  </div>
                )}
              </div>
              {apiError ? (
                <p className="text-[12.5px] text-red-500 bg-red-50 border border-red-100 rounded-xl px-3.5 py-2.5">{apiError}</p>
              ) : (() => {
                const list = quotes!;
                const minPrice = Math.min(...list.map(total));
                const tatOf = daysOf;
                // Exactly one Cheapest (lowest price; on a tie, the faster one) and one Fastest (shortest TAT; on a tie, the cheaper one)
                const cheapestQ = [...list].sort((a, b) => total(a) - total(b) || tatOf(a) - tatOf(b))[0];
                const timed = list.filter(q => tatOf(q) !== Infinity);
                const fastestQ = timed.length > 1 && new Set(timed.map(tatOf)).size > 1
                  ? [...timed].sort((a, b) => tatOf(a) - tatOf(b) || total(a) - total(b))[0]
                  : null;
                const sorted = [...list].sort((a, b) => sortBy === 'price'
                  ? total(a) - total(b)
                  : (Math.min(daysOf(a), 999) - Math.min(daysOf(b), 999)) || total(a) - total(b));
                return (
                  <ul className="space-y-3">
                    {sorted.map((q, i) => (
                      <CarrierRow key={`${q.courierServiceName}-${i}`} q={q} index={i}
                        cheapest={q === cheapestQ}
                        fastest={q === fastestQ}
                        delta={total(q) - minPrice} />
                    ))}
                  </ul>
                );
              })()}
            </motion.section>
          )}
        </AnimatePresence>

        {/* Important Terms */}
        <section className="bg-[#F0FDF4] rounded-2xl p-5 md:p-6">
          <h3 className="text-[15px] font-bold text-[#0F172A] mb-4">Important Terms</h3>
          <ol className="list-decimal list-inside text-[12px] text-[#475569] space-y-2 leading-relaxed">
            {IMPORTANT_TERMS.map(term => <li key={term}>{term}</li>)}
            <li>
              For detailed terms, see your <Link to="/user/settings/agreement" className="font-semibold text-[#00A86B] hover:underline">Agreement</Link>.
              For any queries, <Link to="/user/support" state={{ openCreateTicket: true }} className="font-semibold text-[#00A86B] hover:underline">raise a support ticket</Link>.
            </li>
          </ol>
        </section>
      </div>
    </AdminLayout>
  );
}

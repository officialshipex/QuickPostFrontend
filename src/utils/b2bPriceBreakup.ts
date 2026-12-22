/** One B2B rate's computation, as the backend returns it (rates[].working) — B2B/utils/b2bRateEngine.js
 *  calculateB2BCargoRate, the same numbers the booking charges. */
export interface B2BWorking {
  zone?: string;
  billable_weight?: number;
  /** how the chargeable weight was reached: boxes × weight, L×W×H×boxes ÷ this card's divisor, card minimum */
  dead_weight?: number;
  volumetric_weight?: number;
  volumetric_divisor?: number;
  min_chargeable_weight?: number;
  rate?: number;
  freight?: number;
  docket_charges?: number;
  pickup_charge?: number;
  handling_charge?: number;
  package_handling?: number;
  appointment_charge?: number;
  cod_charges?: number;
  rov?: number;
  rov_type?: string;
  fsc?: number;
  fsc_percent?: number | null;
  oda?: number;
  oda_label?: string;
  oda_distance_km?: number;
  green_tax?: number;
  /** per kg / minimum, only for deliveries to the places listed on the card (e.g. NE states) */
  delivery_charge?: number;
  min_billing_topup?: number;
  subtotal?: number;
  gst?: number;
  grand_total?: number;
  /** charges billed only if that event happens (appointment, floor delivery, …) — never in the total */
  if_applicable?: string[];
  /** a quote without an order (rate calculator) whose ODA the courier has not confirmed: grand_total is the regular
   *  rate, and oda_if_applicable (+ GST) is added if the route is out of delivery area. Ship Now gives the exact price. */
  rate_tentative?: boolean;
  oda_if_applicable?: number;
  oda_if_applicable_with_gst?: number;
  /** the courier's route-level quote suggests an out-of-area pincode (not confirmed for this carrier) */
  oda_likely?: boolean;
}

/** Tentative-rate note for a quote whose ODA is not confirmed yet (empty when the rate is exact). */
export const b2bTentativeOdaNote = (w: B2BWorking = {}): string => {
  const amount = Number(w.oda_if_applicable_with_gst || 0);
  if (!w.rate_tentative || !(amount > 0)) return '';
  const inr = `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return w.oda_likely
    ? `Tentative rate: this route may be out of delivery area (ODA). If so, ${inr} (incl. GST) is added. Exact price at Ship Now.`
    : `Tentative rate: if this route is out of delivery area (ODA), ${inr} (incl. GST) is added. Exact price at Ship Now.`;
};

/** Cargo (B2B) volumetric divisor: L × W × H (cm) × boxes ÷ 4500 = kg — the order's own applicable weight (same as the
 *  backend's B2B/utils/b2bWeight.js). A courier's rate card can set its own divisor for pricing. B2C stays ÷5000. */
export const B2B_VOLUMETRIC_DIVISOR = 4500;

const money = (v: unknown) => `₹${Number(v || 0).toFixed(2)}`;

/** Price breakup rows of a B2B rate — shown the same everywhere (Cargo Ship Now, the rate calculators, the order
 *  page; same rows as ShipexFrontend's utils/b2bPriceBreakup.js). Every charged line is listed, so the rows add up
 *  to the total. Core rows always show; optional charges (handling, package handling, appointment, COD, green tax,
 *  min. LR billing top-up) only when they are charged, so ₹0 lines don't look like double charges. */
/** How the courier's chargeable weight was reached. Each rate card has its own volumetric divisor (e.g. 4500),
 *  so it can differ from the order's own (÷4500) applicable weight. Empty for rates from older backends. */
const b2bWeightRows = (w: B2BWorking): [string, string, boolean][] => {
  if (!w.volumetric_divisor) return [];
  const kg = (v: unknown) => `${Number(v || 0)} kg`;
  const rows: [string, string, boolean][] = [
    ['Dead Weight', kg(w.dead_weight), true],
    [`Volumetric Weight (L×W×H ÷ ${w.volumetric_divisor})`, kg(w.volumetric_weight), true],
  ];
  const minW = Number(w.min_chargeable_weight || 0);
  if (minW > 0 && Number(w.billable_weight || 0) === minW && minW > Math.max(Number(w.dead_weight || 0), Number(w.volumetric_weight || 0))) {
    rows.push(['Minimum Chargeable Weight', kg(minW), true]);
  }
  return rows;
};

export const b2bBreakupRows = (w: B2BWorking = {}): [string, string][] => {
  const rows: [string, string, boolean][] = [
    // [label, value, always shown]
    ['Zone', w.zone || '—', true],
    ...b2bWeightRows(w),
    ['Chargeable Weight', `${w.billable_weight || 0} kg`, true],
    ['Freight / Kg', money(w.rate ?? 0), true],
    ['Freight Charges', money(w.freight), true],
    [w.fsc_percent != null ? `Fuel Surcharge (FSC ${w.fsc_percent}%)` : 'Fuel Surcharge (FSC)', money(w.fsc), true],
    ['Docket (LR) Charges', money(w.docket_charges), true],
    ['Pickup (FM) Charges', money(w.pickup_charge), true],
    [w.rov_type ? `ROV (${w.rov_type} Risk)` : 'ROV', money(w.rov), true],
    [`${w.oda_label || 'ODA'}${w.oda_distance_km != null ? ` · ${w.oda_distance_km} km` : ''}`, money(w.oda), true],
    ['Package Handling (per box)', money(w.package_handling), false],
    ['Appointment Charges', money(w.appointment_charge), false],
    ['COD Charges', money(w.cod_charges), false],
    ['Green Tax', money(w.green_tax), false],
    ['Delivery Charges', money(w.delivery_charge), false],
    ['Min. LR Billing Top-up', money(w.min_billing_topup), false],
    ['GST', money(w.gst), true],
  ];
  const amountOf: Record<string, unknown> = {
    'Package Handling (per box)': w.package_handling,
    'Appointment Charges': w.appointment_charge,
    'COD Charges': w.cod_charges,
    'Green Tax': w.green_tax,
    'Delivery Charges': w.delivery_charge,
    'Min. LR Billing Top-up': w.min_billing_topup,
  };
  return rows.filter(([label, , always]) => always || Number(amountOf[label] || 0) !== 0).map(([l, v]) => [l, v]);
};

/** Charges billed only if that event happens — listed under the breakup, never added to the total. */
export const b2bIfApplicable = (w: B2BWorking = {}): string[] => (Array.isArray(w.if_applicable) ? w.if_applicable : []);

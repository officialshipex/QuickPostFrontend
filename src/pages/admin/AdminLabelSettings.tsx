import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { apiClient } from '../../services/apiClient';
import { Check, Loader2, ImagePlus, X as XIcon } from 'lucide-react';

const TXT = {
  title: 'text-[14px] font-semibold',
  label: 'text-[12px] font-semibold',
  value: 'text-[12px] font-normal',
};

export interface LabelSettings {
  showLogo: boolean;
  hideCustomerMobile: boolean;
  hideCustomerBarcode: boolean;
  hideGstNumber: boolean;
  hideRtoAddress: boolean;
  hidePickupMobile: boolean;
  hidePickupName: boolean;
  hidePickupAddress: boolean;
  hideRtoName: boolean;
  hideRtoMobile: boolean;
  hideHsn: boolean;
  hideQty: boolean;
  hideOrderAmount: boolean;
  hideSku: boolean;
  hideTotalAmount: boolean;
  hideProduct: boolean;
  /** the company's label design (QuickPost > Companies), read-only here: it only picks the preview */
  design: 'classic' | 'modern';
}

export const DEFAULT_SETTINGS: LabelSettings = {
  showLogo: false,
  hideCustomerMobile: false,
  hideCustomerBarcode: false,
  hideGstNumber: false,
  hideRtoAddress: false,
  hidePickupMobile: false,
  hidePickupName: false,
  hidePickupAddress: false,
  hideRtoName: false,
  hideRtoMobile: false,
  hideHsn: false,
  hideQty: false,
  hideOrderAmount: false,
  hideSku: false,
  hideTotalAmount: false,
  hideProduct: false,
  design: 'classic',
};

// Map backend response → frontend state
export function fromBackend(data: any): LabelSettings {
  const w = data.warehouseSettings || {};
  const p = data.productDetails || {};
  return {
    showLogo: data.showLogoOnLabel ?? false,
    hideCustomerMobile: data.hideCustomerMobile ?? false,
    hideCustomerBarcode: data.hideOrderBarcode ?? false,
    hideGstNumber: w.hideGstNumber ?? false,
    hideRtoAddress: w.hideRTOAddress ?? false,
    hidePickupMobile: w.hidePickupMobile ?? false,
    hidePickupName: w.hidePickupName ?? false,
    hidePickupAddress: w.hidePickupAddress ?? false,
    hideRtoName: w.hideRTOName ?? false,
    hideRtoMobile: w.hideRTOMobile ?? false,
    hideHsn: p.hideHSN ?? false,
    hideQty: p.hideQty ?? false,
    hideOrderAmount: p.hideOrderAmount ?? false,
    hideSku: p.hideSKU ?? false,
    hideTotalAmount: p.hideTotalAmount ?? false,
    hideProduct: p.hideProduct ?? false,
    design: data.labelTemplate === 'modern' ? 'modern' : 'classic',
  };
}

// Map frontend state → backend payload
function toBackend(s: LabelSettings, logoUrl: string | null, labelSize: 'a4' | 'thermal') {
  return {
    showLogoOnLabel: s.showLogo,
    logoUrl: logoUrl || '',
    labelSize: labelSize === 'a4' ? 'A4' : 'thermal',
    hideCustomerMobile: s.hideCustomerMobile,
    hideOrderBarcode: s.hideCustomerBarcode,
    warehouseSettings: {
      hideGstNumber: s.hideGstNumber,
      hideRTOAddress: s.hideRtoAddress,
      hidePickupMobile: s.hidePickupMobile,
      hidePickupName: s.hidePickupName,
      hidePickupAddress: s.hidePickupAddress,
      hideRTOName: s.hideRtoName,
      hideRTOMobile: s.hideRtoMobile,
    },
    productDetails: {
      hideHSN: s.hideHsn,
      hideQty: s.hideQty,
      hideOrderAmount: s.hideOrderAmount,
      hideSKU: s.hideSku,
      hideTotalAmount: s.hideTotalAmount,
      hideProduct: s.hideProduct,
    },
  };
}

function CheckboxRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <div onClick={onChange} className="flex items-center gap-2.5 cursor-pointer group select-none py-0.5">
      <span className={`w-[18px] h-[18px] rounded-[5px] border-2 flex items-center justify-center shrink-0 transition-all ${checked ? 'bg-[#00A86B] border-[#00A86B]' : 'bg-white border-[#CBD5E1] group-hover:border-[#00A86B]'}`}>
        {checked && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
      </span>
      <span className={`${TXT.value} text-[#475569] group-hover:text-[#0F172A] transition-colors`}>{label}</span>
    </div>
  );
}

/** Live mode: pass `to` (the Add Customer form) and the label fills only from real data — the customer being typed and
    the seller's primary pickup address. Anything that only exists once an order is created shows as a placeholder. */
export interface LabelPreviewTo { name: string; address: string; cityLine: string; mobile: string }
export type LabelPreviewAddress = LabelPreviewTo;

/** Grey bar standing in for a value that has not been entered yet. */
function Blank({ w = 'w-32' }: { w?: string }) {
  return <span className={`inline-block align-middle h-2.5 rounded-full bg-[#E2E8F0] ${w}`} />;
}

// Sample bars (not a real code) at the full width of their box, like the label's AWB barcode
function Bars({ value, h = 36, faded }: { value: string; h?: number; faded?: boolean }) {
  const bars: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    bars.push((c % 3) + 1, ((c >> 2) % 3) + 1, ((c >> 4) % 3) + 1, ((c >> 6) % 2) + 1);
  }
  const total = bars.reduce((a, b) => a + b, 0);
  let x = 0;
  return (
    <svg viewBox={`0 0 ${total} ${h}`} width="100%" height={h} preserveAspectRatio="none" className={`block ${faded ? 'opacity-25' : ''}`}>
      {bars.map((w, i) => {
        const r = i % 2 === 0 ? <rect key={i} x={x} y={0} width={w} height={h} fill="#000" /> : null;
        x += w;
        return r;
      })}
    </svg>
  );
}

const Tag = ({ children, outline }: { children: string; outline?: boolean }) => (
  <span className={`inline-block px-1.5 text-[8px] font-bold leading-[14px] ${outline ? 'border border-black text-black' : 'border-b border-black text-black'}`}>{children}</span>
);

/** The shipping label as it downloads (backend label/shippingLabelLayout.js). Same order on both designs -- ship to +
    logo (top-right), order details, shipment details, products, addresses; settings.design (the company's choice in
    Companies) only changes the style. The hide / show options remove the same parts the PDF removes. */
export function LabelPreview({ settings, logoUrl, to, pickup }: { settings: LabelSettings; logoUrl: string | null; to?: LabelPreviewTo; pickup?: LabelPreviewAddress | null }) {
  const live = !!to;
  const modern = settings.design === 'modern';
  const v = (val: string | undefined, sample: string, w?: string) => (live ? (val ? val : <Blank w={w} />) : sample);
  const ph = (sample: string, placeholder = 'On order') => (live ? <span className="text-[#94A3B8] italic font-normal">{placeholder}</span> : sample);
  const showAmount = !settings.hideOrderAmount;
  const logo = settings.showLogo && logoUrl ? logoUrl : null;
  const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const cols = [
    !settings.hideSku && { k: 'SKU', v: 'KUR-IND-M', w: '1.1fr' },
    !settings.hideProduct && { k: 'ITEM', v: 'Cotton Kurti - Indigo (M)', w: '2fr', bold: true },
    !settings.hideHsn && { k: 'HSN', v: '6204', w: '0.7fr' },
    !settings.hideQty && { k: 'QTY', v: '1', w: '0.5fr', right: true },
    showAmount && { k: 'PRICE', v: '1299.00', w: '0.9fr', right: true },
    !settings.hideTotalAmount && { k: 'TOTAL', v: '1299.00', w: '0.9fr', right: true },
  ].filter(Boolean) as { k: string; v: string; w: string; bold?: boolean; right?: boolean }[];
  const gridCols = { gridTemplateColumns: cols.map((c) => c.w).join(' ') };

  const addrBlock = (title: string, hideName: boolean, hideAddr: boolean, hideMobile: boolean) => {
    if (hideName && hideAddr && hideMobile) return null;
    return (
      <div key={title} className="min-w-0">
        <Tag outline={modern}>{title}</Tag>
        {live && !pickup ? (
          <p className="text-[#94A3B8] italic mt-0.5">Your primary pickup address</p>
        ) : (
          <>
            {!hideName && <p className="font-bold mt-0.5">{pickup ? pickup.name : 'Kiara Fashions Pvt Ltd'}</p>}
            {!hideAddr && <p>{pickup ? `${pickup.address}, ${pickup.cityLine}` : 'Plot 17, Sector 63, Noida, Uttar Pradesh - 201301'}</p>}
            {!hideMobile && <p>Ph: {pickup ? pickup.mobile : '9811122233'}</p>}
          </>
        )}
      </div>
    );
  };
  const addrs = [
    addrBlock('PICKUP FROM', settings.hidePickupName, settings.hidePickupAddress, settings.hidePickupMobile),
    addrBlock('RETURN TO (IF UNDELIVERED)', settings.hideRtoName, settings.hideRtoAddress, settings.hideRtoMobile),
  ].filter(Boolean);

  return (
    <div className="bg-white border-2 border-black text-black leading-snug font-sans">
      {/* 1. Ship to + logo top-right */}
      <div className="flex gap-3 px-3 py-2.5 border-b border-black">
        <div className="flex-1 min-w-0 text-[10px]">
          <Tag outline={modern}>{modern ? 'DELIVER TO' : 'SHIP TO'}</Tag>
          <p className="text-[13px] font-bold mt-0.5 break-words">{v(to?.name, 'Priya Raghavan', 'w-28')}</p>
          <p className="break-words">{v(to?.address, 'Flat 402, Sunshine Residency, 3rd Cross, Indiranagar 2nd Stage', 'w-48')}</p>
          <p className="font-bold text-[10.5px]">{v(to?.cityLine, 'Bengaluru, Karnataka - 560038', 'w-36')}</p>
          {!settings.hideCustomerMobile && <p>Mobile: {v(to?.mobile, '9876543210', 'w-20')}</p>}
        </div>
        {(logo || modern) && (
          <div className="w-[34%] shrink-0 flex flex-col items-end gap-1">
            {logo && <img src={logo} alt="Logo" className="h-16 max-w-full object-contain object-right" />}
            {modern && (<><Tag outline>SOLD BY</Tag><p className="text-[10px] font-bold text-right">{live ? 'Your brand name' : 'Kiara Fashions'}</p></>)}
          </div>
        )}
      </div>

      {/* 2. Order details + order barcode */}
      <div className="flex items-center gap-3 px-3 py-2 border-b border-black text-[9.5px]">
        <div className="flex-1 min-w-0">
          <Tag outline={modern}>ORDER DETAILS</Tag>
          <p className="mt-0.5"><b>Order Date:</b> {live ? today : '23 Dec 2026'}</p>
          <p><b>Order No.:</b> {ph('548213')}</p>
          <p><b>Customer Order ID:</b> {ph('KIARA-#10452')}</p>
          {!settings.hideGstNumber && <p><b>GSTIN:</b> {ph('09AABCK1234Q1Z5', 'From your KYC')}</p>}
        </div>
        {!settings.hideCustomerBarcode && (
          <div className="w-[38%] shrink-0 text-center">
            <Bars value="548213ORD" h={24} faded={live} />
            <p className="text-[8.5px] font-bold mt-0.5">ORDER #{live ? '…' : '548213'}</p>
          </div>
        )}
      </div>

      {/* 3. Shipment details: payment, weight, dims | courier + AWB */}
      <div className="grid grid-cols-[38%_1fr] divide-x divide-black border-b-2 border-black">
        <div className="px-3 py-2 text-[9px]">
          <Tag outline={modern}>SHIPMENT DETAILS</Tag>
          <div className={`border-2 border-black text-center py-1 my-1 ${modern ? 'rounded-md' : ''}`}>
            <p className="text-[13px] font-bold leading-tight">{live ? 'COD / PREPAID' : 'COD'}</p>
            {showAmount && <p className="text-[9px] font-bold">Collect Rs. {live ? 'amount' : '1,299.00'}</p>}
          </div>
          <p><b>Weight:</b> {ph('0.5 kg')}</p>
          <p><b>Dimensions (cm):</b> {ph('20 x 15 x 8')}</p>
        </div>
        <div className="px-3 py-2 text-center">
          <p className="text-[10.5px] font-bold">{live ? 'COURIER' : 'DELHIVERY SURFACE'}</p>
          <Bars value="52710410701046" h={40} faded={live} />
          <p className="text-[11.5px] font-bold mt-0.5 tracking-wide">AWB&nbsp;&nbsp;{ph('52710410701046', 'Given on booking')}</p>
        </div>
      </div>

      {/* 4. Products */}
      {cols.length > 0 && (
        <div className="border-b border-black text-[9px]">
          <div className={`grid font-bold ${modern ? 'border-b-2 border-black' : 'border-b-2 border-black'}`} style={gridCols}>
            {cols.map((c) => <span key={c.k} className={`px-1.5 py-0.5 ${c.right ? 'text-right' : ''}`}>{c.k}</span>)}
          </div>
          {live ? (
            <p className="px-2 py-1.5 text-center text-[#94A3B8] italic">Products are added when you create the order</p>
          ) : (
            <div className={`grid ${modern ? '' : 'divide-x divide-black'}`} style={gridCols}>
              {cols.map((c) => <span key={c.k} className={`px-1.5 py-0.5 ${c.bold ? 'font-bold' : ''} ${c.right ? 'text-right' : ''}`}>{c.v}</span>)}
            </div>
          )}
          {!settings.hideTotalAmount && (
            <div className={`flex justify-between px-1.5 py-0.5 font-bold border-black ${modern ? 'border-t-2' : 'border-t'}`}>
              <span>{live ? 'Items' : `1 item${settings.hideQty ? '' : ', qty 1'}`}</span><span>Total Rs. {live ? '…' : '1,299.00'}</span>
            </div>
          )}
        </div>
      )}

      {/* 5. Addresses */}
      {addrs.length > 0 && (
        <div className={`grid ${addrs.length > 1 ? 'grid-cols-2 divide-x divide-black' : ''} px-3 py-2 border-b border-black text-[9px] leading-snug [&>*:nth-child(2)]:pl-3 [&>*:first-child]:pr-3`}>{addrs}</div>
      )}

      <p className="text-[7.5px] text-center px-3 py-1.5">Computer-generated label, no signature required. All disputes are subject to Delhi jurisdiction. Returns and exchanges as per the store's policy.</p>
    </div>
  );
}

export function AdminLabelSettings() {
  const [activeTab, setActiveTab] = useState<'customization' | 'size'>('customization');
  const [settings, setSettings] = useState<LabelSettings>(DEFAULT_SETTINGS);
  const [labelSize, setLabelSize] = useState<'a4' | 'thermal'>('a4');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  // Load settings from backend on mount
  useEffect(() => {
    apiClient.get('/label/getLabel')
      .then(res => {
        const data = res.data;
        setSettings(fromBackend(data));
        setLabelSize(data.labelSize === 'thermal' ? 'thermal' : 'a4');
        if (data.logoUrl) {
          setLogoUrl(data.logoUrl);
          setLogoPreview(data.logoUrl);
        }
      })
      .catch(() => {
        // Use defaults if fetch fails
      })
      .finally(() => setLoading(false));
  }, []);

  const toggle = (key: keyof LabelSettings) => setSettings(prev => ({ ...prev, [key]: !prev[key] }));

  const handleLogoChange = (file: File | null) => {
    if (!file) return;
    // the server takes PNG / JPG / WebP / SVG up to 5 MB and stores it as a right-sized PNG for the label
    if (!/^image\/(png|jpe?g|webp|svg\+xml)$/i.test(file.type)) {
      setError('Please choose a PNG, JPG, WebP or SVG image for the logo.');
      if (logoInputRef.current) logoInputRef.current.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('The logo can be at most 5 MB.');
      if (logoInputRef.current) logoInputRef.current.value = '';
      return;
    }
    setError('');
    if (logoPreview && logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview);
    const preview = URL.createObjectURL(file);
    setLogoFile(file);
    setLogoPreview(preview);
  };

  const removeLogo = () => {
    if (logoPreview && logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview);
    setLogoFile(null);
    setLogoPreview(null);
    setLogoUrl(null);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      let finalLogoUrl = logoUrl;

      // Upload new logo if one was chosen
      if (logoFile) {
        const form = new FormData();
        form.append('logo', logoFile);
        const uploadRes = await apiClient.post('/label/uploadLogo', form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        finalLogoUrl = uploadRes.data.logoUrl;
        setLogoUrl(finalLogoUrl);
        if (logoPreview && logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview);
        setLogoPreview(finalLogoUrl);
        setLogoFile(null);
      }

      await apiClient.post('/label/saveLabel', toBackend(settings, finalLogoUrl, labelSize));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-48">
          <Loader2 className="w-6 h-6 animate-spin text-[#00A86B]" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="max-w-[1400px] mx-auto pb-10">
        {/* Tabs */}
        <div className="flex items-center gap-2 mb-4">
          <button
            onClick={() => setActiveTab('customization')}
            className={`h-9 px-4 rounded-lg ${TXT.label} transition-colors ${activeTab === 'customization' ? 'bg-[#00A86B] text-white shadow-sm' : 'bg-white border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'}`}
          >
            Label Customization
          </button>
          <button
            onClick={() => setActiveTab('size')}
            className={`h-9 px-4 rounded-lg ${TXT.label} transition-colors ${activeTab === 'size' ? 'bg-[#00A86B] text-white shadow-sm' : 'bg-white border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'}`}
          >
            Label Size
          </button>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'customization' ? (
            <motion.div
              key="customization"
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="grid grid-cols-1 lg:grid-cols-[1fr_560px] gap-4 items-start"
            >
              {/* Left: settings form */}
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
                <h2 className={`${TXT.title} text-[#0F172A] mb-3`}>Common Setting</h2>
                <div className="flex flex-col gap-1 mb-5">
                  <CheckboxRow label="Show Logo on Label" checked={settings.showLogo} onChange={() => toggle('showLogo')} />

                  {settings.showLogo && (
                    <div className="ml-[26px] mt-1 mb-2 flex items-center gap-3">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={(e) => handleLogoChange(e.target.files?.[0] || null)}
                      />
                      {logoPreview ? (
                        <div className="flex items-center gap-2.5">
                          <img src={logoPreview} alt="Logo preview" className="h-10 max-w-[100px] object-contain border border-[#E2E8F0] rounded-lg p-1" />
                          <button
                            type="button"
                            onClick={() => logoInputRef.current?.click()}
                            className={`${TXT.value} text-[#00A86B] hover:underline`}
                          >
                            Change
                          </button>
                          <button type="button" onClick={removeLogo} className="text-[#94A3B8] hover:text-red-500 transition-colors">
                            <XIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className={`flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-dashed border-[#CBD5E1] text-[#64748B] ${TXT.value} hover:border-[#00A86B] hover:text-[#00A86B] transition-colors`}
                        >
                          <ImagePlus className="w-4 h-4" /> Choose file
                        </button>
                      )}
                    </div>
                  )}
                  {settings.showLogo && (
                    <p className="ml-[26px] -mt-1 mb-2 text-[11px] text-[#94A3B8]">
                      PNG, JPG, WebP or SVG · up to 5 MB · printed at the top-right of the label (resized to fit automatically)
                    </p>
                  )}

                  <CheckboxRow label="Hide Customer Mobile Number" checked={settings.hideCustomerMobile} onChange={() => toggle('hideCustomerMobile')} />
                  <CheckboxRow label="Hide Customer Order Barcode" checked={settings.hideCustomerBarcode} onChange={() => toggle('hideCustomerBarcode')} />
                </div>

                <h2 className={`${TXT.title} text-[#0F172A] mb-3`}>Warehouse Setting</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 mb-5">
                  <CheckboxRow label="Hide Gst Number" checked={settings.hideGstNumber} onChange={() => toggle('hideGstNumber')} />
                  <CheckboxRow label="Hide Pickup Address" checked={settings.hidePickupAddress} onChange={() => toggle('hidePickupAddress')} />
                  <CheckboxRow label="Hide R T O Address" checked={settings.hideRtoAddress} onChange={() => toggle('hideRtoAddress')} />
                  <CheckboxRow label="Hide R T O Name" checked={settings.hideRtoName} onChange={() => toggle('hideRtoName')} />
                  <CheckboxRow label="Hide Pickup Mobile" checked={settings.hidePickupMobile} onChange={() => toggle('hidePickupMobile')} />
                  <CheckboxRow label="Hide R T O Mobile" checked={settings.hideRtoMobile} onChange={() => toggle('hideRtoMobile')} />
                  <CheckboxRow label="Hide Pickup Name" checked={settings.hidePickupName} onChange={() => toggle('hidePickupName')} />
                </div>

                <h2 className={`${TXT.title} text-[#0F172A] mb-3`}>Hide/Show Product Details</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 mb-6">
                  <CheckboxRow label="Hide H S N" checked={settings.hideHsn} onChange={() => toggle('hideHsn')} />
                  <CheckboxRow label="Hide S K U" checked={settings.hideSku} onChange={() => toggle('hideSku')} />
                  <CheckboxRow label="Hide Qty" checked={settings.hideQty} onChange={() => toggle('hideQty')} />
                  <CheckboxRow label="Hide Total Amount" checked={settings.hideTotalAmount} onChange={() => toggle('hideTotalAmount')} />
                  <CheckboxRow label="Hide Order Amount" checked={settings.hideOrderAmount} onChange={() => toggle('hideOrderAmount')} />
                  <CheckboxRow label="Hide Product" checked={settings.hideProduct} onChange={() => toggle('hideProduct')} />
                </div>

                {error && <p className={`${TXT.value} text-red-500 mb-3`}>{error}</p>}

                <button
                  onClick={handleSave}
                  disabled={saving}
                  className={`h-10 px-6 rounded-lg bg-[#00A86B] text-white ${TXT.label} hover:bg-[#009B63] transition-colors shadow-sm flex items-center gap-2 disabled:opacity-70`}
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {saved ? <><Check className="w-4 h-4" /> Saved</> : 'Save'}
                </button>
              </div>

              {/* Right: live preview */}
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 lg:sticky lg:top-4">
                <LabelPreview settings={settings} logoUrl={logoPreview} />
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="size"
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="bg-white border border-[#E2E8F0] rounded-2xl p-6"
            >
              <p className={`${TXT.value} text-[#475569] mb-4`}>Choose the label size that matches your printer type.</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* A4 option */}
                <button
                  onClick={() => setLabelSize('a4')}
                  className={`text-left rounded-2xl border-2 p-5 transition-all ${labelSize === 'a4' ? 'border-[#00A86B] bg-[#F0FDF4]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${labelSize === 'a4' ? 'border-[#00A86B]' : 'border-[#CBD5E1]'}`}>
                      {labelSize === 'a4' && <span className="w-2 h-2 rounded-full bg-[#00A86B]" />}
                    </span>
                    <div>
                      <p className={`${TXT.label} ${labelSize === 'a4' ? 'text-[#00A86B]' : 'text-[#0F172A]'}`}>Standard Desktop Printers - Size A4 (8"X11")</p>
                      <p className={`${TXT.value} text-[#94A3B8] mt-0.5`}>(Four Label Printed on one Sheet)</p>
                    </div>
                  </div>
                  <div className="flex justify-center mt-6">
                    <div className="flex flex-col items-center">
                      <span className="text-[10px] text-[#64748B] mb-1">8" (inches)</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-[#64748B] [writing-mode:vertical-rl] rotate-180">11" (inches)</span>
                        <div className="grid grid-cols-2 grid-rows-2 w-[120px] h-[150px] border border-[#94A3B8]">
                          {Array.from({ length: 4 }).map((_, i) => (
                            <div key={i} className="border border-[#CBD5E1]" />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </button>

                {/* Thermal option */}
                <button
                  onClick={() => setLabelSize('thermal')}
                  className={`text-left rounded-2xl border-2 p-5 transition-all ${labelSize === 'thermal' ? 'border-[#00A86B] bg-[#F0FDF4]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${labelSize === 'thermal' ? 'border-[#00A86B]' : 'border-[#CBD5E1]'}`}>
                      {labelSize === 'thermal' && <span className="w-2 h-2 rounded-full bg-[#00A86B]" />}
                    </span>
                    <div>
                      <p className={`${TXT.label} ${labelSize === 'thermal' ? 'text-[#00A86B]' : 'text-[#0F172A]'}`}>Thermal Label Printers - Size (4"X6")</p>
                      <p className={`${TXT.value} text-[#94A3B8] mt-0.5`}>(Single Label on one Sheet)</p>
                    </div>
                  </div>
                  <div className="flex justify-center mt-6">
                    <div className="flex flex-col items-center">
                      <span className="text-[10px] text-[#64748B] mb-1">4" (inches)</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-[#64748B] [writing-mode:vertical-rl] rotate-180">6" (inches)</span>
                        <div className="w-[90px] h-[150px] border-2 border-dashed border-[#94A3B8] flex items-center justify-center p-2">
                          <div className="w-full h-full border border-[#CBD5E1]" />
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
              </div>

              {error && <p className={`${TXT.value} text-red-500 mt-4`}>{error}</p>}

              <button
                onClick={handleSave}
                disabled={saving}
                className={`h-10 px-6 rounded-lg bg-[#00A86B] text-white ${TXT.label} hover:bg-[#009B63] transition-colors shadow-sm flex items-center gap-2 disabled:opacity-70 mt-5`}
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {saved ? <><Check className="w-4 h-4" /> Saved</> : 'Submit'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AdminLayout>
  );
}

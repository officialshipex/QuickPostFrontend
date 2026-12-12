/* Catalogue (the seller's products). There is no catalogue API yet, so products are kept in this browser, per
   account, behind the same functions the page will call once the backend exists.
   TODO(backend): replace read/save/delete/setStatus with /catalogue endpoints (list, create, update, delete, bulk status). */

export type ProductStatus = 'active' | 'inactive';

export interface Product {
  id: string;
  name: string;
  category: string;
  sku: string;
  hsn: string;
  gst: number | null;      // percent
  quantity: number;
  unitPrice: number;       // ₹, excl. GST
  weight: number | null;   // kg
  length: number | null;   // cm
  width: number | null;    // cm
  height: number | null;   // cm
  packageId: string;       // preset id when a saved package is used, '' for custom dimensions
  channel: string;         // 'Custom' for products added here; store name for synced products
  status: ProductStatus;
  createdAt: string;
  updatedAt: string;
}

export type ProductInput = Omit<Product, 'id' | 'createdAt' | 'updatedAt'>;

export const EMPTY_PRODUCT: ProductInput = {
  name: '', category: '', sku: '', hsn: '', gst: null, quantity: 1, unitPrice: 0,
  weight: null, length: null, width: null, height: null, packageId: '', channel: 'Custom', status: 'active',
};

/** Standard boxes to pick instead of typing dimensions. TODO(backend): load the seller's saved packages. */
export const PACKAGE_PRESETS = [
  { id: 'env-s',  name: 'Polybag / Envelope', length: 25, width: 20, height: 2,  weight: 0.25 },
  { id: 'box-xs', name: 'Extra small box',    length: 15, width: 10, height: 8,  weight: 0.5 },
  { id: 'box-s',  name: 'Small box',          length: 20, width: 15, height: 10, weight: 1 },
  { id: 'box-m',  name: 'Medium box',         length: 30, width: 25, height: 15, weight: 2 },
  { id: 'box-l',  name: 'Large box',          length: 40, width: 30, height: 25, weight: 5 },
  { id: 'box-xl', name: 'Extra large box',    length: 60, width: 40, height: 40, weight: 10 },
] as const;

export const GST_SLABS = [0, 5, 12, 18, 28];

/** Couriers bill the higher of dead weight and volumetric weight (L×W×H / 5000). */
export function volumetricKg(l?: number | null, w?: number | null, h?: number | null) {
  if (!l || !w || !h) return null;
  return Math.round((l * w * h / 5000) * 1000) / 1000;
}

export function dimsOf(p: Pick<Product, 'packageId' | 'length' | 'width' | 'height' | 'weight'>) {
  const preset = PACKAGE_PRESETS.find(x => x.id === p.packageId);
  return preset
    ? { length: preset.length, width: preset.width, height: preset.height, weight: p.weight ?? preset.weight, preset }
    : { length: p.length, width: p.width, height: p.height, weight: p.weight, preset: undefined };
}

const keyFor = (owner: string) => `qp_catalogue_${owner || 'me'}`;

/** Sample products shown the first time the page opens (until the API exists). Deleting them keeps the list empty. */
const DEMO_PRODUCTS: Omit<Product, 'createdAt' | 'updatedAt'>[] = [
  { id: 'demo-1', name: 'Cotton Kurta — Blue, M', category: 'Apparel', sku: 'KUR-BLU-M', hsn: '6109', gst: 5, quantity: 48, unitPrice: 799, weight: 0.4, length: 30, width: 25, height: 4, packageId: '', channel: 'Custom', status: 'active' },
  { id: 'demo-2', name: 'Wireless Earbuds Pro', category: 'Electronics', sku: 'EAR-PRO-BLK', hsn: '8518', gst: 18, quantity: 120, unitPrice: 1899, weight: 0.25, length: null, width: null, height: null, packageId: 'box-xs', channel: 'Shopify', status: 'active' },
  { id: 'demo-3', name: 'Ceramic Coffee Mug 350ml', category: 'Home & Kitchen', sku: 'MUG-CER-350', hsn: '6912', gst: 12, quantity: 4, unitPrice: 349, weight: 0.45, length: 12, width: 12, height: 11, packageId: '', channel: 'Custom', status: 'active' },
  { id: 'demo-4', name: 'Vitamin C Face Serum 30ml', category: 'Beauty', sku: 'SER-VITC-30', hsn: '3304', gst: 18, quantity: 260, unitPrice: 599, weight: 0.12, length: null, width: null, height: null, packageId: 'env-s', channel: 'WooCommerce', status: 'active' },
  { id: 'demo-5', name: 'Yoga Mat 6mm — Teal', category: 'Sports', sku: 'YOG-MAT-6T', hsn: '4016', gst: 12, quantity: 35, unitPrice: 1199, weight: 1.1, length: 62, width: 12, height: 12, packageId: '', channel: 'Shopify', status: 'active' },
  { id: 'demo-6', name: 'Leather Wallet — Brown', category: 'Accessories', sku: 'WAL-LTH-BRN', hsn: '4202', gst: 12, quantity: 2, unitPrice: 899, weight: 0.15, length: null, width: null, height: null, packageId: 'box-xs', channel: 'Custom', status: 'inactive' },
  { id: 'demo-7', name: 'Stainless Steel Bottle 1L', category: 'Home & Kitchen', sku: 'BTL-SS-1L', hsn: '7323', gst: 12, quantity: 90, unitPrice: 649, weight: 0.38, length: 28, width: 8, height: 8, packageId: '', channel: 'Custom', status: 'active' },
  { id: 'demo-8', name: 'Kids Story Book Set (5)', category: 'Books', sku: 'BOOK-KID-5', hsn: '4901', gst: 0, quantity: 15, unitPrice: 999, weight: 1.6, length: null, width: null, height: null, packageId: 'box-m', channel: 'WooCommerce', status: 'active' },
];

export function readProducts(owner: string): Product[] {
  try {
    const raw = localStorage.getItem(keyFor(owner));
    if (raw == null) {
      const now = new Date().toISOString();
      const seeded = DEMO_PRODUCTS.map(p => ({ ...p, createdAt: now, updatedAt: now }));
      writeProducts(owner, seeded);
      return seeded;
    }
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

function writeProducts(owner: string, list: Product[]) {
  try { localStorage.setItem(keyFor(owner), JSON.stringify(list)); } catch { /* storage full or blocked */ }
}

export function findBySku(owner: string, sku: string, exceptId?: string) {
  const k = sku.trim().toLowerCase();
  return readProducts(owner).find(p => p.sku.trim().toLowerCase() === k && p.id !== exceptId);
}

export function saveProduct(owner: string, input: ProductInput, id?: string): Product {
  const list = readProducts(owner);
  const now = new Date().toISOString();
  const existing = id ? list.find(p => p.id === id) : undefined;
  const saved: Product = existing
    ? { ...existing, ...input, updatedAt: now }
    : { ...input, id: `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, createdAt: now, updatedAt: now };
  writeProducts(owner, existing ? list.map(p => (p.id === saved.id ? saved : p)) : [saved, ...list]);
  return saved;
}

export function deleteProducts(owner: string, ids: string[]) {
  writeProducts(owner, readProducts(owner).filter(p => !ids.includes(p.id)));
}

export function setProductsStatus(owner: string, ids: string[], status: ProductStatus) {
  const now = new Date().toISOString();
  writeProducts(owner, readProducts(owner).map(p => (ids.includes(p.id) ? { ...p, status, updatedAt: now } : p)));
}

/** A short SKU from the product name, e.g. "Cotton Kurta Blue" → "COT-KUR-BLU-4821". */
export function suggestSku(name: string) {
  const parts = name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 3).map(w => w.slice(0, 3));
  return [...(parts.length ? parts : ['SKU']), String(Math.floor(1000 + Math.random() * 9000))].join('-');
}

export const inr = (n: number) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/* Catalogue (the seller's products), stored in the backend: /catalogue (backend/catalogue/catalogue.router.js). */
import { apiClient } from '../../../services/apiClient';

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

/* Products are stored in the backend (GET/POST /catalogue …), per seller and per company. */
const errMsg = (e: unknown, fallback: string) =>
  ((e as { response?: { data?: { message?: string } } })?.response?.data?.message) || fallback;

export class CatalogueError extends Error {
  field?: string;
  constructor(message: string, field?: string) { super(message); this.field = field; }
}

const fail = (e: unknown, fallback: string): never => {
  const field = (e as { response?: { data?: { field?: string } } })?.response?.data?.field;
  throw new CatalogueError(errMsg(e, fallback), field);
};

export async function fetchProducts(): Promise<Product[]> {
  try { return (await apiClient.get('/catalogue')).data?.products || []; }
  catch (e) { return fail(e, 'Could not load your catalogue'); }
}

/** Active products by name or SKU (Add Order). Empty q = the latest ones; total = all active products then. */
export async function searchCatalogue(q: string): Promise<{ products: Product[]; total?: number }> {
  try {
    const d = (await apiClient.get('/catalogue/search', { params: { q } })).data || {};
    return { products: d.products || [], total: d.total };
  } catch (e) { return fail(e, 'Could not search your catalogue'); }
}

export async function saveProduct(input: ProductInput, id?: string): Promise<Product> {
  try {
    const res = id ? await apiClient.put(`/catalogue/${id}`, input) : await apiClient.post('/catalogue', input);
    return res.data.product;
  } catch (e) { return fail(e, 'Could not save the product'); }
}

export async function deleteProducts(ids: string[]): Promise<void> {
  try { await apiClient.post('/catalogue/delete', { ids }); }
  catch (e) { fail(e, 'Could not delete the products'); }
}

export async function setProductsStatus(ids: string[], status: ProductStatus): Promise<void> {
  try { await apiClient.post('/catalogue/status', { ids, status }); }
  catch (e) { fail(e, 'Could not update the products'); }
}

export async function importProducts(products: ProductInput[]): Promise<{ added: number; skipped: number }> {
  try {
    const d = (await apiClient.post('/catalogue/import', { products })).data;
    return { added: d.added || 0, skipped: d.skipped || 0 };
  } catch (e) { return fail(e, 'Could not import the products'); }
}

/** A short SKU from the product name, e.g. 'Cotton Kurta Blue' → 'COT-KUR-BLU-4821'. */
export function suggestSku(name: string) {
  const parts = name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 3).map(w => w.slice(0, 3));
  return [...(parts.length ? parts : ['SKU']), String(Math.floor(1000 + Math.random() * 9000))].join('-');
}

export const inr = (n: number) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

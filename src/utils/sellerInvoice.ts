import { apiClient } from '../services/apiClient';

// Cargo (B2B) orders: the seller's own invoice — number + date required, copy optional. Same rules as the backend
// (Shipex-backend B2B/utils/sellerInvoice.js). The invoice value is always the order total.

export const INVOICE_NUMBER_HINT = 'Up to 16 characters: letters, numbers, - and / (GST rule)';
const INVOICE_NUMBER_RE = /^[A-Za-z0-9/-]{1,16}$/;

// today in India as YYYY-MM-DD (the date picker's max)
export const todayIst = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

export function invoiceNumberError(v: string): string {
  const n = v.trim();
  if (!n) return 'Invoice number is required';
  if (!INVOICE_NUMBER_RE.test(n)) return INVOICE_NUMBER_HINT;
  return '';
}

export function invoiceDateError(ymd: string): string {
  if (!ymd) return 'Invoice date is required';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return 'Enter a valid date';
  if (ymd < '2017-07-01') return 'Invoice date is too old';
  if (ymd > todayIst()) return 'Invoice date cannot be in the future';
  return '';
}

export const INVOICE_DOC_ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp';
const DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const MAX_INVOICE_DOC_MB = 5;

export function invoiceFileError(f: File | null): string {
  if (!f) return '';
  if (!DOC_TYPES.includes(f.type)) return 'Upload a PDF, JPG, PNG or WEBP file';
  if (f.size > MAX_INVOICE_DOC_MB * 1024 * 1024) return `The file must be ${MAX_INVOICE_DOC_MB} MB or smaller`;
  return '';
}

// upload / replace the invoice copy of a (not yet booked) Cargo order
export async function uploadInvoiceDoc(orderId: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  await apiClient.post(`/order/sellerInvoiceDoc/${orderId}`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
}

// open the uploaded copy in a new tab (the tab is opened first, so the browser does not block it)
export async function openInvoiceDoc(orderId: string) {
  const tab = window.open('', '_blank');
  try {
    const { data } = await apiClient.get(`/order/sellerInvoiceDoc/${orderId}`);
    if (tab) tab.location.href = data.url;
    else window.location.href = data.url;
  } catch (e) {
    tab?.close();
    throw e;
  }
}

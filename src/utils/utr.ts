// Same rules as the backend (COD/codPaymentGuard.js utrFormatError): a bank UTR / reference, not a word.
export const normalizeUtr = (utr: string | null | undefined) => String(utr ?? '').trim().toUpperCase();

export function utrFormatError(utr: string | null | undefined): string | null {
  const u = normalizeUtr(utr);
  if (!u) return 'UTR is required.';
  if (u.length < 6 || u.length > 40) return `UTR "${u}" must be 6 to 40 characters long.`;
  if (!/^[A-Z0-9/_-]+$/.test(u)) return `UTR "${u}" can only contain letters and numbers (no spaces).`;
  if ((u.match(/\d/g) || []).length < 4) return `"${u}" is not a bank UTR. Enter the UTR / reference number from the bank statement.`;
  return null;
}

// "0162xxxx3136": enough to compare with the bank statement without showing the whole number.
export const maskAccount = (acc: string | null | undefined) => {
  const s = String(acc ?? '').trim();
  return s.length > 8 ? `${s.slice(0, 4)}${'x'.repeat(s.length - 8)}${s.slice(-4)}` : s;
};

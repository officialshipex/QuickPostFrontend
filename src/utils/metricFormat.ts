/* Number helpers for metric cards: safe counts, en-IN grouping, shares. */
export const n = (v?: number) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
export const fmtN = (v: number) => v.toLocaleString('en-IN');
export const pctOf = (v: number, total: number) => (total > 0 ? (v / total) * 100 : 0);
export const pctText = (v: number, total: number) => {
  if (total <= 0) return '0%';
  const p = pctOf(v, total);
  return `${p >= 99.95 || p === 0 ? p.toFixed(0) : p.toFixed(1)}%`;
};

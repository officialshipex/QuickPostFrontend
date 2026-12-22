import * as XLSX from 'xlsx';

/** Builds a CSV or XLSX in the browser. Used only when the server export endpoint is not live (dev). */
export function downloadTable(name: string, format: 'csv' | 'xlsx', rows: (string | number)[][]) {
  if (format === 'xlsx') {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = rows[0].map((_, i) => ({ wch: Math.min(40, Math.max(10, ...rows.slice(0, 200).map(r => String(r[i] ?? '').length + 2))) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, `${name}.xlsx`);
    return;
  }
  const esc = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // never let a cell run as a spreadsheet formula
    return `"${s.replace(/"/g, '""')}"`;
  };
  const blob = new Blob(['\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${name}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

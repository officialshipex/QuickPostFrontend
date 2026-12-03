import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ListFilter, X } from 'lucide-react';

/* Orders → Bulk search: paste up to 50 Order IDs, AWBs or Customer Order IDs (Shopify "#KJ22878" with or without "#"),
   separated by commas, spaces or new lines. The backend matches each one exactly (Admin/order.js `refs`), ignores the
   date range, keeps the current tab, and says which ones were not found. */

const MAX_BULK_REFS = 50;
const splitBulkRefs = (text: string) => [...new Set(text.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean))];

export function BulkOrderSearchModal({ initial, onApply, onClose }: {
  initial: string[]; onApply: (refs: string[]) => void; onClose: () => void;
}) {
  const [text, setText] = useState(initial.join('\n'));
  const refs = splitBulkRefs(text);
  const tooMany = refs.length > MAX_BULK_REFS;

  return createPortal(
    <div className="fixed inset-0 z-[600] flex items-end md:items-center justify-center md:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white w-full md:max-w-md rounded-t-2xl md:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0]">
          <div>
            <h3 className="text-[15px] font-bold text-[#0F172A] flex items-center gap-2"><ListFilter className="w-4 h-4 text-[#00A86B]" />Bulk search</h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">Order IDs, AWBs or Customer Order IDs — up to {MAX_BULK_REFS}, separated by commas, spaces or new lines.</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:bg-[#F8FAFC] shrink-0"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4">
          <textarea autoFocus rows={8} value={text} onChange={e => setText(e.target.value)}
            placeholder={'806927, 14355865057667\n#KJ22878'}
            className="w-full border border-[#E2E8F0] rounded-xl p-3 text-[13px] font-mono focus:outline-none focus:ring-2 focus:ring-[#00A86B]/20 focus:border-[#00A86B]" />
          <div className={`mt-1.5 text-[12px] ${tooMany ? 'text-red-600 font-semibold' : 'text-[#64748B]'}`}>
            {refs.length} / {MAX_BULK_REFS}{tooMany ? ` — remove ${refs.length - MAX_BULK_REFS} to search` : ''}
          </div>
          <p className="mt-1 text-[11.5px] text-[#94A3B8]">Searches the current tab, across all dates.</p>
        </div>
        <div className="px-5 py-3 border-t border-[#E2E8F0] flex justify-between gap-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:pb-3">
          <button onClick={() => { onApply([]); onClose(); }} className="h-9 px-4 rounded-lg text-[12.5px] font-semibold text-red-500 hover:bg-red-50">Clear</button>
          <div className="flex gap-2">
            <button onClick={onClose} className="h-9 px-4 rounded-lg border border-[#E2E8F0] text-[12.5px] font-semibold text-[#64748B] hover:bg-[#F8FAFC]">Cancel</button>
            <button disabled={refs.length === 0 || tooMany} onClick={() => { onApply(refs); onClose(); }}
              className="h-9 px-4 rounded-lg bg-[#00A86B] text-white text-[12.5px] font-semibold hover:bg-[#009B63] disabled:opacity-50 disabled:cursor-not-allowed">
              Search {refs.length > 0 ? refs.length : ''}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

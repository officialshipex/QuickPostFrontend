import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, X } from 'lucide-react';

/** The courier's own weighing photos of a shipment (Delhivery sorter / profiler machine), from the weight lists. */
export type CourierWeightPhoto = { url: string; receivedAt?: string };

const when = (d?: string) =>
  d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

/** "Courier photo" button + viewer. Renders nothing when the courier sent no photo for the shipment. */
export function CourierWeightPhotosButton({ photos, block = false }: { photos?: CourierWeightPhoto[] | null; block?: boolean }) {
  const [open, setOpen] = useState(false);
  const list = (photos || []).filter((p) => p?.url);
  if (!list.length) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Photo taken by the courier's weighing machine"
        className={block
          ? 'flex-1 h-8 rounded-full border border-[#E2E8F0] text-[#475569] text-[11px] font-bold hover:bg-[#F8FAFC] transition-colors inline-flex items-center justify-center gap-1'
          : 'inline-flex items-center gap-1 text-[#2563EB] font-semibold text-xs hover:underline'}
      >
        <Camera className="w-3.5 h-3.5" /> Courier photo{list.length > 1 ? `s (${list.length})` : ''}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
          <div className="bg-white rounded-xl shadow-lg w-full max-w-[560px] max-h-[85vh] overflow-y-auto p-5 relative" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setOpen(false)} className="absolute top-3 right-3 text-gray-400 hover:text-gray-700" aria-label="Close">
              <X size={18} />
            </button>
            <h2 className="text-sm font-bold text-[#0F172A]">Courier weighing photo</h2>
            <p className="text-[11px] text-[#64748B] mt-0.5 mb-3">Taken by the courier's weighing machine when the parcel was weighed and measured.</p>
            <div className="flex flex-col gap-3">
              {list.map((p, i) => (
                <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="block rounded-lg border border-[#E2E8F0] overflow-hidden hover:border-[#00A86B]">
                  <img src={p.url} alt={`Courier weighing photo ${i + 1}`} className="w-full object-contain bg-[#F8FAFC] max-h-[60vh]" loading="lazy" />
                  {p.receivedAt && <div className="px-2 py-1 text-[11px] font-semibold text-[#475569]">Received {when(p.receivedAt)}</div>}
                </a>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImagePlus, X, Paperclip, Loader2, ImageOff } from 'lucide-react';
import {
  fetchTicketAttachment, isImagePath,
  TICKET_IMAGE_LIMIT, TICKET_IMAGE_MAX_MB, TICKET_IMAGE_TYPES,
} from '../../services/api/supportService';

/* Ticket photos.
   - TicketImagePicker: the Create Ticket form — up to 3 JPG / PNG / WebP images, 10 MB each, with previews.
     The server checks the same and re-saves each photo as a JPEG of at most 1600 px.
   - TicketAttachments: a ticket's attachments in the conversation — photos as thumbnails that open full size,
     anything else (older tickets: PDF, Excel …) as a download chip. Files are fetched with the login (not public). */

const fileProblem = (f: File) =>
  !TICKET_IMAGE_TYPES.includes(f.type) ? `"${f.name}" is not a JPG, PNG or WebP image`
  : f.size > TICKET_IMAGE_MAX_MB * 1024 * 1024 ? `"${f.name}" is ${(f.size / 1024 / 1024).toFixed(1)} MB — at most ${TICKET_IMAGE_MAX_MB} MB per image`
  : null;

export function TicketImagePicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState('');
  const previews = useMemo(() => files.map(f => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach(u => URL.revokeObjectURL(u)), [previews]);

  const add = (picked: FileList | null) => {
    if (!picked) return;
    const next = [...files];
    const problems: string[] = [];
    for (const f of Array.from(picked)) {
      const p = fileProblem(f);
      if (p) { problems.push(p); continue; }
      if (next.length >= TICKET_IMAGE_LIMIT) { problems.push(`You can attach at most ${TICKET_IMAGE_LIMIT} images`); break; }
      next.push(f);
    }
    setProblem(problems.join('. '));
    onChange(next);
    if (input.current) input.current.value = ''; // the same file can be picked again after removing it
  };
  const full = files.length >= TICKET_IMAGE_LIMIT;

  return (
    <div>
      <label className="block text-[12px] font-semibold text-[#475569] mb-1.5">
        Images <span className="font-normal text-slate-400">(optional, up to {TICKET_IMAGE_LIMIT})</span>
      </label>
      <div className="flex flex-wrap gap-2.5">
        {files.map((f, i) => (
          <div key={`${f.name}-${i}`} className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#F8FAFC]">
            <img src={previews[i]} alt={f.name} className="w-full h-full object-cover" />
            <button type="button" onClick={() => { setProblem(''); onChange(files.filter((_, j) => j !== i)); }}
              aria-label={`Remove ${f.name}`}
              className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80">
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
        {!full && (
          <button type="button" onClick={() => input.current?.click()}
            className="w-20 h-20 rounded-xl border border-dashed border-[#00A86B]/60 bg-[#F0FDF4] text-[#00A86B] flex flex-col items-center justify-center gap-1 hover:bg-[#DCFCE7] transition-colors">
            <ImagePlus className="w-5 h-5" />
            <span className="text-[10.5px] font-semibold">Add image</span>
          </button>
        )}
      </div>
      <input ref={input} type="file" multiple accept={TICKET_IMAGE_TYPES.join(',')} className="hidden" onChange={e => add(e.target.files)} />
      <p className="text-[11px] text-[#94A3B8] mt-1.5">JPG, PNG or WebP · up to {TICKET_IMAGE_MAX_MB} MB each · {files.length}/{TICKET_IMAGE_LIMIT} added. Screenshots or photos of the parcel help us solve it faster.</p>
      {problem && <p role="alert" className="text-[11.5px] font-semibold text-red-600 mt-1">{problem}</p>}
    </div>
  );
}

function AttachmentImage({ ticketId, index, onOpen }: { ticketId: string; index: number; onOpen: (url: string) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    fetchTicketAttachment(ticketId, index)
      .then(blob => { if (!alive) return; made = URL.createObjectURL(blob); setUrl(made); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [ticketId, index]);

  if (failed) {
    return <span title="This image could not be loaded" className="w-24 h-24 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8] flex flex-col items-center justify-center gap-1 text-[10.5px]"><ImageOff className="w-5 h-5" />Not available</span>;
  }
  if (!url) {
    return <span className="w-24 h-24 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-center"><Loader2 className="w-4 h-4 animate-spin text-[#94A3B8]" /></span>;
  }
  return (
    <button type="button" onClick={() => onOpen(url)} className="w-24 h-24 rounded-xl overflow-hidden border border-[#E2E8F0] hover:ring-2 hover:ring-[#00A86B]/40 transition" aria-label={`Open image ${index + 1}`}>
      <img src={url} alt={`Attachment ${index + 1}`} className="w-full h-full object-cover" />
    </button>
  );
}

export function TicketAttachments({ ticketId, attachments }: { ticketId: string; attachments?: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<number | null>(null);
  const list = attachments || [];
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!list.length) return null;

  const download = async (index: number, path: string) => {
    setDownloading(index);
    try {
      const blob = await fetchTicketAttachment(ticketId, index);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = path.split(/[\\/]/).pop() || `attachment-${index + 1}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { /* the chip stays; nothing else to do */ }
    setDownloading(null);
  };

  return (
    <div className="mt-2.5">
      <div className="flex flex-wrap gap-2">
        {list.map((p, i) => isImagePath(p)
          ? <AttachmentImage key={i} ticketId={ticketId} index={i} onOpen={setOpen} />
          : (
            <button key={i} type="button" onClick={() => download(i, p)}
              className="h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[11.5px] font-semibold text-[#475569] inline-flex items-center gap-1.5 hover:bg-[#F8FAFC]">
              {downloading === i ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />}
              {p.split(/[\\/]/).pop()}
            </button>
          ))}
      </div>
      {open && createPortal(
        <div className="fixed inset-0 z-[300] bg-black/80 flex items-center justify-center p-4" onClick={() => setOpen(null)} role="dialog" aria-modal="true" aria-label="Image">
          <img src={open} alt="Attachment" className="max-w-full max-h-full rounded-lg shadow-2xl" onClick={e => e.stopPropagation()} />
          <button type="button" onClick={() => setOpen(null)} aria-label="Close image"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25">
            <X className="w-5 h-5" />
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
}

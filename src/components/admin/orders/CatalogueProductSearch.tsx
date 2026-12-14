import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Package, Plus } from 'lucide-react';
import { dimsOf, inr, searchCatalogue, type Product } from '../../../pages/admin/catalogue/catalogueStore';

interface Props {
  value: string;
  onChange: (name: string) => void;
  /** a catalogue product was picked: fill the row (and the package) from it */
  onPick: (product: Product) => void;
  /** "New product": open the catalogue's product form with the typed name */
  onNew: (typedName: string) => void;
  className: string;
  placeholder?: string;
}

const LIST_MAX_H = 288; // px, the list's own scroll area
const GAP = 4;

/** Add Order → Product Name. Shows only the seller's catalogue (active products), searched by name or SKU.
 *  Picking one fills the row; "New product" opens the catalogue form, and the saved product is filled in.
 *  The list is drawn in a portal (fixed position under — or above — the box): the product card clips overflow. */
export function CatalogueProductSearch({ value, onChange, onPick, onNew, className, placeholder }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [error, setError] = useState('');
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  const seq = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // search while the list is open (empty box = the latest products)
  useEffect(() => {
    if (!open) return;
    const q = value.trim();
    const mine = ++seq.current;
    setLoading(true);
    const t = setTimeout(() => {
      searchCatalogue(q)
        .then(r => { if (mine === seq.current) { setItems(r.products); setTotal(q ? undefined : r.total); setError(''); setActive(r.products.length ? 0 : -1); } })
        .catch(e => { if (mine === seq.current) { setItems([]); setError(e instanceof Error ? e.message : 'Could not search your catalogue'); } })
        .finally(() => { if (mine === seq.current) setLoading(false); });
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [value, open]);

  // place the list under the box, or above it when there is no room below; follow scrolling / resizing
  const place = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = Math.max(r.width, Math.min(420, window.innerWidth - 16));
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const below = window.innerHeight - r.bottom;
    const needed = LIST_MAX_H + 60;
    if (below < needed && r.top > below) setPos({ left, width, bottom: window.innerHeight - r.top + GAP });
    else setPos({ left, width, top: r.bottom + GAP });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [open, place]);

  // close on a click outside the box and the list (the list is in a portal, outside the box)
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (inputRef.current?.contains(t) || listRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  // keep the highlighted row visible while moving with the arrow keys
  useEffect(() => {
    if (active < 0) return;
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const pick = (p: Product) => { setOpen(false); onPick(p); };
  const addNew = () => { setOpen(false); onNew(value.trim()); };
  const typed = value.trim();
  const exact = items.some(p => p.name.trim().toLowerCase() === typed.toLowerCase());

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        value={value}
        autoComplete="off"
        placeholder={placeholder}
        className={className}
        onChange={e => { setOpen(true); onChange(e.target.value); }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (!open) { if (e.key === 'ArrowDown') { setOpen(true); e.preventDefault(); } return; }
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, items.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (active >= 0 && items[active]) pick(items[active]); }
          else if (e.key === 'Escape' || e.key === 'Tab') setOpen(false);
        }}
      />
      {open && pos && createPortal(
        <div
          ref={listRef}
          style={{ position: 'fixed', left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}
          className="qp-jakarta z-[900] bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden"
        >
          <div className="overflow-y-auto" style={{ maxHeight: LIST_MAX_H }}>
            {loading && !items.length ? (
              <div className="flex items-center gap-2 px-4 py-3 text-[12px] text-[#64748B]"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching your catalogue…</div>
            ) : error ? (
              <div className="px-4 py-3 text-[12px] text-red-600">{error}</div>
            ) : items.length === 0 ? (
              <div className="px-4 py-3 text-[12px] text-[#64748B]">
                {typed
                  ? <>No product matching “<span className="font-semibold text-[#0F172A]">{typed}</span>” in your catalogue.</>
                  : total === 0 ? 'Your catalogue is empty. Add your first product below.' : 'No active products in your catalogue.'}
              </div>
            ) : (
              <>
                <div className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                  {typed ? 'From your catalogue' : `Your catalogue${total && total > items.length ? ` · latest ${items.length} of ${total}, type to search` : ''}`}
                </div>
                {items.map((p, i) => {
                  const d = dimsOf(p);
                  return (
                    <button
                      key={p.id}
                      data-idx={i}
                      type="button"
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => pick(p)}
                      onMouseEnter={() => setActive(i)}
                      className={`w-full text-left px-4 py-2 flex items-start gap-3 ${i === active ? 'bg-[#F0FDF4]' : 'hover:bg-[#F8FAFC]'}`}
                    >
                      <Package className="w-4 h-4 mt-0.5 text-[#00A86B] shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium text-[#0F172A] truncate">{p.name}</span>
                        <span className="block text-[11px] text-[#64748B] truncate">
                          {inr(p.unitPrice)} · SKU {p.sku}
                          {p.hsn ? ` · HSN ${p.hsn}` : ''}
                          {d.weight ? ` · ${d.weight} kg` : ''}
                          {d.length && d.width && d.height ? ` · ${d.length}×${d.width}×${d.height} cm` : ''}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
          {!exact && (
            <button
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={addNew}
              className="w-full flex items-center gap-2 px-4 py-2.5 border-t border-[#F1F5F9] text-[12.5px] font-semibold text-[#00A86B] hover:bg-[#F0FDF4]"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" /> New product{typed ? <span className="font-normal text-[#64748B] truncate">: “{typed}”</span> : ''}
              <span className="ml-auto text-[10.5px] font-normal text-[#94A3B8] shrink-0">saved to your catalogue</span>
            </button>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}

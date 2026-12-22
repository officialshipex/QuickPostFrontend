import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck, ChevronLeft, ChevronRight, Code2, FileWarning, HelpCircle, PackageSearch, Receipt, Truck, Undo2, Wallet,
} from 'lucide-react';

/* Seller › Support (desktop): one card per ticket category, scrolled sideways. "Raise Ticket" opens the
   create form with that category already chosen. Category names must match the backend's list. */

export const TICKET_CATEGORY_CARDS: { category: string; title: string; desc: string; icon: typeof Truck }[] = [
  { category: 'Pickup & Delivery', title: 'Pickup & Delivery', desc: 'Delays in pickup or delivery, and shipments stuck in transit.', icon: Truck },
  { category: 'Shipment NDR & RTO', title: 'NDR & RTO', desc: 'Undelivered shipments and returns to origin.', icon: Undo2 },
  { category: 'Shipment Dispute', title: 'Post Delivery Dispute', desc: 'Weight, status or damaged and wrong package after delivery.', icon: PackageSearch },
  { category: 'Finance', title: 'Finance', desc: 'COD remittance, wallet recharge and shipping charges.', icon: Wallet },
  { category: 'Billing & Taxation', title: 'Billing & Taxation', desc: 'Invoices, ledger statements, TDS and GST.', icon: Receipt },
  { category: 'Claims', title: 'Claims', desc: 'Claims for lost, damaged or wrongly delivered shipments.', icon: FileWarning },
  { category: 'KYC & Bank Verification', title: 'KYC & Bank', desc: 'KYC verification and bank account details.', icon: BadgeCheck },
  { category: 'Technical Support', title: 'Technical', desc: 'Channel and API integration, order management and errors.', icon: Code2 },
  { category: 'Others', title: 'Others', desc: 'Tracking page, WhatsApp updates or anything not listed.', icon: HelpCircle },
];

export function TicketCategoryStrip({ onRaise }: { onRaise: (category: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = () => {
    const el = ref.current; if (!el) return;
    setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  useEffect(() => { update(); const r = () => update(); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r); }, []);
  const scrollBy = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * 440, behavior: 'smooth' });

  return (
    <section aria-label="Raise a ticket by category" className="relative px-6 pt-4 pb-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[#0F172A]">How can we help?</h2>
          <p className="text-[12.5px] text-[#64748B]">Pick a topic to raise a ticket. We reply within working hours. Deadlines and documents for each issue: <Link to="/user/support/sop" className="font-semibold text-[#00A86B] hover:underline">Operational SOPs</Link>.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => scrollBy(-1)} disabled={edge.start} aria-label="Scroll left"
            className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-white flex items-center justify-center text-[#475569] hover:text-[#00A86B] hover:border-[#00A86B]/50 disabled:opacity-40 disabled:pointer-events-none transition-colors">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => scrollBy(1)} disabled={edge.end} aria-label="Scroll right"
            className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-white flex items-center justify-center text-[#475569] hover:text-[#00A86B] hover:border-[#00A86B]/50 disabled:opacity-40 disabled:pointer-events-none transition-colors">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div ref={ref} onScroll={update}
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TICKET_CATEGORY_CARDS.map(c => (
          <article key={c.category}
            className="group snap-start shrink-0 w-[208px] rounded-2xl bg-white border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.03),0_4px_16px_-6px_rgba(16,24,40,0.06)] p-4 flex flex-col items-center text-center hover:border-[#00A86B]/40 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.3)] transition-all duration-200">
            <span className="w-12 h-12 rounded-full bg-[#F0FDF4] flex items-center justify-center group-hover:bg-[#DCFCE7] transition-colors">
              <c.icon className="w-[22px] h-[22px] text-[#00A86B]" strokeWidth={1.8} />
            </span>
            <h3 className="mt-3 text-[14px] font-semibold text-[#0F172A] leading-tight">{c.title}</h3>
            <p className="mt-1.5 text-[12px] text-[#64748B] leading-snug min-h-[48px]">{c.desc}</p>
            <button type="button" onClick={() => onRaise(c.category)}
              className="mt-3 h-8 px-4 rounded-full bg-[#00A86B] hover:bg-[#00965F] text-white text-[12px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B] focus-visible:ring-offset-2">
              Raise Ticket
            </button>
          </article>
        ))}
      </div>
      {/* edge fades so the strip reads as scrollable */}
      {!edge.start && <span aria-hidden className="pointer-events-none absolute left-6 bottom-4 top-[72px] w-10 bg-gradient-to-r from-[#F8FAFC] to-transparent" />}
      {!edge.end && <span aria-hidden className="pointer-events-none absolute right-6 bottom-4 top-[72px] w-10 bg-gradient-to-l from-[#F8FAFC] to-transparent" />}
    </section>
  );
}

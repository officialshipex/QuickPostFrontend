import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { GripVertical, LogOut, Loader2 } from 'lucide-react';

/** Floating bar shown while an admin is logged in to a seller or employee account.
    Shows QuickPost + whose view it is ("Seller view" / "Employee view") with an Exit button (no account name:
    during impersonation the header context can still hold the admin company's name).
    Drag it by the grip (or anywhere on the bar) to move it out of the way. */
export function SpectateFloat({ role, onExit }: { name?: string; role: string; onExit: () => void }) {
  const area = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const [exiting, setExiting] = useState(false);

  const exit = () => {
    if (dragged.current || exiting) return;
    setExiting(true);
    window.setTimeout(onExit, 180);
  };

  return (
    <div ref={area} className="fixed inset-2 z-[1000] pointer-events-none">
      <motion.div
        role="status"
        aria-label={`Admin is viewing this account — ${role} view`}
        className="absolute right-1 md:right-3 top-[64px] md:top-[76px] pointer-events-auto touch-none select-none
          flex items-center h-11 pl-1.5 pr-1.5 gap-1 rounded-full bg-[#0F172A] text-white
          ring-1 ring-white/10 shadow-[0_16px_36px_-14px_rgba(15,23,42,0.7),0_2px_6px_rgba(15,23,42,0.25)]
          cursor-grab active:cursor-grabbing"
        drag
        dragConstraints={area}
        dragMomentum={false}
        dragElastic={0.06}
        onDragStart={() => { dragged.current = true; }}
        onDragEnd={() => { window.setTimeout(() => { dragged.current = false; }, 0); }}
        whileDrag={{ scale: 1.03 }}
        initial={{ opacity: 0, y: -10, scale: 0.96 }}
        animate={{ opacity: exiting ? 0 : 1, y: 0, scale: exiting ? 0.96 : 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
      >
        {/* grip */}
        <span aria-hidden className="w-6 h-8 flex items-center justify-center text-white/35">
          <GripVertical className="w-4 h-4" />
        </span>

        {/* brand + live dot */}
        <span className="flex items-center gap-2 pr-3">
          <span className="relative flex w-2 h-2 shrink-0" aria-hidden>
            <span className="absolute inline-flex w-full h-full rounded-full bg-[#34D399] opacity-60 animate-ping motion-reduce:animate-none" />
            <span className="relative inline-flex w-2 h-2 rounded-full bg-[#34D399]" />
          </span>
          <span className="text-[14px] font-bold tracking-[-0.02em] leading-none">Quick<span className="text-[#34D399]">Post</span></span>
        </span>

        <span aria-hidden className="w-px h-5 bg-white/15" />

        {/* whose view */}
        <span className="px-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#34D399] leading-none whitespace-nowrap">{role} view</span>

        {/* exit */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={exit}
          disabled={exiting}
          title="Exit and return to admin"
          className="ml-1 h-8 pl-3 pr-3.5 rounded-full bg-white text-[#0F172A] text-[12.5px] font-semibold flex items-center gap-1.5 shrink-0
            transition-[background-color,transform] duration-150 hover:bg-[#F1F5F9] active:scale-[0.97] cursor-pointer
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F172A]"
        >
          {exiting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" strokeWidth={2.2} />}
          Exit
        </button>
      </motion.div>
    </div>
  );
}

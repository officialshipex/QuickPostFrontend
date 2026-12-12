import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { Plus, Upload } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

/* Catalogue empty state — an open carton in real CSS 3D (faces + flaps), swaying gently and tilting with the pointer,
   with products dropping into it on a loop. Brand green/white, no illustration assets. */

const W = 124;  // box width  (x)
const D = 112;  // box depth  (z)
const H = 74;   // box height (y)
const FLAP_FB = 46; // front/back flap length
const FLAP_LR = 42; // left/right flap length

const p3d: CSSProperties = { transformStyle: 'preserve-3d' };

/** One side of the carton: a wrapper oriented like the face, holding the panel and the flap hinged on its top edge. */
function Side({ transform, w, flap, outer, inner, children, flapAngle = -118 }: {
  transform: string; w: number; flap: number; outer: string; inner: string; children?: ReactNode; flapAngle?: number;
}) {
  return (
    <div className="absolute left-0 top-0" style={{ ...p3d, transform }}>
      {/* outside of the panel */}
      <div className="absolute" style={{ width: w, height: H, left: -w / 2, top: -H / 2, background: outer, border: '1px solid #A7E6CB', backfaceVisibility: 'hidden' }}>
        {children}
      </div>
      {/* inside of the panel (seen over the rim) */}
      <div className="absolute" style={{ width: w, height: H, left: -w / 2, top: -H / 2, background: inner, transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', border: '1px solid #A7E6CB' }} />
      {/* flap, opened outward */}
      <div className="absolute" style={{ width: w, height: flap, left: -w / 2, top: -H / 2 - flap, transformOrigin: '50% 100%', transform: `rotateX(${flapAngle}deg)`, ...p3d }}>
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,#F3FCF8,#DDF6EA)', border: '1px solid #A7E6CB', borderRadius: '3px 3px 0 0', backfaceVisibility: 'hidden' }} />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(0deg,#C6EEDC,#E2F7EE)', border: '1px solid #A7E6CB', borderRadius: '3px 3px 0 0', transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }} />
      </div>
    </div>
  );
}

/** A small product cube that drops into the open box, then fades and repeats. */
function DropCube({ size, color, x, z, delay, reduced }: { size: number; color: [string, string, string]; x: number; z: number; delay: number; reduced: boolean }) {
  const half = size / 2;
  const face = (t: string, bg: string): CSSProperties => ({ position: 'absolute', width: size, height: size, left: -half, top: -half, background: bg, transform: t, border: '1px solid rgba(15,23,42,0.08)', borderRadius: 3 });
  return (
    <motion.div
      className="absolute left-0 top-0"
      style={{ ...p3d }}
      initial={false}
      animate={reduced ? { x, y: H / 2 - half - 2, z, opacity: 1 } : { x, z, y: [-170, H / 2 - half - 2, H / 2 - half - 2, H / 2 - half - 2], opacity: [0, 1, 1, 0], rotateY: [40, 0, 0, 0] }}
      transition={reduced ? { duration: 0 } : { duration: 3.6, times: [0, 0.32, 0.8, 1], ease: ['easeIn', 'linear', 'easeOut'], repeat: Infinity, delay }}
    >
      <div style={face(`translateZ(${half}px)`, color[0])} />
      <div style={face(`rotateY(90deg) translateZ(${half}px)`, color[1])} />
      <div style={face(`rotateY(-90deg) translateZ(${half}px)`, color[1])} />
      <div style={face(`rotateX(90deg) translateZ(${half}px)`, color[2])} />
      <div style={face(`rotateY(180deg) translateZ(${half}px)`, color[0])} />
    </motion.div>
  );
}

function Chip({ children, className, delay, reduced }: { children: ReactNode; className: string; delay: number; reduced: boolean }) {
  return (
    <motion.div
      className={`absolute px-2.5 py-1 rounded-full bg-white border border-[#E2E8F0] shadow-[0_6px_16px_-8px_rgba(15,23,42,0.25)] text-[11px] font-semibold text-[#475569] whitespace-nowrap ${className}`}
      initial={{ opacity: 0, y: 6 }}
      animate={reduced ? { opacity: 1, y: 0 } : { opacity: 1, y: [0, -6, 0] }}
      transition={reduced ? { duration: 0.2 } : { opacity: { duration: 0.4, delay }, y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut', delay } }}
    >
      {children}
    </motion.div>
  );
}

export function CatalogueEmptyState({ filtered = false, onAdd, onImport }: { filtered?: boolean; onAdd?: () => void; onImport?: () => void }) {
  const reduced = !!useReducedMotion();
  const tiltX = useSpring(useMotionValue(0), { stiffness: 140, damping: 16 });
  const tiltY = useSpring(useMotionValue(0), { stiffness: 140, damping: 16 });

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    tiltY.set(((e.clientX - r.left) / r.width - 0.5) * 26);
    tiltX.set(-((e.clientY - r.top) / r.height - 0.5) * 14);
  };
  const onLeave = () => { tiltX.set(0); tiltY.set(0); };

  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-8 select-none">
      <div className="relative w-[300px] h-[230px]" onPointerMove={onMove} onPointerLeave={onLeave}>
        {/* soft backdrop */}
        <div className="absolute inset-x-6 top-4 bottom-6 rounded-full bg-[radial-gradient(closest-side,#E6F9F2,transparent)]" />
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 300 230" aria-hidden>
          <ellipse cx="150" cy="120" rx="128" ry="74" fill="none" stroke="#B9EFDB" strokeDasharray="3 6" />
        </svg>

        {/* floor shadow */}
        <motion.div
          className="absolute left-1/2 top-[178px] -translate-x-1/2 w-[170px] h-[26px] rounded-[50%] bg-[#0F172A]/12 blur-[10px]"
          animate={reduced ? undefined : { scaleX: [1, 0.92, 1], opacity: [0.9, 0.7, 0.9] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* 3D stage */}
        <div className="absolute inset-0 flex items-center justify-center" style={{ perspective: 900 }}>
          <motion.div style={{ ...p3d, rotateX: tiltX, rotateY: tiltY }} className="relative w-0 h-0 top-[22px]">
            <motion.div
              style={p3d}
              className="relative w-0 h-0"
              initial={{ rotateX: -24, rotateY: -34 }}
              animate={reduced ? { rotateX: -24, rotateY: -34 } : { rotateX: -24, rotateY: [-40, -26, -40] }}
              transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
            >
              {/* bottom (inside floor) */}
              <div className="absolute" style={{ width: W, height: D, left: -W / 2, top: -D / 2, background: '#BFEBD8', transform: `rotateX(90deg) translateZ(${-H / 2}px)` }} />

              {/* products dropping in */}
              <DropCube size={30} color={['#00A86B', '#008F5B', '#34D399']} x={-22} z={-14} delay={0} reduced={reduced} />
              <DropCube size={24} color={['#F59E0B', '#D97706', '#FCD34D']} x={20} z={10} delay={1.2} reduced={reduced} />
              <DropCube size={20} color={['#334155', '#1E293B', '#64748B']} x={-6} z={22} delay={2.4} reduced={reduced} />

              {/* sides */}
              <Side transform={`rotateY(180deg) translateZ(${D / 2}px)`} w={W} flap={FLAP_FB} outer="linear-gradient(180deg,#E3F7EE,#CDEFDF)" inner="linear-gradient(180deg,#D3F1E3,#BDE9D5)" />
              <Side transform={`rotateY(-90deg) translateZ(${W / 2}px)`} w={D} flap={FLAP_LR} flapAngle={-112} outer="linear-gradient(180deg,#E9F9F2,#D2F1E3)" inner="linear-gradient(180deg,#D8F3E6,#C2EBD8)" />
              <Side transform={`rotateY(90deg) translateZ(${W / 2}px)`} w={D} flap={FLAP_LR} flapAngle={-112} outer="linear-gradient(180deg,#F1FBF7,#DAF4E8)" inner="linear-gradient(180deg,#D8F3E6,#C2EBD8)">
                {/* "this way up" arrows */}
                <div className="absolute right-3 top-3 flex gap-0.5 text-[#00A86B]/60">
                  {[0, 1].map(i => <svg key={i} width="9" height="12" viewBox="0 0 9 12"><path d="M4.5 1v10M1 4.5 4.5 1 8 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>)}
                </div>
              </Side>
              <Side transform={`translateZ(${D / 2}px)`} w={W} flap={FLAP_FB} outer="linear-gradient(180deg,#FFFFFF,#E3F7EE)" inner="linear-gradient(180deg,#D3F1E3,#BDE9D5)">
                {/* label */}
                <div className="absolute left-1/2 top-[18px] -translate-x-1/2 w-[70px] h-[38px] rounded-[5px] bg-white border border-[#B9EFDB] shadow-sm flex flex-col justify-center gap-[3px] px-2">
                  <div className="h-[4px] w-[34px] rounded-full bg-[#00A86B]" />
                  <div className="h-[3px] w-[46px] rounded-full bg-[#CBD5E1]" />
                  <div className="flex gap-[2px] mt-[2px]">{[3, 1, 2, 1, 3, 2, 1, 2, 3, 1, 2].map((w, i) => <span key={i} className="h-[7px] bg-[#334155]" style={{ width: w }} />)}</div>
                </div>
              </Side>
            </motion.div>
          </motion.div>
        </div>

        {/* floating data chips */}
        {!filtered && (
          <>
            <Chip className="left-0 top-[46px]" delay={0.2} reduced={reduced}><span className="text-[#00A86B]">SKU</span> · QP-1024</Chip>
            <Chip className="right-0 top-[30px]" delay={0.5} reduced={reduced}>GST <span className="text-[#0F172A]">12%</span></Chip>
            <Chip className="right-2 bottom-[34px]" delay={0.8} reduced={reduced}>₹ <span className="text-[#0F172A]">1,499</span></Chip>
          </>
        )}
      </div>

      <h3 className="text-[16px] font-bold text-[#0F172A] mt-1">{filtered ? 'No products match' : 'Your catalogue is empty'}</h3>
      <p className="text-[13px] text-[#64748B] mt-1 max-w-[360px] leading-relaxed">
        {filtered
          ? 'Try a different name or SKU, or change the channel and status filters.'
          : 'Add products once with their SKU, price, tax and box size — then pick them in a click while creating orders.'}
      </p>
      {!filtered && (onAdd || onImport) && (
        <div className="flex items-center gap-2 mt-5">
          {onAdd && (
            <button onClick={onAdd} className="h-9 pl-3 pr-4 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-[0_6px_14px_-8px_rgba(0,168,107,0.8)] active:scale-[0.97] transition-all">
              <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center"><Plus className="w-3.5 h-3.5" strokeWidth={2.75} /></span>
              Add Product
            </button>
          )}
          {onImport && (
            <button onClick={onImport} className="h-9 px-4 rounded-full border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#475569] inline-flex items-center gap-1.5 hover:border-[#00A86B] hover:text-[#00A86B] transition-colors">
              <Upload className="w-3.5 h-3.5" /> Import CSV
            </button>
          )}
        </div>
      )}
    </div>
  );
}

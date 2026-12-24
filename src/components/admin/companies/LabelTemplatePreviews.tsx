// Static sample renderings of the two shipping-label designs a company can be given. Both PDFs are drawn by
// backend label/shippingLabelLayout.js (classic: printLabel.controller.js, modern: printLabelCopy1.controller.js);
// these sketches follow the same section order so the card the admin picks looks like the label that downloads.
// Sample data only -- a sketch of the layout, not the real PDF.

export type LabelTemplate = 'classic' | 'modern';

function Bars({ h = 28 }: { h?: number }) {
  const widths = [2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 2, 1, 3, 1, 2];
  let x = 0;
  const total = widths.reduce((a, b) => a + b * 2, 0);
  return (
    <svg viewBox={`0 0 ${total} ${h}`} width="100%" height={h} preserveAspectRatio="none" className="block">
      {widths.map((bw, i) => {
        const rect = <rect key={i} x={x} y={0} width={bw} height={h} fill="#000" />;
        x += bw * 2;
        return rect;
      })}
    </svg>
  );
}

const Tag = ({ children, outline }: { children: string; outline?: boolean }) => (
  <span className={`inline-block px-1 text-[6.5px] font-bold leading-[11px] ${outline ? 'border border-black text-black' : 'bg-black text-white'}`}>{children}</span>
);

const ITEMS = [
  ['KUR-IND-M', 'Cotton Kurti (M)', '6204', '1', '1299.00', '1299.00'],
  ['JHM-OX-01', 'Oxidised Jhumka', '7117', '2', '280.00', '560.00'],
];
const HEADERS = ['SKU', 'ITEM', 'HSN', 'QTY', 'PRICE', 'TOTAL'];

function Items({ grid }: { grid: boolean }) {
  const cell = grid ? 'border-r border-black last:border-r-0' : '';
  return (
    <div className="text-[7px]">
      <div className={`grid grid-cols-[1.1fr_1.7fr_0.7fr_0.5fr_0.9fr_0.9fr] font-bold ${grid ? 'bg-black text-white' : 'border-b-2 border-black'}`}>
        {HEADERS.map((h, i) => <span key={h} className={`px-1 py-0.5 ${i >= 3 ? 'text-right' : ''}`}>{h}</span>)}
      </div>
      {ITEMS.map((r) => (
        <div key={r[0]} className="grid grid-cols-[1.1fr_1.7fr_0.7fr_0.5fr_0.9fr_0.9fr] border-b border-black/40">
          {r.map((c, i) => <span key={i} className={`px-1 py-0.5 ${cell} ${i === 1 ? 'font-bold' : ''} ${i >= 3 ? 'text-right' : ''}`}>{c}</span>)}
        </div>
      ))}
      <div className={`flex justify-between px-1 py-0.5 font-bold ${grid ? '' : 'border-t-2 border-black'}`}>
        <span>2 items, qty 3</span><span>Total Rs. 1,859.00</span>
      </div>
    </div>
  );
}

function Addresses({ outline }: { outline?: boolean }) {
  return (
    <div className="grid grid-cols-2 divide-x divide-black text-[7px] leading-snug">
      {['PICKUP FROM', 'RETURN TO (IF UNDELIVERED)'].map((t, i) => (
        <div key={t} className={i ? 'pl-2' : 'pr-2'}>
          <Tag outline={outline}>{t}</Tag>
          <p className="font-bold mt-0.5">Kiara Fashions Pvt Ltd</p>
          <p>Plot 17, Sector 63, Noida</p>
          <p>Uttar Pradesh - 201301</p>
        </div>
      ))}
    </div>
  );
}

const Footer = () => (
  <p className="text-[6px] text-center px-2 py-1">Computer-generated label, no signature required. All disputes are subject to Delhi jurisdiction.</p>
);

const Refs = ({ soldBy }: { soldBy?: boolean }) => (
  <div className="flex justify-between items-center gap-2 px-2 py-1.5 text-[7.5px]">
    <div>
      {soldBy && (<><Tag>SOLD BY</Tag><p className="text-[10px] font-bold">Kiara Fashions</p></>)}
      <p><b>Customer Order ID:</b> KIARA-#10452</p>
      <p><b>GSTIN:</b> 09AABCK1234Q1Z5</p>
    </div>
    <div className="w-[38%] text-center"><Bars h={18} /><p className="text-[7px] font-bold">ORDER #548213</p></div>
  </div>
);

export function ClassicLabelPreview() {
  return (
    <div className="bg-white border-2 border-black text-black leading-snug">
      <div className="flex border-b-2 border-black">
        <div className="flex-1 px-2 py-1.5">
          <p className="text-[6.5px]">SHIPPED VIA</p>
          <p className="text-[12px] font-bold">Delhivery Surface</p>
        </div>
        <div className="w-[34%] bg-black text-white text-center py-1">
          <p className="text-[13px] font-bold leading-tight">COD</p>
          <p className="text-[8px] font-bold">Collect Rs. 1,859.00</p>
        </div>
      </div>
      <div className="px-3 pt-2 pb-1 border-b-2 border-black">
        <Bars h={44} />
        <p className="text-[11px] font-bold text-center mt-1 tracking-wide">AWB  52710410701046</p>
      </div>
      <div className="flex gap-2 px-2 py-2 border-b border-black">
        <div className="flex-1 text-[8px]">
          <Tag>SHIP TO</Tag>
          <p className="text-[11px] font-bold mt-0.5">Priya Raghavan</p>
          <p>Flat 402, Sunshine Residency, Indiranagar</p>
          <p>Bengaluru, Karnataka</p>
          <p>Mobile: 9876543210</p>
        </div>
        <div className="w-[30%] flex flex-col items-center gap-1">
          <div className="w-full h-5 border border-dashed border-[#94A3B8] text-[7px] text-[#94A3B8] flex items-center justify-center">logo</div>
          <div className="w-full border-2 border-black text-center py-0.5">
            <p className="text-[6px] font-bold">PIN CODE</p>
            <p className="text-[15px] font-bold leading-tight">560038</p>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-4 divide-x divide-black border-b border-black text-center">
        {[['WEIGHT', '0.5 kg'], ['DIMS (CM)', '20x15x8'], ['ORDER DATE', '23 Dec 2026'], ['ORDER NO.', '548213']].map(([k, v]) => (
          <div key={k} className="py-1"><p className="text-[6px]">{k}</p><p className="text-[8px] font-bold">{v}</p></div>
        ))}
      </div>
      <div className="border-b border-black"><Refs /></div>
      <div className="border-b border-black"><Items grid /></div>
      <div className="px-2 py-1.5 border-b border-black"><Addresses /></div>
      <Footer />
    </div>
  );
}

export function ModernLabelPreview() {
  return (
    <div className="bg-white border-2 border-black text-black leading-snug">
      <div className="bg-black text-white flex items-center gap-2 px-2 py-1.5">
        <div className="w-10 h-6 bg-white text-[7px] text-[#94A3B8] flex items-center justify-center shrink-0">logo</div>
        <p className="flex-1 text-[12px] font-bold truncate">Kiara Fashions</p>
        <div className="text-right">
          <p className="text-[6px]">SHIPPED VIA</p>
          <p className="text-[8px] font-bold">Delhivery Surface</p>
        </div>
      </div>
      <div className="px-2 pt-1.5 pb-1 border-b-2 border-black">
        <p className="text-[12px] font-bold"><span className="text-[6.5px] font-normal mr-1">AWB NO.</span>52710410701046</p>
        <Bars h={40} />
        <div className="flex justify-between text-[8px] font-bold mt-0.5"><span>PIN 560038</span><span>BENGALURU</span></div>
      </div>
      <div className="grid grid-cols-[1.6fr_1fr] divide-x divide-black border-b border-black">
        <div className="px-2 py-1.5 text-[8px]">
          <Tag>DELIVER TO</Tag>
          <p className="text-[11px] font-bold mt-0.5">Priya Raghavan</p>
          <p>Flat 402, Sunshine Residency, Indiranagar</p>
          <p>Mobile: 9876543210</p>
          <p className="font-bold">Bengaluru, Karnataka - 560038</p>
        </div>
        <div className="px-2 py-1.5 text-[7px]">
          <div className="bg-black text-white text-center py-0.5 mb-1">
            <p className="text-[12px] font-bold leading-tight">COD</p>
            <p className="text-[8px] font-bold">INR 1,859.00</p>
          </div>
          {[['Order date', '23 Dec 2026'], ['Weight', '0.5 kg'], ['Dims (cm)', '20x15x8']].map(([k, v]) => (
            <p key={k} className="flex justify-between"><span>{k}</span><b>{v}</b></p>
          ))}
        </div>
      </div>
      <div className="border-b border-black"><Refs soldBy /></div>
      <div className="border-b border-black"><Items grid={false} /></div>
      <div className="px-2 py-1.5 border-b border-black"><Addresses outline /></div>
      <Footer />
    </div>
  );
}

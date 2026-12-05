import { useEffect, useRef, type ReactNode } from 'react';
import { Headphones, User } from 'lucide-react';

/* Support conversation: white canvas, the viewer's own messages on the right in soft brand green, the other side
   on the left in light grey, each with a tail and avatar; a date pill opens every block. The ticket's opening
   message lists Reference ID / Category / Sub-Category / Remark. */

export interface ChatMsg { sender: 'user' | 'admin'; senderName: string; message: string; sentAt: string }

const dayKey = (d: string) => new Date(d).toDateString();
function dayLabel(d: string) {
  const dt = new Date(d), today = new Date(), y = new Date(); y.setDate(today.getDate() - 1);
  if (dt.toDateString() === today.toDateString()) return 'Today';
  if (dt.toDateString() === y.toDateString()) return 'Yesterday';
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: dt.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}
const timeOf = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

function Avatar({ side, name }: { side: 'user' | 'admin'; name: string }) {
  return side === 'admin'
    ? <span title={name} className="w-9 h-9 rounded-full bg-[#00A86B] text-white flex items-center justify-center shrink-0 ring-2 ring-white shadow-sm"><Headphones className="w-[18px] h-[18px]" /></span>
    : <span title={name} className="w-9 h-9 rounded-full bg-[#E2E8F0] text-[#334155] flex items-center justify-center shrink-0 ring-2 ring-white shadow-sm text-[13px] font-bold">{(name || '?').trim().charAt(0).toUpperCase() || <User className="w-4 h-4" />}</span>;
}

/** Acknowledgement shown right after a ticket is raised. {{name}} and {{ticketId}} are filled per ticket. */
export const TICKET_ACK_TEMPLATE =
  'Hello {{name}},\n\nThank you for reaching out to us. We have received your support ticket #{{ticketId}}, and our team is currently reviewing your issue.\n\nThank you for your patience.';

export const fillTicketAck = (name: string, ticketId: string) =>
  TICKET_ACK_TEMPLATE.replace(/\{\{name\}\}/g, (name || '').trim() || 'there').replace(/\{\{ticketId\}\}/g, ticketId);

export function TicketChat({ viewer, opening, messages, ack }: {
  /** whose view this is: their own messages go on the right */
  viewer: 'user' | 'admin';
  /** `extra`: shown inside the opening bubble under the remark (the ticket's photos) */
  opening: { name: string; at: string; category?: string; subcategory?: string; reference?: string; message: string; extra?: ReactNode };
  messages: ChatMsg[];
  /** Auto acknowledgement (from QuickPost Support) placed right after the opening message. */
  ack?: string;
}) {
  const all: ChatMsg[] = [
    { sender: 'user', senderName: opening.name, message: opening.message, sentAt: opening.at },
    ...(ack ? [{ sender: 'admin' as const, senderName: 'QuickPost Support', message: ack, sentAt: opening.at }] : []),
    ...messages,
  ];
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);

  return (
    <div className="bg-white px-1 sm:px-3 py-4 space-y-5">
      {all.map((m, i) => {
        const mine = m.sender === viewer;
        // a date pill opens every new block (new day or the other side replying), like the reference
        const newBlock = i === 0 || dayKey(all[i - 1].sentAt) !== dayKey(m.sentAt) || all[i - 1].sender !== m.sender;
        const isOpening = i === 0 && !!(opening.category || opening.subcategory);
        const isAck = !!ack && i === 1; // the automatic acknowledgement: no timestamp
        return (
          <div key={i} className="space-y-4">
            {newBlock && (
              <div className="flex justify-center">
                <span className="h-7 px-4 rounded-full bg-white border border-[#BBF7D0] text-[12.5px] font-semibold text-[#0F172A] inline-flex items-center">{dayLabel(m.sentAt)}</span>
              </div>
            )}
            <div className={`flex items-end gap-3 ${mine ? 'justify-end' : 'justify-start'}`}>
              {!mine && <Avatar side={m.sender} name={m.senderName} />}
              <div className={`relative max-w-[80%] sm:max-w-[62%] px-4 pt-3 pb-2.5 rounded-2xl ${
                mine ? 'bg-[#DCF5E8] rounded-br-none' : 'bg-[#F1F3F5] rounded-bl-none'}`}>
                {/* bubble tail */}
                <span aria-hidden className={`absolute bottom-0 w-3 h-3 ${mine
                  ? '-right-2.5 bg-[#DCF5E8] [clip-path:polygon(0_0,0_100%,100%_100%)]'
                  : '-left-2.5 bg-[#F1F3F5] [clip-path:polygon(100%_0,0_100%,100%_100%)]'}`} />
                {isOpening && (
                  <div className="text-[14px] leading-[1.75] text-[#0F172A]">
                    {opening.category && <div><span className="font-semibold">Category:</span> {opening.category}</div>}
                    {opening.subcategory && <div><span className="font-semibold">Sub-Category:</span> {opening.subcategory}</div>}
                    {opening.reference && <div className="break-words"><span className="font-semibold">Reference ID:</span> {opening.reference}</div>}
                  </div>
                )}
                <p className="text-[14px] leading-[1.6] text-[#0F172A] whitespace-pre-wrap break-words">
                  {isOpening && <span className="font-semibold">Remark: </span>}{m.message}
                  {!isAck && <span className="inline-block w-[70px]" aria-hidden />}
                </p>
                {i === 0 && opening.extra && <div className="pb-4">{opening.extra}</div>}
                {!isAck && <span className="absolute right-3 bottom-2 text-[10.5px] font-semibold text-[#0F172A]">{timeOf(m.sentAt)}</span>}
              </div>
              {mine && <Avatar side={m.sender} name={m.senderName} />}
            </div>
          </div>
        );
      })}
      <div ref={end} />
    </div>
  );
}

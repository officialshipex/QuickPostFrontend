import { BookOpen, Clock, ExternalLink, Info, Paperclip, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TICKET_SOP, sopSectionById } from '../../config/sellerSop';

/* What the Customer Operational SOPs ask for a ticket of this subcategory (config/sellerSop.ts TICKET_SOP): when to
   raise it, what to attach, other rules — with a link to the SOP section (new tab, so a half-filled form is kept).
   `staff`: compact version in the ticket details, so the team can check the seller sent what the SOP requires. */
export function TicketSopHint({ subcategory, sopPath, staff = false, awb = '' }: { subcategory: string; sopPath: string; staff?: boolean; awb?: string }) {
  const sop = TICKET_SOP[subcategory];
  if (!sop) return null;
  const section = sopSectionById(sop.sections[0]);
  const href = section ? `${sopPath}#sop-${section.id}` : sopPath;

  return (
    <section aria-label="SOP for this ticket"
      className={`rounded-xl border border-[#BBE5D0] bg-[#F3FBF7] ${staff ? 'px-3 py-2.5' : 'px-3.5 py-3'} text-[12px] leading-[1.45] text-[#334155]`}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#047857]">
          <BookOpen className="w-3.5 h-3.5" />
          {staff ? 'SOP checklist' : 'Before you raise this ticket'}
          {section && <span className="font-normal text-[#64748B]">· SOP {section.no}. {section.title}</span>}
        </span>
        <a href={href} target="_blank" rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#00A86B] hover:underline">
          Read SOP <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {sop.deadline && (
        <p className="flex gap-1.5"><Clock className="w-3.5 h-3.5 mt-[2px] shrink-0 text-[#B45309]" /><span><b className="font-semibold text-[#0F172A]">When:</b> {sop.deadline}</span></p>
      )}
      {!!sop.documents?.length && (
        <div className="flex gap-1.5 mt-1">
          <Paperclip className="w-3.5 h-3.5 mt-[2px] shrink-0 text-[#475569]" />
          <div>
            <b className="font-semibold text-[#0F172A]">{staff ? 'Required evidence:' : 'Keep ready / attach:'}</b>
            <ul className="list-disc pl-4 mt-0.5 space-y-0.5">
              {sop.documents.map(d => <li key={d}>{d}</li>)}
            </ul>
          </div>
        </div>
      )}
      {sop.notes?.map(n => (
        <p key={n} className="flex gap-1.5 mt-1"><Info className="w-3.5 h-3.5 mt-[2px] shrink-0 text-[#64748B]" /><span>{n}</span></p>
      ))}
      {sop.claimForm && !staff && (
        <div className="mt-2 rounded-lg bg-white border border-[#BBE5D0] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[#334155]">Want compensation? Raise a <b>claim</b> instead: upload your proofs there and it creates the ticket for you.</span>
          <Link to={`/user/claims?new=1${awb.trim() ? `&awb=${encodeURIComponent(awb.split(',')[0].trim())}` : ''}`}
            className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[12px] font-semibold">
            <ShieldAlert className="w-3.5 h-3.5" /> Raise a claim
          </Link>
        </div>
      )}
      {sop.claimForm && staff && (
        <p className="flex gap-1.5 mt-1 text-[#64748B]"><ShieldAlert className="w-3.5 h-3.5 mt-[2px] shrink-0" /><span>If the seller raised a claim on this AWB, decide it in Admin › Claims (it posts the decision here and closes the ticket).</span></p>
      )}
    </section>
  );
}

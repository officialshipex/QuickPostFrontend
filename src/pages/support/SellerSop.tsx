import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, BookOpen, Mail, Printer } from 'lucide-react';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { useAdminTab } from '../../context/AdminUserContext';
import {
  SOP_TITLE, SOP_SUBTITLE, SOP_DOC_CONTROL, SOP_SECTIONS, SOP_CLAIM_TABLE, SOP_IMPORTANT, SOP_SUPPORT_EMAIL,
} from '../../config/sellerSop';

/* Support › Operational SOPs (/user/support/sop, staff: /admin/support/sop). QuickPost's Customer Operational SOPs,
   text in config/sellerSop.ts. Each section has an anchor (#sop-<id>) that the ticket hints link to. */
export function SellerSop() {
  const { hash } = useLocation();
  const { isAdmin, adminTab } = useAdminTab();
  const supportPath = isAdmin && adminTab ? '/admin/support' : '/user/support';
  const [active, setActive] = useState(SOP_SECTIONS[0].id);

  // open at the linked section (#sop-claims) once the page has rendered
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    return () => clearTimeout(t);
  }, [hash]);

  // highlight the section being read in the contents list
  useEffect(() => {
    const els = SOP_SECTIONS.map(s => document.getElementById(`sop-${s.id}`)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(entries => {
      const top = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (top) setActive(top.target.id.replace(/^sop-/, ''));
    }, { rootMargin: '0px 0px -70% 0px' });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);

  const goTo = (id: string) => document.getElementById(`sop-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <AdminLayout>
      <div className="max-w-[1200px] mx-auto pb-12">
        <div className="flex items-center justify-between gap-3 mb-4 print:hidden">
          <Link to={supportPath} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#475569] hover:text-[#00A86B]">
            <ArrowLeft className="w-4 h-4" /> Support
          </Link>
          <button type="button" onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] font-semibold text-[#475569] hover:border-[#00A86B] hover:text-[#00A86B] transition-colors">
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
        </div>

        {/* Header */}
        <header className="rounded-2xl border border-[#E2E8F0] bg-white p-5 md:p-7">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-full bg-[#F0FDF4] flex items-center justify-center shrink-0 print:hidden">
              <BookOpen className="w-5 h-5 text-[#00A86B]" />
            </span>
            <div className="min-w-0">
              <h1 className="text-[19px] md:text-[23px] font-bold text-[#0F172A] leading-tight">{SOP_TITLE}</h1>
              <p className="mt-1.5 text-[13px] md:text-[14px] text-[#475569] leading-relaxed">{SOP_SUBTITLE}</p>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[#EEF2F6] text-[12px] text-[#64748B] leading-relaxed">
            <b className="text-[#0F172A]">Document Control:</b> {SOP_DOC_CONTROL.document} &nbsp;|&nbsp;{' '}
            <b className="text-[#0F172A]">Applicability:</b> {SOP_DOC_CONTROL.applicability} &nbsp;|&nbsp;{' '}
            <i>{SOP_DOC_CONTROL.note}</i>
          </div>
        </header>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-5">
          {/* Contents */}
          <nav aria-label="SOP sections" className="print:hidden lg:sticky lg:top-4 self-start rounded-2xl border border-[#E2E8F0] bg-white p-3">
            <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wide text-[#94A3B8]">Contents</p>
            <ol className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
              {SOP_SECTIONS.map(s => (
                <li key={s.id} className="shrink-0">
                  <button type="button" onClick={() => goTo(s.id)}
                    className={`w-full text-left flex gap-2 px-2 py-1.5 rounded-lg text-[12.5px] leading-snug transition-colors whitespace-nowrap lg:whitespace-normal ${active === s.id ? 'bg-[#F0FDF4] text-[#047857] font-semibold' : 'text-[#475569] hover:bg-[#F8FAFC]'}`}>
                    <span className="w-5 shrink-0 text-right tabular-nums">{s.no}.</span>
                    <span>{s.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          {/* Sections */}
          <div className="space-y-4 min-w-0">
            {SOP_SECTIONS.map(s => (
              <section key={s.id} id={`sop-${s.id}`} className="scroll-mt-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 md:p-6 break-inside-avoid">
                <h2 className="text-[16px] md:text-[17px] font-bold text-[#0F172A] pb-2 mb-3 border-b border-[#EEF2F6]">
                  <span className="text-[#00A86B]">{s.no}.</span> {s.title}
                </h2>
                {s.paragraph && <p className="text-[13.5px] text-[#334155] leading-relaxed">{s.paragraph}</p>}
                {s.points && (
                  <ul className="space-y-2.5 list-disc pl-5 marker:text-[#94A3B8]">
                    {s.points.map(p => (
                      <li key={p.label} className="text-[13.5px] text-[#334155] leading-relaxed">
                        <b className="font-semibold text-[#0F172A]">{p.label}:</b> {p.text}
                      </li>
                    ))}
                  </ul>
                )}

                {s.id === 'claims' && !(isAdmin && adminTab) && (
                  <Link to="/user/claims?new=1" className="print:hidden mt-4 inline-flex items-center h-9 px-4 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[12.5px] font-semibold">
                    Raise a lost / damage claim
                  </Link>
                )}
                {s.id === 'claims' && (
                  <div className="mt-4 overflow-x-auto rounded-xl border border-[#E2E8F0]">
                    <table className="w-full min-w-[560px] text-[13px]">
                      <thead>
                        <tr className="bg-[#0F2A44] text-white text-left">
                          <th className="px-4 py-2.5 font-semibold">Dispute / Claim Category</th>
                          <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Filing Deadline</th>
                          <th className="px-4 py-2.5 font-semibold">Mandatory Documentation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {SOP_CLAIM_TABLE.map(r => (
                          <tr key={r.category} className="border-t border-[#E2E8F0] align-top">
                            <td className="px-4 py-2.5 font-semibold text-[#0F172A]">{r.category}</td>
                            <td className="px-4 py-2.5 text-[#334155] whitespace-nowrap">{r.deadline}</td>
                            <td className="px-4 py-2.5 text-[#334155]">{r.documents}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}

            <aside className="rounded-2xl border border-[#00A86B]/40 border-l-4 border-l-[#00A86B] bg-[#F3FBF7] p-5 md:p-6 break-inside-avoid">
              <h2 className="flex items-center gap-2 text-[14px] font-bold uppercase tracking-wide text-[#0F172A]">
                <AlertTriangle className="w-4 h-4 text-[#B45309]" /> {SOP_IMPORTANT.title}
              </h2>
              <p className="mt-2 text-[13.5px] text-[#334155] leading-relaxed">{SOP_IMPORTANT.text}</p>
              <div className="mt-4 pt-3 border-t border-[#BBE5D0] flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[#475569]">
                <span className="font-semibold text-[#00A86B]">Quickpost Support</span>
                <a href={`mailto:${SOP_SUPPORT_EMAIL}`} className="inline-flex items-center gap-1.5 hover:text-[#00A86B]"><Mail className="w-3.5 h-3.5" />{SOP_SUPPORT_EMAIL}</a>
                {!(isAdmin && adminTab) && (
                  <Link to={supportPath} state={{ openCreateTicket: true }}
                    className="print:hidden inline-flex items-center h-8 px-4 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[12px] font-semibold">
                    Raise a ticket
                  </Link>
                )}
              </div>
            </aside>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

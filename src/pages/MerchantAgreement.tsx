import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../services/apiClient';

/* /merchant-agreement — public: the current QuickPost Merchant Agreement (backend GET /agreement/public/latest), linked
   from the sign-up "I agree" line. Shown in a sandboxed frame: the document can't run anything. */
export function MerchantAgreement() {
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    document.title = 'Merchant Agreement · QuickPost';
    apiClient.get('/agreement/public/latest', { responseType: 'text' })
      .then(res => setHtml(String(res.data)))
      .catch(() => setFailed(true));
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="h-14 shrink-0 bg-white border-b border-[#E2E8F0] px-4 md:px-8 flex items-center justify-between">
        <Link to="/" className="text-[15px] font-extrabold text-[#0F172A]">Quick<span className="text-[#00A86B]">Post</span></Link>
        <span className="text-[12.5px] font-semibold text-[#64748B]">Merchant Agreement</span>
      </header>
      <main className="flex-1 min-h-0 flex">
        {failed ? (
          <div className="m-auto text-center px-6">
            <p className="text-[14px] font-semibold text-[#0F172A]">The Merchant Agreement could not be loaded.</p>
            <p className="text-[12.5px] text-[#64748B] mt-1">Please try again in a moment, or write to support@quickpost.in.</p>
          </div>
        ) : html === null ? (
          <div className="m-auto w-7 h-7 border-[3px] border-[#E2E8F0] border-t-[#00A86B] rounded-full animate-spin" />
        ) : (
          <iframe title="QuickPost Merchant Agreement" srcDoc={html} sandbox="" className="flex-1 w-full min-h-[calc(100vh-3.5rem)] bg-white border-0" />
        )}
      </main>
    </div>
  );
}

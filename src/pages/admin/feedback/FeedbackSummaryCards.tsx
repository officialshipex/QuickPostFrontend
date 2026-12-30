import { Users, ArrowRightLeft, MessageSquare, Clock } from 'lucide-react';
import { CircularProgress } from '../../../components/ui/CircularProgress';
import { MetricCard } from '../../../components/ui/MetricCard';
import { n, fmtN, pctOf, pctText } from '../../../utils/metricFormat';

/* Seller Feedback summary: four equal, compact cards (icon, label, number, one short line, optional ring).
   Three of them double as filters for the table. No new data: everything comes from `summary`. */

type Summary = {
  quickpostUsers: number;
  existingShipexAccounts: number;
  newAccounts: number;
  submitted: number;
  pending: number;
  sentiment: Record<string, number>;
  switchedFrom: Record<string, number>;
};

type Status = 'all' | 'submitted' | 'pending';

export function FeedbackSummaryCards({ summary, loading, status, onStatus }: {
  summary: Summary | null; loading: boolean; status: Status; onStatus: (s: Status) => void;
}) {
  const busy = loading && !summary;
  const users = n(summary?.quickpostUsers);
  const submitted = n(summary?.submitted);
  const pending = n(summary?.pending);
  const asked = submitted + pending;
  const sw = summary?.switchedFrom || {};
  const se = summary?.sentiment || {};

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 xl:gap-4 mb-5 items-stretch">
      <MetricCard icon={Users} tile="bg-[#ECFDF5] text-[#059669]" label="Sellers on QuickPost" value={users}
        sub={`${fmtN(n(summary?.existingShipexAccounts))} existing · ${fmtN(n(summary?.newAccounts))} new`} loading={busy}
        onClick={() => onStatus('all')} active={status === 'all'} activeCls="border-[#6EE7B7] bg-[#F7FDFA]" />

      <MetricCard icon={ArrowRightLeft} tile="bg-[#F1F5F9] text-[#475569]" label="Moved from ShipexIndia" value={n(sw.shipexindia)}
        sub={`${pctText(n(sw.shipexindia), submitted)} of answers`} loading={busy} />

      <MetricCard icon={MessageSquare} tile="bg-[#ECFDF5] text-[#059669]" label="Feedback received" value={submitted}
        sub={`${fmtN(n(se['Going well']))} going well · ${fmtN(n(se['Facing issues']))} facing issues`} loading={busy}
        onClick={() => onStatus('submitted')} active={status === 'submitted'} activeCls="border-[#6EE7B7] bg-[#F7FDFA]"
        right={<CircularProgress value={asked > 0 ? pctOf(submitted, asked) : null} size={52} stroke={4.5}
          progressClass="stroke-[#059669]" trackClass="stroke-[#D1FAE5]" label="Response rate" />} />

      <MetricCard icon={Clock} tile="bg-[#FFFBEB] text-[#D97706]" label="Not answered yet" value={pending}
        sub="Re-asked 30 min after “Maybe later”" loading={busy}
        onClick={() => onStatus('pending')} active={status === 'pending'} activeCls="border-[#FCD34D] bg-[#FFFDF5]"
        right={<CircularProgress value={asked > 0 ? pctOf(pending, asked) : null} size={52} stroke={4.5}
          progressClass="stroke-[#E59008]" trackClass="stroke-[#FEF0D1]" label="Share not answered" />} />
    </div>
  );
}

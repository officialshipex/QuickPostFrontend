import { kamApi } from './kamApi';
import { ErrorBox, KamPage, Skel, StatCard, card, tnum, useLoad } from './ui';
import { PanelTitle } from './KamDashboard';

/* My Performance — weighted KPI score, with the working shown for every KPI. Only the KAM's assignment period counts. */
export function KamPerformancePage() {
  const { data, sample, loading, error, reload } = useLoad(() => kamApi.performance(), []);
  return (
    <KamPage title="My Performance" subtitle={data ? `${data.period} · only sellers during your assignment period count` : undefined} sample={sample}>
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading || !data ? <Skel className="h-[320px]" /> : (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
            <div className={`${card} p-5 flex flex-col items-center justify-center text-center`}>
              <ScoreRing value={data.score} />
              <div className="mt-2 text-[13px] text-[#64748B]">Performance score</div>
              <div className="text-[12px] text-[#94A3B8]">Weighted across six KPIs</div>
            </div>
            <div className={`${card} p-4 xl:col-span-2`}>
              <PanelTitle title="How your score is calculated" hint="Weight × achievement (capped at 100%)" />
              <div className="mt-3 space-y-3">
                {data.kpis.map(k => {
                  const a = Math.min(100, k.achievedPct); const pts = (k.weight * a) / 100;
                  const color = a >= 90 ? '#00A86B' : a >= 60 ? '#F59E0B' : '#EF4444';
                  return (
                    <div key={k.key}>
                      <div className="flex items-baseline justify-between gap-3 text-[13px]">
                        <span className="text-[#0F172A] font-medium">{k.label} <span className="text-[#94A3B8] font-normal">· {k.weight}%</span></span>
                        <span className="text-[#64748B]" style={tnum}><span className="font-semibold text-[#0F172A]">{pts.toFixed(1)}</span> / {k.weight} pts</span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${a}%`, background: color }} /></div>
                      <div className="mt-0.5 text-[11.5px] text-[#64748B]">{k.detail}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-2.5">
            {data.metrics.map((m, i) => <StatCard key={m.key} label={m.label} value={m.value} sub={m.hint} accent={['#475569', '#8B5CF6', '#00A86B', '#0EA5A4', '#F59E0B', '#EF4444'][i % 6]} />)}
          </div>
          <p className="text-[12px] text-[#94A3B8]">Reassigned sellers count only from the date they were assigned to you; a seller's history before that is not credited. Incentives appear here once Admin configures them.</p>
        </>
      )}
    </KamPage>
  );
}

function ScoreRing({ value }: { value: number }) {
  const r = 52, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, value));
  const color = p >= 80 ? '#00A86B' : p >= 60 ? '#F59E0B' : '#EF4444';
  return (
    <div className="relative w-[132px] h-[132px]">
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#F1F5F9" strokeWidth="9" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} style={{ transition: 'stroke-dashoffset 900ms ease' }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center"><span className="text-[30px] font-semibold tracking-[-0.03em] text-[#0F172A]" style={tnum}>{p}</span></div>
    </div>
  );
}

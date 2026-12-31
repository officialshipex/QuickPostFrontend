import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { kamApi } from './kamApi';
import { ago, inr, num } from './rules';
import { Empty, ErrorBox, KamPage, StatCard, TableSkeleton, Tabs, card, tdCls, thCls, tnum, useLoad } from './ui';

/* Finance — read-only summaries across the KAM's sellers. KAMs never change balances or release COD. */
type Tab = 'wallet' | 'recharge' | 'cod' | 'weight';

export function KamFinance() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'wallet';
  const list = useLoad(() => kamApi.sellers({ limit: 500, sort: '-finance.walletBalance' }), []);
  const S = list.data?.rows || [];
  const t = useMemo(() => ({
    wallet: S.reduce((a, s) => a + s.finance.walletBalance, 0), low: S.filter(s => s.finance.walletBalance < 1000).length,
    recharge: S.reduce((a, s) => a + s.finance.monthlyRecharge, 0), cod: S.reduce((a, s) => a + s.finance.pendingCod, 0),
  }), [S]);
  const rows = tab === 'recharge' ? [...S].sort((a, b) => (b.finance.lastRechargeAt || '').localeCompare(a.finance.lastRechargeAt || ''))
    : tab === 'cod' ? [...S].sort((a, b) => b.finance.pendingCod - a.finance.pendingCod) : S;

  return (
    <KamPage title="Finance" subtitle="Read-only view of your sellers' money · changes are made by Finance" sample={list.sample}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard label="Wallet balance (all sellers)" value={inr(t.wallet)} accent="#00A86B" />
        <StatCard label="Low-balance sellers" value={num(t.low)} sub="Below ₹1,000" accent="#EF4444" to="/admin/kam/sellers?lowWallet=1" />
        <StatCard label="Recharge this month" value={inr(t.recharge)} accent="#0EA5A4" />
        <StatCard label="Pending COD" value={inr(t.cod)} accent="#F59E0B" />
      </div>
      <Tabs tabs={[{ key: 'wallet', label: 'Wallet overview' }, { key: 'recharge', label: 'Recharge history' }, { key: 'cod', label: 'COD remittance' }, { key: 'weight', label: 'Weight disputes' }]} value={tab} onChange={k => setSp({ tab: k })} />
      <div className={`${card} overflow-hidden`}>
        {list.error ? <div className="p-4"><ErrorBox message={list.error} onRetry={list.reload} /></div> : list.loading ? <TableSkeleton /> : tab === 'weight' ? (
          <Empty title="No open weight disputes" hint="Disputes raised by your sellers will appear here once the weight-dispute API is scoped to KAM portfolios." />
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px]">
            <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]"><tr>{['Seller', tab === 'cod' ? 'Pending COD' : 'Wallet balance', 'Monthly recharge', 'Last recharge', ''].map(h => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#F1F5F9]">{rows.map(s => (
              <tr key={s.id} className="hover:bg-[#FAFBFC]">
                <td className={tdCls}><Link to={`/admin/kam/sellers/${s.id}`} className="font-semibold text-[#0F172A] hover:text-[#00A86B]">{s.businessName}</Link><div className="text-[11.5px] text-[#94A3B8]">{s.sellerCode}</div></td>
                <td className={`${tdCls} font-semibold`} style={tnum}><span className={tab !== 'cod' && s.finance.walletBalance < 1000 ? 'text-[#B91C1C]' : 'text-[#0F172A]'}>{inr(tab === 'cod' ? s.finance.pendingCod : s.finance.walletBalance)}</span></td>
                <td className={tdCls} style={tnum}>{inr(s.finance.monthlyRecharge)}</td>
                <td className={tdCls}>{ago(s.finance.lastRechargeAt)}</td>
                <td className={`${tdCls} text-right`}><Link to={`/admin/kam/sellers/${s.id}?tab=${tab === 'cod' ? 'cod' : 'wallet'}`} className="text-[12.5px] font-semibold text-[#00A86B]">Details</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </KamPage>
  );
}

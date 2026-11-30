/** Promotional offers shown in the seller dashboard. Use only approved offer terms here. */
export interface SellerOffer {
  heading: string;
  offer: string;
  benefit: string;
  ctaLabel: string;
  /** In-app path (starts with "/") or an absolute URL. Used when `rechargeAmount` is not set. */
  ctaHref: string;
  /** When set, the CTA opens the wallet recharge popup prefilled with this amount (₹) instead of navigating. */
  rechargeAmount?: number;
}

export const WALLET_CASHBACK_OFFER: SellerOffer = {
  heading: 'Special Offer for Sellers',
  offer: 'Recharge ₹5,000',
  benefit: 'Get up to ₹10,000 cashback',
  ctaLabel: 'Recharge Now',
  ctaHref: '/user/wallet',
  rechargeAmount: 5000,
};

/** Order-volume cashback campaign. Shown in the dashboard banner (scene 2) only while the campaign is running. */
export interface OrderCashbackOffer {
  title: string;
  periodLabel: string;
  /** Inclusive, local time. */
  startsOn: string;
  endsOn: string;
  tiers: { orders: number; cashback: number }[];
  ctaLabel: string;
  ctaHref: string;
}

export const DEC_ORDER_CASHBACK_OFFER: OrderCashbackOffer = {
  title: 'Ship more, earn more',
  periodLabel: '1 – 31 Dec',
  startsOn: '2026-12-01',
  endsOn: '2026-12-31',
  tiers: [
    { orders: 1000, cashback: 2000 },
    { orders: 2000, cashback: 4000 },
  ],
  ctaLabel: 'Start shipping',
  ctaHref: '/user/add-order',
};

/** True until the end of the campaign's last day (so it can be teased before it starts). */
export const isOfferVisible = (o: OrderCashbackOffer, now = new Date()) => now <= new Date(`${o.endsOn}T23:59:59`);

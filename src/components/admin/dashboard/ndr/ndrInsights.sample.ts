/* ⚠ SAMPLE DATA — NOT REAL. Development builds only (import.meta.env.DEV), shown with a "Sample data" badge,
   while GET /dashboard/getNdrInsights does not exist. Production never imports it. */
import type { NdrInsightsData } from './ndrInsightsData';

const iso = (daysAgo: number) => { const d = new Date(); d.setDate(d.getDate() - daysAgo); return d.toISOString().slice(0, 10); };

export const NDR_INSIGHTS_SAMPLE: NdrInsightsData = {
  daily: [
    { date: iso(0), shipments: 164, open: 18, delivered: 2, rto: 0 },
    { date: iso(1), shipments: 188, open: 11, delivered: 9, rto: 4 },
    { date: iso(2), shipments: 210, open: 6, delivered: 14, rto: 7 },
    { date: iso(3), shipments: 176, open: 3, delivered: 12, rto: 6 },
    { date: iso(4), shipments: 199, open: 2, delivered: 15, rto: 5 },
    { date: iso(5), shipments: 221, open: 1, delivered: 13, rto: 8 },
    { date: iso(6), shipments: 158, open: 0, delivered: 10, rto: 4 },
    { date: iso(7), shipments: 172, open: 0, delivered: 11, rto: 6 },
    { date: iso(8), shipments: 204, open: 0, delivered: 16, rto: 7 },
    { date: iso(9), shipments: 190, open: 0, delivered: 12, rto: 5 },
    { date: iso(10), shipments: 167, open: 0, delivered: 9, rto: 3 },
    { date: iso(11), shipments: 183, open: 0, delivered: 13, rto: 6 },
  ],
  reasons: {
    all: { customer_unavailable: 41, customer_refused: 28, address_issue: 20, invalid_mobile: 12, cod_not_ready: 10, oda_nsz: 6, others: 8 },
    cod: { customer_unavailable: 27, customer_refused: 21, address_issue: 11, invalid_mobile: 7, cod_not_ready: 10, oda_nsz: 4, others: 5 },
    prepaid: { customer_unavailable: 14, customer_refused: 7, address_issue: 9, invalid_mobile: 5, cod_not_ready: 0, oda_nsz: 2, others: 3 },
  },
};

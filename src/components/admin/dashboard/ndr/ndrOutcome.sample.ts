/* ⚠ SAMPLE DATA — NOT REAL. Development builds only (import.meta.env.DEV), shown with a "Sample data" badge,
   while GET /dashboard/getNdrOutcome does not exist. Production never imports it. */
import type { NdrOutcomeData } from './ndrOutcomeData';

export const NDR_OUTCOME_SAMPLE: NdrOutcomeData = {
  outcome: {
    actionTaken: { delivered: 142, rto: 38, open: 24 },
    noAction: { delivered: 61, rto: 97, open: 31 },
  },
  paymentNdr: {
    current: { cod: { ndr: 236, attempted: 1520 }, prepaid: { ndr: 157, attempted: 1890 } },
    previous: { cod: { ndr: 251, attempted: 1440 }, prepaid: { ndr: 162, attempted: 1760 } },
  },
};

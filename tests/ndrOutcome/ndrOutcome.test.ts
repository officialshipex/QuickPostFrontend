/* NDR Outcome + COD vs Prepaid NDR % logic tests. Run: npm run test:ndr-outcome */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, outcomeSummary, outcomeTree, paymentRates, paymentSummary, ratio, type AttemptEvent } from '../../src/components/admin/dashboard/ndr/ndrOutcomeData';

test('Action Taken + No Action = Total NDR; each branch = Delivered + RTO + Open', () => {
  const { total, branches } = outcomeTree({ actionTaken: { delivered: 40, rto: 10, open: 5 }, noAction: { delivered: 20, rto: 30, open: 15 } });
  assert.equal(total, 120);
  assert.equal(branches[0].count + branches[1].count, total);
  for (const b of branches) assert.equal(b.outcomes.reduce((a, o) => a + o.count, 0), b.count);
  assert.equal(Math.round((branches[0].pctOfTotal ?? 0) + (branches[1].pctOfTotal ?? 0)), 100);
});

test('recovery = delivered / (delivered + rto) and summary uses it', () => {
  const { branches } = outcomeTree({ actionTaken: { delivered: 30, rto: 10, open: 99 }, noAction: { delivered: 10, rto: 30, open: 0 } });
  assert.equal(branches[0].recovery, 75);
  assert.equal(branches[1].recovery, 25);
  assert.equal(outcomeSummary(branches), 'Recovery with action 75% vs 25% without.');
});

test('zero divisors give null (shown as "—"), never 0%', () => {
  assert.equal(ratio(0, 0), null);
  const { total, branches } = outcomeTree({ actionTaken: { delivered: 0, rto: 0, open: 3 }, noAction: { delivered: 0, rto: 0, open: 0 } });
  assert.equal(total, 3);
  assert.equal(branches[0].recovery, null);
  assert.equal(branches[1].pctOfTotal, 0);
  assert.equal(branches[1].outcomes[0].pctOfBranch, null);
  assert.equal(outcomeSummary(branches), null);
  const rates = paymentRates({ current: { cod: { ndr: 0, attempted: 0 }, prepaid: { ndr: 2, attempted: 40 } }, previous: { cod: { ndr: 0, attempted: 0 }, prepaid: { ndr: 0, attempted: 0 } } });
  assert.equal(rates[0].current, null);
  assert.equal(rates[1].previous, null);
  assert.equal(rates[1].deltaPts, null);
  assert.equal(paymentSummary(rates), null);
});

test('NDR % per payment mode, change in points, low data flag', () => {
  const rates = paymentRates({
    current: { cod: { ndr: 30, attempted: 200 }, prepaid: { ndr: 5, attempted: 20 } },
    previous: { cod: { ndr: 20, attempted: 200 }, prepaid: { ndr: 2, attempted: 40 } },
  });
  assert.equal(rates[0].current, 15);
  assert.equal(rates[0].deltaPts, 5);
  assert.equal(rates[0].lowData, false);
  assert.equal(rates[1].current, 25);
  assert.equal(rates[1].lowData, true);
  assert.equal(paymentSummary(rates), 'COD NDR is 10.0 points lower than Prepaid.');
});

test('repeated attempts and actions count a shipment once', () => {
  const ev: AttemptEvent[] = [
    { awb: 'A', payment: 'cod', isNdr: true, actionAccepted: false, final: 'open' },
    { awb: 'A', payment: 'cod', isNdr: true, actionAccepted: true, final: 'open' },
    { awb: 'A', payment: 'cod', isNdr: false, actionAccepted: true, final: 'delivered' },
    { awb: 'B', payment: 'cod', isNdr: true, actionAccepted: false, final: 'rto' },
    { awb: 'B', payment: 'cod', isNdr: true, actionAccepted: false, final: 'rto' },
    { awb: 'C', payment: 'prepaid', isNdr: false, actionAccepted: false, final: 'delivered' },
  ];
  const d = aggregate(ev);
  assert.deepEqual(d.outcome.actionTaken, { delivered: 1, rto: 0, open: 0 });
  assert.deepEqual(d.outcome.noAction, { delivered: 0, rto: 1, open: 0 });
  assert.deepEqual(d.paymentNdr.current.cod, { ndr: 2, attempted: 2 });
  assert.deepEqual(d.paymentNdr.current.prepaid, { ndr: 0, attempted: 1 });
  assert.equal(outcomeTree(d.outcome).total, 2);
});

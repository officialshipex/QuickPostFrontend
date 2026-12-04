/* NDR Reasons logic tests. Run: npm run test:ndr-reasons */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRows, changePct, normalize, OTHERS_CODE, pct, recoveryPct, sortReasons, summarize, type NdrReason } from '../../src/components/admin/dashboard/ndr/ndrReasons';

const r = (code: string, count: number, extra: Partial<NdrReason> = {}): NdrReason => ({
  reasonCode: code, label: code, count, previousCount: 0, codValue: 0, recoveredCount: 0, rtoCount: 0, ...extra,
});

test('sorts highest first by count, ties by label', () => {
  const out = sortReasons([r('b', 5), r('a', 5), r('c', 9)], 'count').map(x => x.reasonCode);
  assert.deepEqual(out, ['c', 'a', 'b']);
});

test('sorts by COD value when that metric is selected', () => {
  const out = sortReasons([r('a', 10, { codValue: 100 }), r('b', 1, { codValue: 900 })], 'codValue').map(x => x.reasonCode);
  assert.deepEqual(out, ['b', 'a']);
});

test('groups everything after the top 6 into Others, with children', () => {
  const list = Array.from({ length: 9 }, (_, i) => r(`r${i}`, 100 - i));
  const { rows } = buildRows(list, 'count');
  assert.equal(rows.length, 7);
  const others = rows[6];
  assert.equal(others.reasonCode, OTHERS_CODE);
  assert.equal(others.isOthers, true);
  assert.equal(others.children?.length, 3);
  assert.equal(others.count, 94 + 93 + 92);
});

test('does not create an Others row for a single leftover reason', () => {
  const { rows } = buildRows(Array.from({ length: 7 }, (_, i) => r(`r${i}`, 10 - i)), 'count');
  assert.equal(rows.length, 7);
  assert.ok(rows.every(x => !x.isOthers));
});

test('shares add up to 100 and use the selected metric', () => {
  const { rows, total } = buildRows([r('a', 3, { codValue: 300 }), r('b', 1, { codValue: 100 })], 'codValue');
  assert.equal(total, 400);
  assert.equal(rows[0].share, 75);
  assert.equal(Math.round(rows.reduce((a, x) => a + x.share, 0)), 100);
});

test('pct, recovery and change handle zero divisors', () => {
  assert.equal(pct(5, 0), 0);
  assert.equal(recoveryPct(0, 0), null);
  assert.equal(recoveryPct(3, 1), 75);
  assert.equal(changePct(10, 0), null);
  assert.equal(changePct(15, 10), 50);
});

test('empty and invalid data produce no rows', () => {
  for (const input of [[], null, undefined, [r('a', 0)], [{ ...r('', 5) }]]) {
    const { rows, totalCount } = buildRows(input as NdrReason[], 'count');
    assert.equal(rows.length, 0);
    assert.equal(totalCount, 0);
  }
  assert.equal(summarize([], 0), 'No NDRs in this period.');
});

test('duplicate reason codes are merged', () => {
  const out = normalize([r('a', 2, { rtoCount: 1 }), r('a', 3, { rtoCount: 2 })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].count, 5);
  assert.equal(out[0].rtoCount, 3);
});

test('summary names the top reason in one sentence', () => {
  const { rows, totalCount } = buildRows([r('Customer unavailable', 6), r('Address issue', 4)], 'count');
  assert.equal(summarize(rows, totalCount), '10 NDRs in this period. Most common reason: Customer unavailable (60%).');
});

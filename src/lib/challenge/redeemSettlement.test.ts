import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyRedeemBalance, planRedeemSettlement } from './redeemSettlement';

const start = new Date(2026, 11, 6);
const now = new Date(2026, 11, 12);
const week = {
  startDate: start,
  weekSunday: '2026-12-06',
  budget: 40,
  hourlyRate: 1.5,
  targetHours: 2,
  pocketMoney: 39.2,
  screenTimeMinutes: 480,
  doneSundays: [] as string[],
  now,
};

describe('redeem settlement', () => {
  it('adds the pocket once to cash', () => {
    const plan = planRedeemSettlement(week);
    assert.deepEqual(plan.sundays, ['2026-12-06']);
    assert.equal(plan.added, 39.2);
    const next = applyRedeemBalance('cash', 10, 3, plan.added);
    assert.equal(next.cashBalance, 49.2);
    assert.equal(next.earnsBalance, 3);
  });

  it('adds the pocket once to savings', () => {
    const plan = planRedeemSettlement(week);
    const next = applyRedeemBalance('earn', 10, 3, plan.added);
    assert.equal(next.cashBalance, 10);
    assert.equal(next.earnsBalance, 42.2);
  });

  it('does not add the pocket again for a Sunday that is already done', () => {
    const plan = planRedeemSettlement({ ...week, doneSundays: ['2026-12-06'] });
    assert.deepEqual(plan.sundays, []);
    assert.equal(plan.added, 0);
    const next = applyRedeemBalance('cash', 49.2, 3, plan.added);
    assert.equal(next.cashBalance, 49.2);
    assert.equal(next.earnsBalance, 3);
  });
});

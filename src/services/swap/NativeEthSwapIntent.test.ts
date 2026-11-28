import { describe, it, expect } from 'vitest';
import { createNativeEthSwapPlan, isPlanDeadlineValid, idempotencyKeyForLeg } from './NativeEthSwapIntent';

const ADDR_A = `0x${'1'.repeat(40)}`;
const ADDR_B = `0x${'2'.repeat(40)}`;

function baseParams(overrides: Partial<Parameters<typeof createNativeEthSwapPlan>[0]> = {}) {
  return {
    direction: 'ETH_TO_TOKEN' as const,
    pinnedAddress: ADDR_A,
    tokenSymbol: 'USDC',
    chainId: 1,
    amountIn: '1.0',
    amountOutMinimum: '2500',
    recipient: ADDR_A,
    ...overrides,
  };
}

describe('createNativeEthSwapPlan - recipient must equal the pinned address', () => {
  it('creates a valid plan when recipient equals pinnedAddress', () => {
    const plan = createNativeEthSwapPlan(baseParams());
    expect(plan.recipient).toBe(plan.pinnedAddress);
    expect(plan.planId).toMatch(/^swap-plan-/);
  });

  it('is case-insensitive when comparing recipient to pinnedAddress', () => {
    const plan = createNativeEthSwapPlan(baseParams({ recipient: ADDR_A.toUpperCase() }));
    expect(plan.recipient).toBe(ADDR_A.toUpperCase());
  });

  it('rejects a plan whose recipient differs from the pinned address', () => {
    expect(() => createNativeEthSwapPlan(baseParams({ recipient: ADDR_B }))).toThrow(/recipient must equal/i);
  });
});

describe('createNativeEthSwapPlan - minimum output protection', () => {
  it('rejects a missing amountOutMinimum', () => {
    expect(() => createNativeEthSwapPlan(baseParams({ amountOutMinimum: '' }))).toThrow(/amountOutMinimum/i);
  });

  it('rejects a zero amountOutMinimum', () => {
    expect(() => createNativeEthSwapPlan(baseParams({ amountOutMinimum: '0' }))).toThrow(/amountOutMinimum/i);
  });
});

describe('createNativeEthSwapPlan - deadline', () => {
  it('defaults to roughly 20 minutes from now', () => {
    const before = Math.floor(Date.now() / 1000);
    const plan = createNativeEthSwapPlan(baseParams());
    expect(plan.deadline).toBeGreaterThanOrEqual(before + 1199);
    expect(plan.deadline).toBeLessThanOrEqual(before + 1201);
    expect(isPlanDeadlineValid(plan)).toBe(true);
  });

  it('a plan built with an already-elapsed window is immediately invalid', () => {
    const plan = createNativeEthSwapPlan(baseParams({ deadlineSecondsFromNow: 1 }));
    // Force it into the past without waiting in the test.
    const expired = { ...plan, deadline: Math.floor(Date.now() / 1000) - 10 };
    expect(isPlanDeadlineValid(expired)).toBe(false);
  });
});

describe('idempotencyKeyForLeg', () => {
  it('is deterministic for the same plan and leg index', () => {
    const plan = createNativeEthSwapPlan(baseParams());
    expect(idempotencyKeyForLeg(plan.planId, 0)).toBe(idempotencyKeyForLeg(plan.planId, 0));
  });

  it('differs between legs of the same plan', () => {
    const plan = createNativeEthSwapPlan(baseParams());
    expect(idempotencyKeyForLeg(plan.planId, 0)).not.toBe(idempotencyKeyForLeg(plan.planId, 1));
  });

  it('differs between two different plans', () => {
    const planA = createNativeEthSwapPlan(baseParams());
    const planB = createNativeEthSwapPlan(baseParams());
    expect(idempotencyKeyForLeg(planA.planId, 0)).not.toBe(idempotencyKeyForLeg(planB.planId, 0));
  });
});

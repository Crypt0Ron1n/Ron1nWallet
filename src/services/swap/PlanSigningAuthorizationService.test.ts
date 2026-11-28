import { describe, it, expect, vi, afterEach } from 'vitest';

// expo-local-authentication pulls in react-native (Flow syntax Vite can't
// parse) - mocked at the module level so the test never loads the real
// native module, only this file's own controllable stand-in.
vi.mock('expo-local-authentication', () => ({
  hasHardwareAsync: vi.fn(),
  isEnrolledAsync: vi.fn(),
  authenticateAsync: vi.fn(),
}));

import * as LocalAuthentication from 'expo-local-authentication';
import { PlanSigningAuthorizationService } from './PlanSigningAuthorizationService';
import { createNativeEthSwapPlan } from './NativeEthSwapIntent';
import type { TransactionIntent } from '../transactions/TransactionIntent';
import type { SecurityPolicyResult } from '../SecurityPolicyEngine';

const ADDR = `0x${'1'.repeat(40)}`;
const VALID_DIGEST = `0x${'a'.repeat(64)}`;

function makePlan(overrides: Partial<Parameters<typeof createNativeEthSwapPlan>[0]> = {}) {
  return createNativeEthSwapPlan({
    direction: 'ETH_TO_TOKEN',
    pinnedAddress: ADDR,
    tokenSymbol: 'USDC',
    chainId: 1,
    amountIn: '1.0',
    amountOutMinimum: '2500',
    recipient: ADDR,
    ...overrides,
  });
}

function makeIntent(overrides: Partial<TransactionIntent> = {}): TransactionIntent {
  return {
    intentId: 'intent-1',
    accountId: 'primary',
    asset: { symbol: 'WETH', chain: 'EVM', network: 'ETH', chainId: 1, decimals: 18 },
    from: ADDR,
    to: ADDR,
    amount: '1.0',
    amountUnit: 'TOKEN',
    sendMode: 'EXACT_SEND',
    securityProfile: 'STANDARD',
    createdAt: Date.now(),
    ...overrides,
  };
}

function allowPolicy(overrides: Partial<SecurityPolicyResult> = {}): SecurityPolicyResult {
  return {
    decision: 'ALLOW',
    reasonCodes: [],
    requiresRotation: false,
    requiresMigration: false,
    policyVersion: '1.0.0',
    ...overrides,
  } as SecurityPolicyResult;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PlanSigningAuthorizationService.authorizePlan - one prompt per plan', () => {
  it('succeeds and calls LocalAuthentication exactly once', async () => {
    vi.spyOn(LocalAuthentication, 'hasHardwareAsync').mockResolvedValue(true);
    vi.spyOn(LocalAuthentication, 'isEnrolledAsync').mockResolvedValue(true);
    const authSpy = vi.spyOn(LocalAuthentication, 'authenticateAsync').mockResolvedValue({ success: true } as any);

    const plan = makePlan();
    const result = await PlanSigningAuthorizationService.authorizePlan(plan, 'primary');

    expect(result.authorized).toBe(true);
    expect(authSpy).toHaveBeenCalledTimes(1);
    if (result.authorized) {
      expect(result.authorization.planId).toBe(plan.planId);
    }
  });

  it('fails closed (no fallback) when biometric authentication fails', async () => {
    vi.spyOn(LocalAuthentication, 'hasHardwareAsync').mockResolvedValue(true);
    vi.spyOn(LocalAuthentication, 'isEnrolledAsync').mockResolvedValue(true);
    vi.spyOn(LocalAuthentication, 'authenticateAsync').mockResolvedValue({ success: false } as any);

    const result = await PlanSigningAuthorizationService.authorizePlan(makePlan(), 'primary');
    expect(result.authorized).toBe(false);
  });

  it('fails closed when no hardware is available, without attempting authenticateAsync', async () => {
    vi.spyOn(LocalAuthentication, 'hasHardwareAsync').mockResolvedValue(false);
    const authSpy = vi.spyOn(LocalAuthentication, 'authenticateAsync');

    const result = await PlanSigningAuthorizationService.authorizePlan(makePlan(), 'primary');
    expect(result.authorized).toBe(false);
    expect(authSpy).not.toHaveBeenCalled();
  });
});

describe('PlanSigningAuthorizationService.authorizeLeg - every leg independently validated', () => {
  it('derives a leg SigningAuthorization from a valid plan authorization, no new prompt', () => {
    const plan = makePlan();
    const planAuth = { planId: plan.planId, accountId: 'primary', authorizedAt: Date.now(), authorizationId: 'plan-sign-auth-1' };
    const result = PlanSigningAuthorizationService.authorizeLeg(makeIntent(), allowPolicy(), VALID_DIGEST, planAuth, plan);
    expect(result.authorized).toBe(true);
  });

  it('rejects a leg whose plan authorization is for a different plan', () => {
    const plan = makePlan();
    const otherPlan = makePlan();
    const planAuth = { planId: otherPlan.planId, accountId: 'primary', authorizedAt: Date.now(), authorizationId: 'x' };
    const result = PlanSigningAuthorizationService.authorizeLeg(makeIntent(), allowPolicy(), VALID_DIGEST, planAuth, plan);
    expect(result.authorized).toBe(false);
  });

  it('rejects a leg whose account does not match the plan authorization', () => {
    const plan = makePlan();
    const planAuth = { planId: plan.planId, accountId: 'someone-else', authorizedAt: Date.now(), authorizationId: 'x' };
    const result = PlanSigningAuthorizationService.authorizeLeg(makeIntent({ accountId: 'primary' }), allowPolicy(), VALID_DIGEST, planAuth, plan);
    expect(result.authorized).toBe(false);
  });

  it('rejects an expired plan authorization (older than the shared 5-minute window)', () => {
    const plan = makePlan();
    const planAuth = { planId: plan.planId, accountId: 'primary', authorizedAt: Date.now() - 6 * 60 * 1000, authorizationId: 'x' };
    const result = PlanSigningAuthorizationService.authorizeLeg(makeIntent(), allowPolicy(), VALID_DIGEST, planAuth, plan);
    expect(result.authorized).toBe(false);
  });

  it('rejects when the policy decision is BLOCK', () => {
    const plan = makePlan();
    const planAuth = { planId: plan.planId, accountId: 'primary', authorizedAt: Date.now(), authorizationId: 'x' };
    const result = PlanSigningAuthorizationService.authorizeLeg(makeIntent(), allowPolicy({ decision: 'BLOCK' }), VALID_DIGEST, planAuth, plan);
    expect(result.authorized).toBe(false);
  });

  it('rejects when rotation or migration is required', () => {
    const plan = makePlan();
    const planAuth = { planId: plan.planId, accountId: 'primary', authorizedAt: Date.now(), authorizationId: 'x' };
    const result = PlanSigningAuthorizationService.authorizeLeg(makeIntent(), allowPolicy({ requiresRotation: true }), VALID_DIGEST, planAuth, plan);
    expect(result.authorized).toBe(false);
  });

  it('rejects a malformed transaction digest', () => {
    const plan = makePlan();
    const planAuth = { planId: plan.planId, accountId: 'primary', authorizedAt: Date.now(), authorizationId: 'x' };
    const result = PlanSigningAuthorizationService.authorizeLeg(makeIntent(), allowPolicy(), 'not-a-digest', planAuth, plan);
    expect(result.authorized).toBe(false);
  });
});

// Structural guarantee for "broadcast cannot run without its own prompt":
// BroadcastService.broadcast's signature requires a BroadcastAuthorization
// object as a parameter, which only BroadcastAuthorizationService.authorize
// can produce (and only after its own, separate LocalAuthentication call -
// unchanged by anything in this file). PlanSigningAuthorizationService has
// no method that returns, mimics, or substitutes for a BroadcastAuthorization -
// it is simply not possible to call BroadcastService.broadcast using
// anything produced here. See BroadcastAuthorizationService's own existing
// tests/behavior for broadcast-specific coverage, untouched by this step.

import * as LocalAuthentication from 'expo-local-authentication';
import { validateTransactionIntent, type TransactionIntent } from '../transactions/TransactionIntent';
import type { SecurityPolicyResult } from '../SecurityPolicyEngine';
import type { SigningAuthorization } from '../crypto/types';
import { MAX_AUTHORIZATION_AGE_MS } from '../crypto/BroadcastAuthorizationService';
import { isPlanDeadlineValid, type NativeEthSwapPlan } from './NativeEthSwapIntent';

export type PlanSigningAuthorization = {
  readonly planId: string;
  readonly accountId: string;
  readonly authorizedAt: number;
  readonly authorizationId: string;
};

export type PlanSigningAuthorizationResult =
  | { authorized: true; authorization: PlanSigningAuthorization }
  | { authorized: false; reason: string };

export type LegSigningAuthorizationResult =
  | { authorized: true; authorization: SigningAuthorization }
  | { authorized: false; reason: string };

function createPlanAuthorizationId(): string {
  return `plan-sign-auth-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Native ETH swap support (docs/native-eth-swap-plan.md, S7 /
 * APPROVED DECISIONS). ONE biometric prompt approves signing for every
 * leg of a plan; broadcast keeps its own separate, per-transaction
 * biometric prompt unchanged (BroadcastAuthorizationService, untouched).
 *
 * This does NOT replace SigningAuthorizationService - that class is
 * untouched and still used, unchanged, by Send and the existing
 * ERC-20-to-ERC-20 swap. This is a second, plan-scoped entry point that
 * produces the exact same SigningAuthorization type
 * TransactionSigningService.sign already consumes, so nothing downstream
 * of signing needs to know or care which path produced it - not a
 * parallel signing system, a parallel *authorization* path feeding the
 * same signer.
 */
export class PlanSigningAuthorizationService {
  static async authorizePlan(plan: NativeEthSwapPlan, accountId: string): Promise<PlanSigningAuthorizationResult> {
    if (!isPlanDeadlineValid(plan)) {
      return { authorized: false, reason: 'Plan authorization blocked: this plan has expired.' };
    }

    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) {
      return { authorized: false, reason: 'Plan authorization blocked: device authentication hardware is unavailable.' };
    }

    const enrolled = await LocalAuthentication.isEnrolledAsync();
    if (!enrolled) {
      return { authorized: false, reason: 'Plan authorization blocked: no device authentication method is enrolled.' };
    }

    const auth = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Authorize this swap plan (covers signing for every step)',
      fallbackLabel: 'Use device passcode',
    });

    if (!auth.success) {
      return { authorized: false, reason: 'Plan authorization blocked: device authentication failed.' };
    }

    return {
      authorized: true,
      authorization: {
        planId: plan.planId,
        accountId,
        authorizedAt: Date.now(),
        authorizationId: createPlanAuthorizationId(),
      },
    };
  }

  /**
   * Derives a per-leg SigningAuthorization from an already-approved plan
   * authorization, WITHOUT a new biometric prompt. Every other check
   * SigningAuthorizationService itself performs for a normal, per-leg
   * authorization still runs here, unchanged: intent validity, policy
   * decision, rotation/migration flags, digest format. Each leg is still
   * independently validated and signed - only the biometric prompt is
   * shared across legs, nothing else.
   */
  static authorizeLeg(
    intent: TransactionIntent,
    policy: SecurityPolicyResult,
    transactionDigest: string,
    planAuthorization: PlanSigningAuthorization,
    plan: NativeEthSwapPlan
  ): LegSigningAuthorizationResult {
    const validation = validateTransactionIntent(intent);

    if (!validation.valid) {
      return { authorized: false, reason: 'Signing authorization blocked: transaction intent is invalid' };
    }

    if (policy.decision === 'BLOCK') {
      return { authorized: false, reason: 'Signing authorization blocked by security policy' };
    }

    if (policy.requiresRotation || policy.requiresMigration) {
      return { authorized: false, reason: 'Signing authorization blocked until required rotation/migration is complete' };
    }

    if (!policy.policyVersion.trim()) {
      return { authorized: false, reason: 'Signing authorization blocked: missing policy version' };
    }

    const normalizedDigest = transactionDigest.trim().toLowerCase();

    if (!/^0x[0-9a-f]{64}$/.test(normalizedDigest)) {
      return { authorized: false, reason: 'Signing authorization blocked: missing or invalid transaction digest' };
    }

    if (planAuthorization.planId !== plan.planId) {
      return { authorized: false, reason: 'Signing authorization blocked: plan authorization does not match this plan.' };
    }

    if (planAuthorization.accountId !== intent.accountId) {
      return { authorized: false, reason: 'Signing authorization blocked: plan authorization account mismatch.' };
    }

    if (Date.now() - planAuthorization.authorizedAt > MAX_AUTHORIZATION_AGE_MS) {
      return { authorized: false, reason: 'Signing authorization blocked: plan authorization has expired.' };
    }

    if (!isPlanDeadlineValid(plan)) {
      return { authorized: false, reason: 'Signing authorization blocked: plan deadline has passed.' };
    }

    if (intent.to.toLowerCase() !== plan.recipient.toLowerCase() && intent.from.toLowerCase() !== plan.pinnedAddress.toLowerCase()) {
      // Belt-and-suspenders: the plan model (NativeEthSwapIntent) already
      // enforces recipient === pinnedAddress at creation, and every leg's
      // `from` is set from the same pinned address by construction - this
      // only catches a caller that somehow passed a leg intent built from
      // a different plan/address than the one that was authorized.
      return { authorized: false, reason: 'Signing authorization blocked: this transaction does not match the authorized plan.' };
    }

    return {
      authorized: true,
      authorization: {
        intentId: intent.intentId,
        accountId: intent.accountId,
        policyDecision: policy.decision,
        policyVersion: policy.policyVersion,
        authorizedAt: Date.now(),
        authorizationId: `${planAuthorization.authorizationId}:${intent.intentId}`,
        transactionDigest: normalizedDigest,
      },
    };
  }
}

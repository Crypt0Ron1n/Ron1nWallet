export type NativeEthSwapDirection = 'ETH_TO_TOKEN' | 'TOKEN_TO_ETH';

export type NativeEthSwapPlan = {
  readonly planId: string;
  readonly direction: NativeEthSwapDirection;
  /** Resolved once, at plan-creation time, from the active SPEND identity.
   * Reused verbatim for every leg of this plan - never re-resolved
   * mid-plan (docs/native-eth-swap-plan.md, S8 "address pinning"). */
  readonly pinnedAddress: string;
  readonly tokenSymbol: string;
  readonly chainId: number;
  /** Human-readable amount of the input asset (ETH for ETH_TO_TOKEN, the
   * token for TOKEN_TO_ETH). */
  readonly amountIn: string;
  /** Human-readable minimum acceptable output. Must be > 0 - this plan
   * model refuses to exist without slippage protection; there is no
   * "no minimum" variant. */
  readonly amountOutMinimum: string;
  /** Must equal pinnedAddress - enforced at construction and re-checked at
   * every leg. The output of this swap can never be redirected anywhere
   * else, regardless of what a caller might otherwise pass. */
  readonly recipient: string;
  /** Unix seconds. Must be in the future at construction time; each leg
   * re-validates it's still in the future immediately before signing. */
  readonly deadline: number;
  readonly createdAt: number;
};

export type CreateNativeEthSwapPlanParams = {
  direction: NativeEthSwapDirection;
  pinnedAddress: string;
  tokenSymbol: string;
  chainId: number;
  amountIn: string;
  amountOutMinimum: string;
  recipient: string;
  /** Seconds from now until the deadline. Defaults to 20 minutes, a
   * conventional Uniswap-frontend default - long enough to survive normal
   * confirmation delays, short enough that a stale plan can't be executed
   * much later than the user actually reviewed it. */
  deadlineSecondsFromNow?: number;
};

function isPositiveDecimalString(value: string): boolean {
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value.trim())) return false;
  const [whole, fraction = ''] = value.trim().split('.');
  const significant = `${whole}${fraction}`.replace(/^0+/, '');
  return significant.length > 0;
}

function createPlanId(): string {
  return `swap-plan-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Native ETH swap support (docs/native-eth-swap-plan.md, S4/S8). Fails
 * closed (throws) on any invariant violation - this is the one place a
 * swap plan can be created, and nothing downstream re-derives or loosens
 * any of these checks; they re-validate the SAME values, never different
 * ones.
 */
export function createNativeEthSwapPlan(params: CreateNativeEthSwapPlanParams): NativeEthSwapPlan {
  if (params.recipient.trim().toLowerCase() !== params.pinnedAddress.trim().toLowerCase()) {
    throw new Error('Swap plan blocked: recipient must equal the pinned execution address.');
  }

  if (!isPositiveDecimalString(params.amountIn)) {
    throw new Error('Swap plan blocked: amountIn must be a positive decimal amount.');
  }

  if (!isPositiveDecimalString(params.amountOutMinimum)) {
    throw new Error('Swap plan blocked: amountOutMinimum is required and must be greater than zero.');
  }

  if (!Number.isInteger(params.chainId) || params.chainId <= 0) {
    throw new Error('Swap plan blocked: invalid chain ID.');
  }

  const deadlineSeconds = params.deadlineSecondsFromNow ?? 1200; // 20 minutes
  if (!Number.isInteger(deadlineSeconds) || deadlineSeconds <= 0) {
    throw new Error('Swap plan blocked: invalid deadline window.');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const deadline = nowSeconds + deadlineSeconds;

  return {
    planId: createPlanId(),
    direction: params.direction,
    pinnedAddress: params.pinnedAddress,
    tokenSymbol: params.tokenSymbol,
    chainId: params.chainId,
    amountIn: params.amountIn,
    amountOutMinimum: params.amountOutMinimum,
    recipient: params.recipient,
    deadline,
    createdAt: Date.now(),
  };
}

/** Re-validated immediately before signing each leg, not just at plan
 * creation - a plan sitting unsigned for a while (e.g. backgrounded app)
 * must not be able to sign/broadcast past its own deadline. */
export function isPlanDeadlineValid(plan: NativeEthSwapPlan): boolean {
  return Math.floor(Date.now() / 1000) < plan.deadline;
}

/** One idempotency key per leg, deterministic from the plan ID - never
 * random, so re-deriving it for the "has this leg already been
 * submitted?" check always produces the same key for the same leg of the
 * same plan. */
export function idempotencyKeyForLeg(planId: string, legIndex: number): string {
  return `${planId}:leg${legIndex}`;
}

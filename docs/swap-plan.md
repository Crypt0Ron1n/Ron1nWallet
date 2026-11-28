# Swap MVP — Plan (Step 4, not yet approved for code)

This is the plan only. No Swap code has been written. Per the task's own
Step 4 instruction, this plan needs its own explicit approval before any
implementation begins — separate from the earlier conceptual go-ahead.

## Scope

- **Same-chain EVM swaps only.** No cross-chain swaps, no BTC/LTC/SOL/XRP/XLM/ALGO
  involvement. Only EVM-family assets already in `RON1N_ASSETS`
  (ETH, AVAX, CRO, BERA, BASE, POL, ARB, plus the ERC-20 tokens LINK/USDC/USDG)
  on their own native chain.
- Token-to-token or native-to-token swaps on **one network per swap** — no
  bridging.

## Quotes

- Pulled **on-chain**, from the chosen router's own `Quoter` contract, via
  the existing `ProviderFactory`/`EvmProvider` RPC connection already used
  for gas estimation. No third-party quote API, no new API key, no new
  dependency.
- Router/version to be confirmed with you before coding (not yet decided —
  Uniswap V3 is the most likely default given its `Quoter` contract is
  simple to call read-only, but this is still open).

## Approvals

- ERC-20 approvals are **exact-amount**, never infinite/unlimited —
  approve exactly the amount about to be swapped, each time. This trades a
  small amount of extra gas on repeat swaps for meaningfully lower
  standing risk if the router contract is ever compromised or deprecated.

## Slippage

- Default **0.5%**, shown honestly in the UI and user-adjustable before
  confirming. No "zero slippage" claim anywhere (that claim is explicitly
  false for any real on-chain swap and was already on the restyle task's
  own banned-claims list).

## Security pipeline

Swap must go through the **exact same** gates Send already goes through,
not a parallel or lighter path:
- `TransactionSecurityGateService.evaluate` / `SecurityPolicyEngine` before
  review.
- `ProtectBeforeSendService` (Rotate Before Send) re-checked fresh
  immediately before signing, same as `confirmSendReview`.
- `SigningAuthorizationService.authorize` (biometric, no silent fallback)
  before signing — likely two signed transactions per swap (the `approve`
  call, then the `swap` call), each requiring its own authorization.
- `BroadcastAuthorizationService.authorize` (second biometric prompt,
  `disableDeviceFallback: true`) before each broadcast.
- Same duplicate-submission protections `BroadcastService` already
  provides (`inFlightHashes`, `TransactionLifecycleService` state check) —
  reused as-is, not reimplemented.

## New surface

- New `SwapScreen.tsx`, modeled directly on `SendScreen.tsx`'s existing
  review → confirm → execute structure (not a bottom sheet, to match how
  Send already works as a full screen in this app, not the reference
  mock's sheet pattern).
- New chain-adapter draft kind(s) in `ChainAdapterFactory.ts` for the
  `approve` and `swap` contract calls (encoding only — no new signing
  path, reuses the existing EVM signing flow in `CryptoCore`).
- `SIGNED`/`CHAIN` tabs on Activity and the new explorer-link utility
  need no changes — swap transactions are still EVM transactions with a
  normal hash, so they already display and link correctly once broadcast.

## Explicitly out of scope for this MVP

- Cross-chain/bridge swaps.
- Non-EVM chains.
- Infinite/unlimited approvals.
- Any third-party quote aggregator API or key.
- Changing Send's own pipeline to accommodate Swap — Swap reuses it,
  doesn't modify it.

## Open question before coding

Which router/DEX specifically (Uniswap V3 is the working default above,
but this is the one unresolved decision point from the plan).

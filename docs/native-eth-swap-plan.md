# Native ETH Swap — Plan (Phase 0)

No code changes in this pass. This is the plan only, per Phase 0's own
instruction to stop and wait for approval before Phase 1.

## 1. Gates G1–G8

Re-confirmed against **current** code (not just citing the earlier report,
since Swap code was added after that report was written): all eight still
**PASS**. `SwapScreen.tsx`'s `confirmStep()` calls the same
`SigningAuthorizationService` / `BroadcastAuthorizationService` /
`ProtectBeforeSendService` / `TransactionSecurityGateService` functions as
`SendScreen.tsx`, with no new bypass. Full gate-by-gate evidence is in
`docs/ron1n-session-report.md` and still applies unchanged.

## 2. Existing pipeline map

| Concern | File | Function(s) |
|---|---|---|
| Swap router/quoter calldata | `src/services/providers/EvmProvider.ts` | `encodeExactInputSingle`, `quoteExactInputSingle`, `getErc20Allowance`, `encodeErc20Approve`, `estimateContractCallGas` |
| Swap/approve draft construction | `src/services/chains/ChainAdapterFactory.ts` | `evm.buildDraft` (branches on `intent.metadata.swapAction === 'APPROVE' \| 'SWAP'`) |
| Unsigned transaction prep + digest | `src/services/transactions/TransactionConstructionService.ts` | `TransactionConstructionService.prepare` |
| Policy / capability gate | `src/services/transactions/TransactionSecurityGateService.ts` | `TransactionSecurityGateService.evaluate` → calls `SecurityPolicyEngine.evaluate` (`src/services/SecurityPolicyEngine.ts`) |
| Rotate Before Send | `src/services/security/ProtectBeforeSendService.ts` | `ProtectBeforeSendService.assess(accountId, chain, sourceAddress)` — stateless, address-specific, re-run fresh before every signing step today |
| Biometric: signing | `src/services/crypto/SigningAuthorizationService.ts` | `SigningAuthorizationService.authorize(intent, policy, transactionDigest)` — `LocalAuthentication.authenticateAsync`, fallback allowed (`fallbackLabel`) |
| Biometric: broadcast | `src/services/crypto/BroadcastAuthorizationService.ts` | `BroadcastAuthorizationService.authorize(intent, signed)` — `LocalAuthentication.authenticateAsync` with `disableDeviceFallback: true`, bound to the signed payload's keccak256 hash; `assertValid`/`consume`/`consumedAuthorizationIds` for one-time use |
| Actual signing | `src/services/crypto/TransactionSigningService.ts` → `src/services/crypto/CryptoCore.ts` | `TransactionSigningService.sign`, `CryptoCore.sign*` (mnemonic read from `InternalVaultService.getMnemonic()`, never returned to callers) |
| Transaction intent | `src/services/transactions/TransactionIntent.ts` | `TransactionIntent` type, `validateTransactionIntent`, `createTransactionIntentId` |
| Broadcast + dedup + nonce | `src/services/transactions/BroadcastService.ts` | `BroadcastService.broadcast` — `inFlightHashes` set, `TransactionLifecycleService` state check, nonce read back from the signed raw tx |
| Lifecycle persistence | `src/services/transactions/TransactionLifecycleService.ts` | `.create`, `.transition`, `.get`, `.listAll` |
| Address identity / rotation | `src/services/identity/IdentityRegistryService.ts` | `findActive(accountId, chain, purpose)`, `ShogunIdentityRecord.lifecycle` (`RESERVED\|ACTIVE\|USED\|RETIRED\|FAILED\|ABANDONED`) — rotation = retiring the current `ACTIVE` SPEND identity and activating a new one at a different derivation index; nothing in the swap flow itself triggers this |
| Balance accounting | `src/services/balances/BalanceService.ts` → `src/services/providers/ProviderFactory.ts` → `EvmProvider.getBalance` | `getBalance(symbol, address)` resolves a provider per symbol; **`EvmProvider.getBalance` only ever calls `eth_getBalance` (native ETH)** — it does not read ERC-20 balances today, even for the LINK/USDC/USDG instances that share an `EvmProvider('ETH', 1)`. WETH balance needs a new, separate ERC-20-aware read (see §6). |
| Portfolio total | `src/screens/WalletScreen.tsx` | the `useEffect` computing `totalBalanceUsd` from `balances` (keyed by symbol) × `PriceService.getUsdPrices` |

## 3. Router evaluation: Universal Router vs. SwapRouter02

**Recommendation: keep SwapRouter02.** Do not add Universal Router or Permit2.

Verified live (not from memory), same discipline as the existing
`tokenMetadata.ts`/`swapContracts.ts` entries:

- Universal Router has **shipped multiple versions at different addresses**
  (`UniversalRouterV1` → `0xEf1c6E67703c7BD7107eed8303Fbe6EC2554BF6B`,
  `V2` → `0x66a9893cc07d91d95644aedd05d03f95e1dba8af`, `V2_1_1` →
  `0x4C82D1fBFe28C977cBB58D8C7FF8FCF9F70a2cCA`, `V2_1_2` →
  `0x23617e59A5925b2A4Bf75d73ff6711cD0b29De85`), confirmed against
  Uniswap's own `universal-router` GitHub repo
  (`deploy-addresses/mainnet.json`). SwapRouter02, by contrast, is a single
  immutable address unchanged since deployment.
- Universal Router's command set does include `WRAP_ETH` (`0x0b`) and
  `UNWRAP_WETH` (`0x0c`) (confirmed against `Commands.sol`), so atomic
  wrap+swap+unwrap is possible there — **but its standard ERC-20 token-input
  path requires Permit2**, not a plain `approve`. That means either (a) a
  new Permit2 allowance step plus a second, different approval flow from
  the one this app already has, or (b) EIP-712 typed-data signing for
  per-transaction Permit2 authorizations — a signing primitive that does
  not exist anywhere in `CryptoCore`/`TransactionSigningService` today.
  Adding it would be a new, parallel signing system, which the rules for
  this task explicitly forbid.
- **SwapRouter02 can already do everything this feature needs, with zero
  new contracts.** Verified against `v3-periphery/PeripheryPayments.sol`'s
  `pay()` function: when `token == WETH9 && address(this).balance >= value`,
  the router auto-wraps ETH it was sent as `msg.value` via
  `IWETH9(WETH9).deposit{value: value}()` before continuing — so an
  **ETH → token** swap is just one `payable` call to the router's existing
  `exactInputSingle` (tokenIn = WETH, `value` = the ETH amount), no new
  encoding needed beyond what's already built. For **token → ETH**,
  SwapRouter02 inherits `multicall(bytes[])` plus `unwrapWETH9` from
  `PeripheryPaymentsWithFeeExtended` — bundling `exactInputSingle` (output
  routed to the router itself, not the user) with `unwrapWETH9(amountOutMinimum, userAddress)`
  in one `multicall` transaction. Both calls share the same revert scope,
  so a failed swap leg reverts the unwrap leg too — true atomicity, no new
  router.

**Migration impact: none.** `swapContracts.ts`'s existing `ETH` entry
(router `0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45`, quoter
`0x61fFE014bA17989E743c5F6cB21bF9697530B21e`) stays as-is. The only
addition is the WETH9 address itself, verified against
[weth.io](https://weth.io/) and Etherscan, consistent across both sources:
`0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2`.

## 4. Atomic execution design

- **ETH → token**: one transaction. `exactInputSingle` with
  `tokenIn = WETH9`, `value = amountIn` (wei), `recipient = pinned address`.
  No multicall needed — the router's own `pay()` auto-wrap handles it.
- **Token → ETH**: one transaction, via `multicall([swapCalldata, unwrapCalldata])`.
  - `exactInputSingle` with `tokenIn = token`, `tokenOut = WETH9`,
    `recipient = ROUTER'S OWN ADDRESS` (not the user — the router must hold
    the WETH itself before it can unwrap it).
  - `unwrapWETH9(amountOutMinimum, pinnedAddress)` — unwraps the WETH the
    router just received and sends native ETH to the pinned address,
    reverting the whole `multicall` if the minimum isn't met.
- **Fallback if atomic is not available** (e.g., a future chain whose
  SwapRouter02 deployment is confirmed but whose `multicall`/`unwrapWETH9`
  behavior hasn't been independently re-verified yet): fail closed — do
  not fall back to a two-transaction wrap-then-swap or swap-then-unwrap
  sequence silently. A non-atomic fallback reintroduces exactly the
  "partial state" risk this feature exists to avoid (e.g., WETH stranded
  mid-sequence if the second leg fails). If atomicity can't be verified
  for a chain, Swap simply isn't offered there.

## 5. Trusted WETH configuration per chain

Extend `src/config/swapContracts.ts`'s existing `SwapChainContracts` shape
with a `weth` field, validated together as one unit:

```
ETH: { router, quoter, weth: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', chainId: 1 }
```

Every call site that resolves chain contracts must check **all of**
router + quoter + weth + chainId are present and that the chainId matches
the network state's own reported `chainId` (`networkState.chainId`, from
`NetworkStateService` — already fetched via live `eth_chainId` for every
transaction today). Any mismatch, or a chain with no entry at all, fails
closed with an explicit error — never silently proceeds on a best guess.
This is the same fail-closed convention `getTokenMetadata`/`getSwapContracts`
already use.

## 6. Gas reserve formula

```
gasReserve = estimatedGas × currentFeePerGasWei × safetyMarginBps / 10000
```

- `estimatedGas`: real `eth_estimateGas` against the exact calldata being
  sent (same discipline as `estimateContractCallGas`), never a fixed
  constant.
- `currentFeePerGasWei`: live `eth_gasPrice` (same source `getGasPriceWei`
  already uses).
- `safetyMarginBps`: configurable, default **2000 (20%)** — reusing the
  exact constant already established for `ERC20_GAS_ESTIMATE_BUFFER_BPS`,
  for consistency rather than inventing a second margin convention.

MAX (ETH → token direction) = `nativeBalance − gasReserve`, floored at 0,
never negative. If `nativeBalance <= gasReserve`, MAX is 0 and the swap
action is disabled with an explicit "insufficient balance after gas
reserve" message rather than allowing an input that would fail at
broadcast time.

## 7. Biometric model: change from per-step to per-plan

**Today** (Send and the existing ERC20-to-ERC20 Swap): every single
on-chain transaction requires **two** separate `LocalAuthentication.authenticateAsync`
prompts — one in `SigningAuthorizationService.authorize` (before signing,
device-passcode fallback allowed) and one in `BroadcastAuthorizationService.authorize`
(before broadcast, fallback explicitly disabled). A 2-leg flow (e.g.
approve + swap) is 4 prompts total today.

**Requested model**: one authorization per *approved plan*, with each
underlying transaction still independently constructed, validated, and
signed. Because the atomic design in §4 already collapses native-ETH
swaps to **one on-chain transaction per direction**, this mostly already
holds for *this* feature — the real change is for multi-transaction plans
in general (this swap feature today, and potentially others later).

Design: a new plan-level authorization, bound to the **intent's declared
parameters** (intentId, tokenIn, tokenOut, amountIn, amountOutMinimum,
pinned address, deadline) rather than to a single transaction digest
(which doesn't exist yet at plan-review time, since digests depend on a
nonce that isn't known until each leg is actually constructed). One
`LocalAuthentication.authenticateAsync` call at plan-confirmation time
produces this authorization. Each leg, when it's actually constructed,
must then show (not re-prompt): its own transaction's parameters match
what the plan declared exactly (no leg may differ from what was already
approved), the plan authorization is unexpired (proposed: same 5-minute
window `BroadcastAuthorizationService.MAX_AUTHORIZATION_AGE_MS` already
uses) and un-replayed for *that specific leg* (each leg consumes its own
slot in the plan's authorization, so leg 2 can't be replayed using leg 1's
consumption, but completing leg 1 is what allows leg 2 to proceed without
a second prompt).

**Every current enforcement point this touches:**
1. `SigningAuthorizationService.authorize` — called once per plan instead
   of once per leg; still performs every existing check (intent validity,
   policy decision, rotation/migration flags, hardware/enrollment), just
   produces a plan-scoped authorization instead of a digest-scoped one.
2. `BroadcastAuthorizationService.authorize` — under the current design
   this is a **second** biometric prompt, specifically bound to the signed
   payload's hash as a last-moment check. Collapsing to one-per-plan means
   this prompt goes away for in-plan legs; broadcast-time validation
   becomes purely structural (hash/intent/account match, one-time
   consumption) without its own fresh biometric gate. **This is the single
   most security-relevant tradeoff in this whole feature** — today,
   broadcast authorization is the last human checkpoint before funds
   actually move, deliberately separate from signing and deliberately
   fallback-disabled. Flagging this explicitly for your decision rather
   than treating it as a mechanical change: do you want the plan-level
   authorization to cover broadcast too (as requested), or kept as today's
   separate per-transaction broadcast prompt even under the new model?
3. `ProtectBeforeSendService.assess` — **unchanged in count**: still
   re-checked fresh before every leg (not just once at plan time), since
   it's cheap, stateless, and reading it fresh is what makes §8 (address
   pinning) safe to combine with Rotate Before Send at all.

## 8. Address pinning

One address is resolved via `IdentityRegistryService.findActive('primary', 'EVM', 'SPEND')`
**once**, at plan-creation time, and reused verbatim (`intent.from` and the
unwrap/swap `recipient`) for every leg of that intent — never re-resolved
mid-plan, so a rotation that happens to complete in the background between
legs can't silently redirect a later leg to a different address than the
one the user reviewed.

This does **not** bypass Rotate Before Send: `ProtectBeforeSendService.assess`
is still called fresh before *every* leg, against that same pinned
address. If the pinned address's status changes to require rotation
between legs (e.g., an external event flags it), the next leg blocks
exactly as it would today — pinning only fixes *which* address is in use,
never *whether* that address is still allowed to sign.

## 9. Balance accounting

- WETH needs its own `RON1N_ASSETS` entry (`symbol: 'WETH'`, `category: 'Token'`,
  `family: 'TOKEN'`, `baseChainSymbol: 'ETH'`, `enabledInWallet: false` by
  default) and its own `tokenMetadata.ts` entry (contract = the same
  verified WETH9 address, decimals 18).
- New `EvmProvider` method to read an ERC-20 balance via `balanceOf(address)`
  (today's `EvmProvider.getBalance` only ever does `eth_getBalance`/native
  — confirmed in §2 — so WETH balance needs this new read, not a reuse of
  the native path).
- Portfolio total: ETH's native balance and WETH's token balance are
  **two separate line items**, summed once each into `totalBalanceUsd` —
  never merged into a single "ETH-equivalent" figure, so nothing is
  double-counted. The WETH row itself is hidden from the asset list
  whenever its balance is zero (per this task's own framing: "WETH is
  internal and shown only when the wallet holds a nonzero WETH balance").

## 10. Stranded WETH recovery

Because the atomic design in §4 keeps unwrap bundled with the swap, WETH
should only ever appear in a user's wallet if: a prior swap used a
different (non-Ron1n) client that left WETH unswept, or the user received
WETH directly in a transfer. Recovery flow: detect nonzero WETH balance →
show the WETH row → offer a one-step "Unwrap to ETH" action that goes
through the exact same `TransactionSecurityGateService` → `ProtectBeforeSendService`
→ sign → broadcast pipeline as any other outbound transaction (calling
`unwrapWETH9` directly, standalone, not part of a swap intent).

## 11. Idempotency and transaction states

- `TransactionIntent` gains an explicit `idempotencyKey` (derived
  deterministically from intentId + leg index, e.g. `${intentId}:0`,
  `${intentId}:1`), checked against `TransactionLifecycleService` before
  constructing a leg — if a lifecycle record already exists for that key
  in a non-terminal or `CONFIRMED` state, the leg is not re-submitted
  (mirrors `BroadcastService.broadcast`'s existing hash-based dedup, which
  already covers *signed* duplicates — this adds a *pre-signing* check so
  a duplicate isn't even constructed/signed twice).
- States, reusing `TransactionLifecycleService`'s existing vocabulary
  exactly (no new state machine): `CREATED → SIGNED → BROADCASTING →
  BROADCAST_ACCEPTED → PENDING → CONFIRMED | FAILED`, plus the existing
  `UNKNOWN`/`RECONCILE_REQUIRED` buckets for a replaced/dropped
  transaction, surfaced through the existing Activity "SIGNED" tab and its
  `RECONCILE` button — no new UI surface needed for this part.
- Replaced transactions (new nonce, same slot): handled the same way the
  existing nonce-gap caveat (G7) already does — querying `pending` nonce
  state fresh surfaces this naturally; no special-casing added.

## 12. Test plan

Unit (Phase 1, step 2 specifically calls these out):
- Gas reserve: low balance, high fee, zero balance.
- Idempotency key collision (same key, second attempt blocked).
- MAX calculation floors at 0, never negative.

Mainnet-fork integration (Phase 1 final testing, per the task's own
TESTING section): ETH→token success, token→ETH success with ETH landing
at the pinned address, forced mid-multicall revert leaves no partial
state, stranded-WETH unwrap, address constant across all steps, biometric
enforced, MAX leaves reserve intact, replayed intent ID blocked, portfolio
counts ETH and WETH once each.

## 13. New dependencies

**None required.** Everything above uses `ethers` (already a dependency)
for ABI encoding/decoding and ordinary `eth_call`/`eth_estimateGas`/`eth_sendRawTransaction`
JSON-RPC, exactly like the existing EvmProvider methods.

## 14. Feature flag

Swap (both the existing ERC20-to-ERC20 version and this native-ETH
extension) should sit behind a single flag, off by default, checked once
at the two call sites that currently enable it unconditionally
(`WalletScreen.tsx`'s and `SyndicateScreen.tsx`'s SWAP quick actions) and
once more as a defense-in-depth check inside `SwapScreen.tsx` itself.
Proposed: a simple local flag (`FeatureFlags.ts`, `SWAP_ENABLED = false`),
no remote-config dependency, consistent with "no new dependencies."

---

**Stopping here per Phase 0's instruction.** Waiting for explicit approval
of this plan — in particular your decision on §7's broadcast-authorization
question — before any Phase 1 code.

# Send / Receive Code-Path Verification (Step 2)

Code-path check only — no device run, no logic changes. Scope: the live
Send flow (`SendScreen.tsx`) and Receive flow (`ReceiveModal.tsx` /
`ReceiveIdentityService.ts`), as they exist in the current working tree.

## 1. Send flow, function by function

`SendScreen.tsx` does **not** go through `OutboundSecurityOrchestrator` /
`UnifiedOutboundSendService` (two classes whose own comments describe them
as "the single application-facing outbound execution boundary" /
"universal outbound security boundary"). Instead, `SendScreen.tsx` calls
the same lower-level services directly, in an equivalent order. Noting
this as a drift/duplication finding below (not a security failure — the
actual gates all fire correctly in the path that is live).

**Review stage** — `SendScreen.tsx: openReview()` (line 180):
1. `TransactionSecurityGateService.evaluate(...)` (line 190) — builds the
   `TransactionIntent`, runs `validateTransactionIntent`, calls
   `ProviderFactory.getProvider(...).getStatus()`, then
   `SecurityPolicyEngine.evaluate(intent, null, capabilities)`. Returns
   `canProceedToReview = validation.valid && policy.decision !== 'BLOCK'`.
2. Fee estimation (ERC-20 gas estimate or native `provider.estimateFee`),
   display-only.
3. `TransactionConstructionService.prepare(gate.intent)` (line 260) —
   resolves network state (`NetworkStateService.resolve`), gets the chain
   adapter (`ChainAdapterFactory.get`), validates the recipient address,
   builds the **unsigned** draft, and computes `transactionDigest`. Throws
   if `draft.signable !== false` (a hard assertion against ever producing
   a signable artifact here).
4. Stores `policyResult`, `transactionIntent`, `transactionConstruction`,
   `transactionDigest` in screen state; opens the review sheet.

**Confirm stage** — `SendScreen.tsx: confirmSendReview()` (line 407):
1. Blocks if no fee quote, not acknowledged, or `policyResult.decision === 'BLOCK'`.
2. Re-asserts `ProtectBeforeSendService.assess(...)` **fresh** (not reusing
   stale UI state) and blocks on `REQUIRED` / `UNREGISTERED` / `BLOCKED`
   status or `policyResult.requiresRotation` / `requiresMigration` (line
   444-462).
3. Blocks if `protection.status === 'BLOCKED'` again explicitly (line 464).
4. Blocks unless `asset.symbol === 'ETH' && chain === 'EVM'` (line 474) —
   every other asset gets an explicit "Signing Not Enabled" alert and
   returns before touching `executeFinalSend`.
5. Blocks unless `protection.sourceIdentity.purpose === 'SPEND'` (line 483).
6. Calls `executeFinalSend(intent, construction, policy, sourceIdentity.index)`.

**Execution** — `SendScreen.tsx: executeFinalSend()` (line 286):
1. `SigningAuthorizationService.authorize(intent, policy, digest)` (line
   292) — re-validates the intent, re-checks `policy.decision !== 'BLOCK'`
   and no rotation/migration required, checks `LocalAuthentication.hasHardwareAsync()`
   and `.isEnrolledAsync()`, then `LocalAuthentication.authenticateAsync(...)`.
   Returns `authorized:false` (with a reason, no exception swallowed) on
   any failure. If not authorized: logs a `SEND_BLOCKED` activity entry,
   alerts the user, and **returns** — `TransactionSigningService.sign` is
   never called on this path.
2. `TransactionSigningService.sign(...)` (line 309) → delegates to
   `CryptoCore`, which re-derives the EVM private key from the vault
   mnemonic in-memory, signs, and returns only the raw signed transaction
   (never the private key) to the caller.
3. `BroadcastAuthorizationService.authorize(intent, signed)` (line 326) —
   a **second**, independent biometric prompt
   (`disableDeviceFallback: true` — no passcode fallback here, unlike
   signing) bound to the actual signed-transaction hash. Not authorized →
   logs `SEND_BLOCKED`, alerts, **returns** — `BroadcastService.broadcast`
   is never called on this path.
4. `BroadcastService.broadcast(intent, signed, authorization)` (line 341)
   → see Gate section below for its own internal checks.

## 2. Receive flow, function by function

`ReceiveModal.tsx` is opened from `WalletScreen.openReceive()`, which
calls `ReceiveIdentityService.getOrCreateIngressIdentity('primary', chain, 0)`
(or reads the active EVM SPEND identity instead, if one exists — see
`WalletScreen.tsx: openReceive`).

`ReceiveIdentityService.getOrCreateIngressIdentity()`:
1. Validates `accountId` and `index`.
2. `getPublicAddress(chain, index)` — a `switch` over `SupportedChain`
   that calls the corresponding `WalletService.get<Chain>Wallet(index)`,
   the same derivation function used everywhere else addresses are shown
   in the app (not a separately computed or hardcoded value). The
   `default` branch `throw`s `Unsupported receive chain` — fails closed.
3. Looks up/records an `INGRESS` identity in `IdentityRegistryService`
   (public metadata only: address, chain, purpose, lifecycle — no secret
   material ever touches this registry, per its own module comment).
4. Returns `{ identity, address }` to the modal for display/copy/QR.

## 3. Findings required by Step 2's own checklist

| Requirement | Result |
|---|---|
| Biometric authorization runs before signing on every send path, no silent fallback | **Confirmed.** Two independent `LocalAuthentication.authenticateAsync` calls (signing + broadcast), each fails closed with an explicit reason and an early `return` — no code path reaches `TransactionSigningService.sign` or `BroadcastService.broadcast` without its preceding authorization succeeding. |
| Receive address shown matches the vault's derived address for the selected network | **Confirmed.** `ReceiveIdentityService` derives the address via the same `WalletService.get<Chain>Wallet` functions used elsewhere, not a separate/hardcoded path. |
| Unsupported networks fail closed on send | **Confirmed.** `confirmSendReview` explicitly gates on `asset.symbol === 'ETH' && chain === 'EVM'`; every other asset is blocked with an explicit alert before any signing call. `getPublicAddress`'s `default: throw` does the same for receive. |

**No failures found in this pass.** One non-failure drift note: `SendScreen.tsx`
does not use `OutboundSecurityOrchestrator` / `UnifiedOutboundSendService`
despite their own comments describing them as the universal/single
boundary for outbound sends — it reimplements the same sequence inline.
Not fixed here per Step 2's "report failures, don't fix logic" instruction,
and this is not itself a safety failure since the inline sequence is
correct — but it's a real maintenance/drift risk (two places that must be
kept in sync) worth a follow-up ticket.

## 4. Device checklist (for you to run, not run here)

- [ ] A full testnet send, end to end
- [ ] A receive from a second wallet, confirming the address and balance update
- [ ] A rejected biometric prompt (should block cleanly with no partial state)
- [ ] A send attempt on an unsupported network/asset (should fail closed with the "Signing Not Enabled" message)

# Ron1n Wallet — Session Report

## Commits made, by step

Nothing was pushed. All commits are local on `main`.

| Commit | Step | What |
|---|---|---|
| `ea0a394` | (prior work, committed this session) | Merge Syndicate/Shogun/Security into one bottom tab bar; fixes the AssetProtection navigation bug |
| `a20a49e` | (prior work, committed this session) | Home restyle matching the sapphire reference |
| `9769f6e` | (prior work, committed this session) | Activity: archive instead of delete, block-explorer links |
| `777809b` | Step 2 | Send/Receive code-path verification (`docs/send-receive-check.md`) |
| `6a6fc0e` | Step 3 + Step 4 (plan) | Gate results G1-G8 (all pass), `docs/swap-plan.md`, this report |
| `dfa1e68` | Step 4 (build, approved) | Swap MVP — ERC-20-to-ERC-20 via Uniswap V3; also fixes a nav regression (`navigate('Shogun', {...})`) found in `SyndicateScreen.tsx` while touching the file |

Step 0 (baseline) and Step 3 (gates) produced no code changes beyond this report, so no separate commit for either — their findings are documented here. Step 1
("price-sheet rules R6-R27") was confirmed not applicable to this repo
and skipped, per your answer. Step 4 (Swap) plan doc below is uncommitted
pending your approval — will commit once you confirm.

## R6–R27 status

**Not applicable.** "Price-sheet rules R6-R27" is terminology from a
different project (vanguard-drawing-intelligence, a quoting/estimation
tool) and doesn't correspond to anything in Ron1nWallet. Confirmed with
you before starting; skipped as agreed.

## Send/Receive findings

Full detail in `docs/send-receive-check.md`. Summary: no failures found.

- Biometric authorization runs before both signing and broadcast, on every
  path, with no silent fallback — confirmed in code (`SigningAuthorizationService`,
  `BroadcastAuthorizationService`).
- The receive address shown is derived through the same `WalletService`
  functions used everywhere else in the app, not a separate/hardcoded path.
- Unsupported networks/assets fail closed on both send (`confirmSendReview`
  gates on `ETH`+`EVM` only) and receive (`ReceiveIdentityService`'s
  `default: throw`).
- One non-failure drift noted: `SendScreen.tsx` bypasses
  `OutboundSecurityOrchestrator`/`UnifiedOutboundSendService` (described in
  their own comments as the single outbound execution boundary) and
  reimplements an equivalent sequence inline. Not a safety failure — the
  actual gates all fire correctly in the live path — but worth a follow-up
  to de-duplicate.
- Device checklist (testnet send, receive from a second wallet, rejected
  biometric, unsupported-network send) is listed in that doc for you to run.

## Gate results G1–G8

| Gate | Result | Evidence |
|---|---|---|
| G1. No send path reaches signing without biometric authorization | **PASS** | `SigningAuthorizationService.authorize` fails closed (no hardware / not enrolled / auth failed all return `authorized:false`); `executeFinalSend` returns immediately on `!authorized`, never calling `TransactionSigningService.sign`. |
| G2. SecurityPolicyEngine runs before signing on every send path | **PASS** | `TransactionSecurityGateService.evaluate` calls `SecurityPolicyEngine.evaluate` during review; `confirmSendReview` re-checks `policyResult.decision === 'BLOCK'` again before calling `executeFinalSend`. |
| G3. Rotate Before Send runs before signing on every send path | **PASS** | `confirmSendReview` calls `ProtectBeforeSendService.assess` fresh (not cached UI state) and blocks on `REQUIRED`/`UNREGISTERED`/`BLOCKED`/`requiresRotation`/`requiresMigration` before `executeFinalSend`. |
| G4. Unsupported chains fail closed | **PASS** | Send: `confirmSendReview` only allows `ETH`+`EVM` through; everything else gets an explicit block + alert. Receive: `ReceiveIdentityService.getPublicAddress`'s `default` branch throws. |
| G5. Private keys and mnemonics never appear in UI state, logs, analytics, or storage outside the vault | **PASS, with a caveat on method** | Grepped every `console.log/warn/error/debug` call in the codebase for proximity to secret-related terms: only two hits — one in `CryptoCore.ts` that logs transaction-type metadata only (no key material), one in `RecoveryRevealScreen.tsx` that logs a generic error string, not the mnemonic. No analytics/crash-reporting SDK exists in `package.json` at all, so there's no sink for G5 to leak into even in principle. This was a targeted grep-based audit, not a manual line-by-line review of every file — flagging the method so "PASS" isn't read as more exhaustive than it is. |
| G6. Duplicate submission is blocked for the same transaction intent | **PASS, with a minor gap noted** | `BroadcastService.broadcast` has three independent layers: an in-memory `inFlightHashes` set, a `TransactionLifecycleService` state check (blocks re-broadcast if already `CONFIRMED`/`BROADCAST_ACCEPTED`/`PENDING`), and `BroadcastAuthorizationService`'s one-time-use `consumedAuthorizationIds`. Gap: the "BIOMETRIC CONFIRM" button has no busy/in-flight disabled state tied to execution (only to `acknowledged`/policy block), so a fast double-tap could fire two concurrent `confirmSendReview` calls. In practice this would produce two identical signed transactions (deterministic signing of the same inputs) with the identical hash, which the three layers above would still correctly dedupe at broadcast time — so no actual double-spend path was found, but adding a busy-state guard would close the gap at the UI layer too, not just the broadcast layer. |
| G7. ETH nonce handling is correct for sequential and failed sends | **PASS, with one inherent caveat** | Nonce is fetched via `eth_getTransactionCount(address, 'pending')` fresh on each construction (correctly accounts for pending mempool transactions for sequential sends), and the broadcast layer reads the nonce back out of the already-signed raw transaction rather than trusting a separately-plumbed value. Caveat: if a pending transaction later fails/drops *after* a subsequent transaction has already been constructed with `pending_nonce + 1`, a nonce gap can stall the later one until it's manually resolved — this is an inherent property of the "always query pending" strategy common across most wallets, not a bug introduced here. |
| G8. No address or IP is sent to analytics or crash reporting | **PASS** | No analytics or crash-reporting SDK (Sentry, Crashlytics, Bugsnag, Mixpanel, Amplitude, etc.) appears anywhere in `package.json`'s dependencies. Nothing to send through. |

**All eight gates pass.** No FAILs, no UNVERIFIEDs.

## Label drift (reported, not fixed)

`docs/ron1n-label-inventory.md` is explicitly titled "before the restyle"
and was never meant to track post-restyle/post-nav-merge state, but since
Step 0 asked for a diff against it specifically, here's what no longer
matches, left unedited per instruction:

- **Outer shell tabs section** (Syndicate/Shogun/Security as a separate
  top bar) — no longer accurate. Those three now live in the single
  bottom tab bar alongside Wallet/Send/Activity/Settings.
- **Inner bottom tab dock "visible routes" list** (Wallet/Send/Activity/Settings,
  4 items) — no longer accurate. The bar now shows 6: Syndicate, Wallet,
  Send, Activity, Settings, Security.
- **Header right-side controls** (refresh + settings icon buttons) — no
  longer accurate. The header now has no right-side controls at all; both
  were relocated (refresh to the new controls row, settings is reachable
  via its own bottom-bar tab which already existed).
- **Privacy/mode row section** (its own banner with an eye-icon toggle) —
  no longer accurate. The toggle was relocated into a new compact controls
  row near the bottom of the screen; the banner's text content survives as
  a caption in that row, not as its own section.

Everything else in the inventory (quick actions, hero balance/body copy,
asset list fields, sync status card, security strip, Syndicate's 4h-only
timeframe) still matches current code exactly.

## Swap status: **built (ERC-20-to-ERC-20 MVP), not yet tested on-chain**

All eight gates passed; you approved `docs/swap-plan.md` as written. Built
exactly to that plan, with one further scope reduction made during
implementation: **ERC-20-to-ERC-20 only** (LINK/USDC/USDG on Ethereum
mainnet) — native ETH as swap input/output needs WETH wrap/unwrap handling
that wasn't designed in the plan, so it's excluded rather than guessed at.
Router/quoter addresses and ABI struct shapes were verified live against
Uniswap's own documentation and GitHub source (not from memory), matching
the trust-boundary standard this repo already uses for ERC-20 token
metadata. Routes through the identical Send security pipeline: policy
gate, Rotate Before Send, two independent biometric authorizations
(sign + broadcast) per on-chain step. Approve and Swap are always two
separate, individually-confirmed transactions — never auto-chained.

`tsc --noEmit` is clean and a live device reload shows the JS bundle
loading with no runtime errors. **No actual swap has been executed
end-to-end** — no testnet/mainnet funds were available in this
environment to exercise it. This is new, fund-moving contract-interaction
code; a real on-chain test (ideally testnet first) is strongly recommended
before relying on it.

A nav regression was also found and fixed while touching this code:
`SyndicateScreen.tsx`'s `openSend`/`openWallet`/`openAssetProtection`
still used pre-merge nested-navigator syntax that silently stopped
resolving after the Syndicate/Shogun/Security bar merge — these are now
flat route names, consistent with the rest of the app post-merge.

## Remaining items, priority order

1. **Exercise Swap on-chain** (testnet first) — approve, then swap,
   confirming both authorization prompts and the resulting token balances.
   Nothing here has moved real funds yet.
2. **De-duplicate the Send execution path** — either make `SendScreen.tsx`
   call `OutboundSecurityOrchestrator`/`UnifiedOutboundSendService`
   directly, or remove/relabel those classes if they're genuinely meant to
   be superseded by the inline version. Low urgency (no safety gap), but
   two parallel copies of security-critical sequencing is a real drift risk.
3. **Confirm devices checklist in `docs/send-receive-check.md`** — testnet
   send, receive from a second wallet, rejected biometric, unsupported-network
   send. Needs a physical device/you, not something I can run from here.
4. **Optional hardening**: add a busy/in-flight disabled state to the
   Send confirm button (closes the G6 UI-layer gap noted above, even
   though the broadcast-layer dedupe already prevents real double-spend).
5. **Native ETH swap support** — deferred; needs WETH wrap/unwrap design
   before it can be added safely.
5. Refresh `docs/ron1n-label-inventory.md` itself (or retire it) once the
   nav/restyle state is considered final, so it stops reading as a stale
   "before" snapshot being diffed against indefinitely.

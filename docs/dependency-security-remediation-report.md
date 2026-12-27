# RON1N — Priority 0 Dependency Security Remediation: Consolidated Report

Date: 2026-12-27. Branch: `security/dependency-remediation`, based on
`main` at `6732e4a` (confirmed baseline commit, `npm ci` / `tsc` / 68/68
Vitest / CI all green per task baseline).

## Vulnerability counts

| | Critical | High | Moderate | Low | Total |
|---|---|---|---|---|---|
| **Before** (`npm audit --omit=dev`) | 5 | 18 | 21 | 8 | **52** |
| **After** (compatible remediation only) | 1 | 7 | 13 | 7 | **28** |
| **Resolved** | 4 | 11 | 8 | 1 | **24** |

24 of 52 advisories resolved using only semver-compatible, non-breaking
updates (`npm audit fix`, **no** `--force`). `package.json` has a **zero
diff** — every fix landed as a transitive version bump already permitted
by the existing declared ranges; nothing in the direct dependency list
changed.

## What was updated (Phase 2)

Applied via `npm audit fix` (reviewed first via `--dry-run`, confirmed no
forbidden package was touched before applying for real):

- **bitcoinjs-lib** 7.0.1 → 7.0.5 (+ its own transitive `bip174`,
  `varuint-bitcoin`, `uint8array-tools` patch bumps) — resolves the
  critical bitcoinjs-lib advisory.
- **ethers** 6.16.0 → 6.18.0 — resolves the moderate ethers advisory.
- **@solana/web3.js** 1.98.4 → 1.99.0 (+ `@solana/codecs-*` 2.3.0 →
  5.5.1) — a compatible patch *within* the 1.x line, explicitly **not**
  the forbidden 3.2.1 major jump.
- **react-native-qrcode-svg** 6.3.21 → 6.3.60 — a forward patch, not the
  downgrade-to-6.1.0 the advisory metadata suggested.
- **protobufjs** (the `@grpc/proto-loader`-nested copy only) 7.5.6 →
  7.6.6; **not** the Hedera-nested instance (see Phase 3 below).
- **expo** 54.0.34 → 54.0.38, plus matching patch bumps across
  `@expo/cli`, `@expo/config-plugins`, `@react-navigation/core`,
  `@react-navigation/routers`, and the full `@babel/*` toolchain.
- **tar** 7.5.13 → 7.5.24, **ws** (7 nested instances) → latest patch
  each, **@xmldom/xmldom**, **js-yaml**, **undici**, **terser**,
  **shell-quote**, **cross-spawn**, **compression**, **valibot**,
  **node-forge**, **semver** (6 nested instances), **brace-expansion**
  (6 nested instances), **xcode**, **@adraffy/ens-normalize** — all
  transitive build-tooling or supporting-library patch bumps.

Every one of these was reviewed in the `--dry-run` output before being
applied for real; none required `isSemVerMajor: true` except where noted
below as explicitly withheld.

## What was explicitly withheld, and why (Phase 3)

Full detail in `docs/dependency-security-remediation-phase3.md`. Summary:

- **`@hashgraph/sdk`: not downgraded to 2.72.0.** The only "fix" npm's
  advisory metadata lists for protobufjs/`@grpc/grpc-js`/Hedera's own
  `@ethersproject/*`/`elliptic` is a downgrade from the installed 2.81.0
  — rejected per explicit instruction. **Actual exposure is effectively
  zero**: `@hashgraph/sdk` is imported only by
  `src/services/crypto/HederaOfflineSigner.ts`, which nothing else in
  the codebase imports, so Metro's import-graph bundler never includes
  it or its vulnerable dependency chain in the JS that actually ships to
  the Android device. This accounts for the remaining 1 critical
  (protobufjs), 2 of 7 high (`@grpc/grpc-js`, `@hashgraph/sdk`), and all
  7 low advisories.
- **`@solana/web3.js`: not upgraded to 3.2.1.** That is a major-version
  rewrite ("web3.js v2") with a different API surface; doing it safely
  needs its own dedicated adapter-layer review of address derivation and
  transaction serialization, not a dependency-patch pass. The compatible
  1.98.4 → 1.99.0 bump that *was* applied is a different, smaller change
  and does not touch this concern. Solana's `jayson`/`stream-json`/`uuid`
  chain remains open and *is* reachable at runtime (balance/activity
  reads), but `ChainMigrationCapabilityRegistry` still blocks Solana
  `migrationExecution`/`broadcast`, so no outbound transaction can be
  broadcast through this path regardless.
- **`react-native-svg` / `react-native-qrcode-svg`: no downgrade
  applied.** Both advisories' only listed "fix" is a version *below* the
  vulnerable range's floor (10.0.0 and 6.1.0 respectively) — i.e., older
  than what's installed, not a patch. No forward-compatible release
  exists yet for either advisory. `react-native-svg`'s flagged code path
  (CSS-selector SVG parsing) ships in the bundle but is never invoked
  with untrusted input — RON1N only renders its own locally-authored SVG
  primitives.
- **`expo` package's own moderate advisory** is entirely an aggregation
  of three build-tool-only advisories (`@expo/cli`, `@expo/fingerprint`,
  `@expo/metro-config` — none of which run on-device). Its only listed
  fix is `expo@58.1.5`, a four-major-version jump from the installed 54
  line that would require its own React Native version bump and native
  module compatibility pass. Explicitly out of scope for a dependency
  remediation pass.

## Android runtime exposure classification

Traced every remaining advisory to its actual dependent via `npm ls`:

| Classification | Packages | Basis |
|---|---|---|
| **Zero runtime exposure** (unreachable dead code) | protobufjs (Hedera instance), @grpc/grpc-js, @hashgraph/sdk, 7× @ethersproject/*, elliptic | `HederaOfflineSigner.ts` has zero importers anywhere in `src/` |
| **Zero runtime exposure** (build-tool only) | tar, glob, minimatch, image-size, postcss, @expo/cli, @expo/fingerprint, @expo/metro-config | All trace to Expo CLI / Metro bundler / babel-jest / test-exclude — dev-machine build tooling, never bundled into the shipped APK |
| **Real but gated** | @solana/web3.js, jayson, stream-json, uuid | Reachable (Solana reads), but broadcast is already blocked by existing chain-capability gating, unrelated to this remediation |
| **Real, narrow surface** | css-select, css-what, domutils, react-native-svg, react-native-qrcode-svg | Shipped in the bundle (active chart/QR UI); vulnerable code path (untrusted SVG/CSS parsing) is never exercised by RON1N's own locally-authored SVG usage |

Of the 28 remaining advisories, **10 have zero presence in the shipped
Android app at all**, and the rest are either already behind an existing
broadcast gate or a narrow, non-exercised code path.

## Regression validation (Phase 4)

All re-run after Phase 2's changes, against the updated lockfile:

- `npm ci` — reproducible, 1080 packages, zero resolution errors.
- `npx tsc --noEmit` — clean.
- `npm test` (vitest) — **68/68 passing**, 10 test files (including
  `IdentityRegistryService.test.ts` and `RecipientSimilarityService.test.ts`).
- Standalone regression suites (compiled + executed via `tsc` + `node`,
  matching the CI workflow's own method):
  - Chart math (sparkline + candlestick): **PASS**
  - ERC20 offline signing validation: **PASS (24/24)**
  - Native chain construction (ETH, AVAX, CRO, BERA, BASE, POL, ARB,
    BTC, LTC, SOL, XRP, XLM, ALGO — deterministic public test fixtures):
    **PASS (65/65)**
  - Offline funding arithmetic: **PASS (10/10)**
  - Shadow address lifecycle: **PASS**
  - Two newer suites (`BroadcastRecoveryService.selfTest.ts`,
    `TransactionLifecycleService.selfTest.ts`) compile cleanly against
    the updated dependency tree but cannot execute outside the React
    Native runtime (they import `AsyncStorage`/`expo-modules-core`) —
    same pre-existing environment limitation as other app-level
    diagnostic services, not a regression; not wired into CI either.
- Re-ran `npm audit --omit=dev` after all changes to confirm the 52→28
  count above.

## Android verification (Phase 5)

- Rebuilt via `npx expo run:android` against the updated dependency
  tree. `BUILD SUCCESSFUL in 6m 18s` (229 tasks executed, 245 from
  cache). Installed over the existing app (no uninstall, no data clear).
- Confirmed via `adb`/`dumpsys`/`logcat`: app foreground
  (`com.ron1nsyndicate.wallet/.MainActivity`), single clean
  `ReactNativeJS: Running "main"` startup log, no `FATAL EXCEPTION`.
- Confirmed via a `uiautomator` text dump (screenshots are blocked by
  the wallet's own `expo-screen-capture` protection, by design) that
  existing wallet data survived the rebuild untouched: real balances
  ($1,604.20 total, live BTC/LTC/ETH prices), the user's existing
  Privacy Mode setting ("Public-chain sync is enabled"), full
  navigation (Syndicate/Wallet/Send/Receive/Swap/Security/Protection),
  and the RON1N Noir redesign styling/copy all rendering exactly as
  before this remediation pass.
- **Biometric authorization**: the underlying code
  (`SigningAuthorizationService`, `BroadcastAuthorizationService`,
  `expo-local-authentication`) was not touched by any dependency change
  in this pass — none of the applied bumps touch that module. Actually
  triggering and watching the Face ID/fingerprint prompt itself requires
  your own hands-on interaction on the physical device (I can confirm
  code paths and process health, not a live biometric prompt from here)
  — recommend a quick manual Send-review walkthrough to confirm the
  prompt still appears correctly.

## Remaining production-release blockers (unrelated to this remediation, unchanged by it)

Per `ChainMigrationCapabilityRegistry` and `Ron1nGoLiveGateService`
(both already existing, not modified this session): ERC-20 token
execution and BTC/LTC/SOL/XRP/XLM/ALGO migration/broadcast remain
intentionally `BLOCKED`/`PARTIAL` pending their own independent
validation — this dependency remediation pass does not change any of
that gating, and nothing here constitutes authorization to enable any
currently-disabled broadcast capability.

## What's left open for a future, separately-scoped pass

1. Hedera SDK upgrade (once/if HBAR is ever wired into the live
   pipeline) to pick up an upstream protobufjs/grpc-js fix — not urgent
   today given zero runtime exposure.
2. Solana web3.js v2 (3.x) migration — needs its own derivation/signing
   compatibility review before ever being attempted.
3. Upstream fix tracking for react-native-svg and react-native-qrcode-svg
   (no patched release exists yet within their current majors).
4. Expo SDK 54→58 major upgrade — large, separate undertaking, not part
   of a dependency-security pass.
5. `npm audit fix --force` was never run and is not recommended without
   the above being resolved individually first.

## Commits on this branch

See branch `security/dependency-remediation` history for the grouped
commits (lockfile remediation, Phase 3 investigation doc, this report).
Nothing on `main` was touched; this branch has not been merged.

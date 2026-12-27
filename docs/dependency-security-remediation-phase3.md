# Phase 3 — Blockchain SDK compatibility investigation

Date: 2026-12-27. Branch: `security/dependency-remediation`. These are
investigation findings per the task's explicit instruction to investigate
these SDK relationships *separately* rather than auto-apply any fix —
nothing in this section was changed; it documents why each remaining
advisory needs its own dedicated migration work, not a quick dependency
bump.

## Hedera SDK ↔ protobufjs / @grpc/grpc-js

- `@hashgraph/sdk@2.81.0` depends on `@hiero-ledger/proto` (aliased
  `@hashgraph/proto@2.26.0-beta.3`), which declares a peer requirement on
  `protobufjs@7.5.4`. npm's own resolver hoists a single
  `node_modules/protobufjs@8.0.0` to the root and marks it
  `invalid: "7.5.4"` — **this peer conflict already existed before any
  remediation work this session**; it is not something introduced by
  `npm audit fix`. `npm audit fix` (non-force) correctly found no
  compatible bump path and left it untouched.
- Confirmed by `npm audit fix --dry-run` producing zero further changes
  after the Phase 2 pass, and by direct inspection of
  `package-lock.json`: the only protobufjs instance `npm audit fix`
  could safely advance was `@grpc/proto-loader`'s own nested copy
  (7.5.6 → 7.6.6), which is a **different** protobufjs than the one the
  critical advisory still flags.
- **Actual exposure**: `@hashgraph/sdk` is imported in exactly one file
  in this codebase — `src/services/crypto/HederaOfflineSigner.ts` — and
  nothing else in `src/` imports that file (`grep -rl HederaOfflineSigner
  src` returns only itself). HBAR/Hedera is also absent from
  `ChainMigrationCapabilityRegistry` and `assetCatalog.ts` entirely. This
  means Metro's import-graph-based bundler never pulls `@hashgraph/sdk`
  or any of its vulnerable transitive dependencies (protobufjs,
  `@grpc/grpc-js`, the seven low-severity `@ethersproject/*` packages,
  `elliptic`) into the JS bundle that actually runs on the Android
  device. The critical/high/low advisories tied to Hedera are real in
  `node_modules` but have **no runtime presence in the shipped app**
  today.
- Per explicit instruction, Hedera was **not** downgraded to 2.72.0 (the
  only version npm's advisory metadata lists as "fixed," and in fact a
  downgrade from the installed 2.81.0). A real fix requires either an
  upstream Hedera SDK release that updates its own protobufjs/grpc-js
  pins, or a deliberate, separately-reviewed migration once Hedera
  signing is actually wired into the broadcast pipeline — not before.

## Solana web3.js ↔ jayson dependency chain

- `@solana/web3.js@1.99.0` (bumped from 1.98.4 this session, a compatible
  patch within the 1.x line — **not** the forbidden 3.2.1 major jump)
  depends on `jayson@4.3.0` for its JSON-RPC HTTP client, which in turn
  pulls in the vulnerable `stream-json` and an old `uuid@8.3.2`.
- **Actual exposure**: unlike Hedera, Solana *is* reachable at runtime —
  `WalletService.getSolanaWallet()` / balance and activity sync go
  through `@solana/web3.js`'s `Connection`, so this dependency chain is
  genuinely bundled and executable on-device. `ChainMigrationCapabilityRegistry`
  still gates Solana's `migrationExecution`/`broadcast` to `false`
  (PARTIAL, not READY), so no outbound Solana transaction can actually be
  broadcast through this path regardless of the dependency's state - but
  balance/activity reads are live.
- Per explicit instruction, **not** upgraded to the suggested
  `@solana/web3.js@3.2.1` — that is a major-version jump with a
  substantially different API surface (the "web3.js v2" rewrite) that
  would require its own dedicated adapter-layer review to confirm
  address derivation, transaction serialization, and offline-signing
  compatibility are preserved before ever touching it. This needs a
  separate task of its own, not a dependency-patch pass.

## Ethereum ethers ↔ WebSocket dependencies

- `ethers@6.16.0` → `6.18.0` was applied (compatible patch within the
  6.x line, resolves the moderate ethers advisory). No `ws`/WebSocket
  advisory traces back to `ethers` itself in this tree — the various
  `ws` advisories fixed in Phase 2 trace to `@react-navigation`,
  `react-native`'s dev middleware, `react-devtools-core`, and
  `@xrplf/isomorphic` (XRP), not to ethers. No further action needed
  here; re-run `npm ls ws` after any future dependency change to confirm
  this stays true.

## Bitcoin / Litecoin (bitcoinjs-lib)

- `bitcoinjs-lib@7.0.1` → `7.0.5` applied (patch within 7.x, resolves
  the critical bitcoinjs-lib advisory). Its own transitive deps
  (`bip174`, `varuint-bitcoin`, `uint8array-tools`) were bumped to their
  matching compatible patch versions in the same pass. This is a direct,
  actively-used dependency (BTC/LTC address derivation and transaction
  construction) — re-ran the full offline chain-construction self-test
  (65/65 checks, covering BTC and LTC fixtures) after this bump with no
  regressions.

## Remaining advisories confirmed as build-tooling only (zero Android runtime exposure)

Traced via `npm ls <package>` to their actual dependents:

| Package | Dependency chain | Exposure |
|---|---|---|
| `tar` | `expo` → `@expo/cli` | Expo CLI's own prebuild/packaging tool; never bundled into app JS |
| `glob`, `minimatch` | `expo-updates`, `@expo/cli`, `@expo/config-plugins`, `@expo/fingerprint`, `@react-native/codegen`, `babel-jest`/`test-exclude` | Build-time codegen/config/test tooling only |
| `image-size` | `@expo/metro` → `metro` (bundler internals) | Metro's own build-time image-dimension sniffing |
| `postcss` | `@expo/metro-config` (web/CSS build pipeline), `vitest` → `vite` | Build/test tooling; this RN Android app ships no CSS |
| `@expo/cli`, `@expo/fingerprint`, `@expo/metro-config` | Direct Expo CLI/build tooling | Never bundled; these are what makes `expo` itself show as vulnerable (aggregated, see below) |

`expo`'s own moderate advisory is **entirely an aggregation** of the
three build-tool advisories above (`via: ["@expo/cli", "@expo/fingerprint",
"@expo/metro-config"]`) — it is not a vulnerability in the `expo`
package's own runtime code. The suggested fix is `expo@58.1.5`, a
**four-major-version jump** (54→58) that would require its own
React Native version bump and a full native-module compatibility pass.
Not attempted here — this is exactly the kind of large migration that
needs dedicated review, not a dependency-patch pass.

## Remaining advisory with real (if narrow) runtime reachability

- `css-select`/`css-what`/`domutils` ship as part of `react-native-svg@15.12.1`'s
  own runtime (its CSS-selector-based SVG style resolution), and
  react-native-svg is actively used for the chart/candlestick components
  and QR code rendering. The vulnerable code path is CSS-selector parsing
  of SVG markup; RON1N only renders its own locally-authored SVG
  primitives (Rect/Line/Path/Circle driven by React props) and never
  parses attacker-supplied SVG/CSS content, so the vulnerable function is
  bundled but not reachable with untrusted input in this app's actual
  usage. The advisory's only listed fix (`react-native-svg@10.0.0`) is a
  **downgrade** from the installed 15.12.1 and was correctly rejected —
  no forward-compatible patched release exists yet for this advisory
  within the current major version.
- `react-native-qrcode-svg`'s advisory range (`>=6.1.1`) covers the
  entire current major line including the just-applied 6.3.60; its only
  listed "fix" (`6.1.0`) is likewise a downgrade below the vulnerable
  range's floor, not a real patch. Same situation as react-native-svg —
  no upstream fix exists yet.

## Summary

Nothing in this phase changed any dependency — Phase 2 already applied
every compatible bump available. This phase exists to document, with
evidence, which of the 28 remaining advisories are real (Solana's
jayson chain, the narrow react-native-svg CSS-selector surface) versus
build-tooling noise with zero Android runtime exposure (tar, glob,
minimatch, image-size, postcss, the three `@expo/*` CLI packages) versus
genuinely unreachable dead code (the entire Hedera/protobufjs/grpc-js
chain, since `HederaOfflineSigner.ts` has zero importers). See the
consolidated report for the full count reconciliation.

## Addendum (2026-12-27) — Solana read-path reassessed with evidence

Per the explicit instruction to "reassess Solana read-path exposure
independently of broadcast restrictions": `SolanaProvider.ts` (the
actual balance/activity read path wired into `ProviderFactory`) makes
live reads via plain `fetch()` POSTing raw JSON-RPC bodies directly to
a Solana RPC endpoint — it does **not** instantiate `@solana/web3.js`'s
`Connection` class at all. The same pattern holds for every other live
read provider (`XrpProvider`, `StellarProvider`, `AlgorandProvider`,
`UtxoProvider` for BTC/LTC) — all use plain `fetch()` against each
chain's own public REST/RPC API, never a heavy SDK client.

`@solana/web3.js` is only imported (via `import * as SolanaWeb3`) in
`ChainAdapterFactory.ts` and `SolanaOfflineSigner.ts`, for offline
transaction construction/signing (`Keypair`, `PublicKey`,
`SystemProgram`, `Transaction`) — never for `Connection`/RPC.

**Revised finding**: the vulnerable `jayson`/`stream-json`/old-`uuid`
chain ships in the Android bundle (Metro bundles the whole
`@solana/web3.js` module graph once any part of it is imported — it
does not tree-shake unused classes out of third-party packages), but
is **never actually invoked at runtime** by any code path in this app
today, the same dormant-dead-code category as the Hedera chain,
reached via an unused class rather than an unused file. This is a
stronger statement than the original report's "real but gated" — it is
reachable in the bundle but not executed, independent of and in
addition to the existing broadcast gating.

This also confirms every live chain read (SOL, XRP, XLM, ALGO, BTC/LTC)
shares the same single-hardcoded-RPC-endpoint-via-fetch pattern with no
failover — see the RPC failover work in the Phase 2 high-priority track
of the critical/high completion sprint for the fix.

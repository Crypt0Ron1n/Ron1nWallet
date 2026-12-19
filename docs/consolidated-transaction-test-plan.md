# Consolidated transaction acceptance
Status: prepared, not executed on-chain. No production broadcast flags changed.
Run Validate RON1N in GitHub Actions first. A passing offline suite is not a production release approval.

Updated 2026-12-19 after the main synchronization/merge (local native ETH
swap work + 42 remote commits reconciled, see
`docs/native-eth-swap-report.md` and git history around commit `972cf78`
onward). `ChainMigrationCapabilityRegistry` (`src/services/migration/`)
is the authoritative, current source of per-chain execution gating -
cross-check it before treating any row below as stale.

| Assets | Offline suite | Remaining execution gate |
|---|---|---|
| ETH | Native construction, ERC20-adjacent swap suite | Device regression of previously working native-transfer path (ETH itself: verified on physical device, see §14 restrictions - no real broadcast performed by Claude) |
| ETH ⇄ WETH (Swap screen) | Swap intent/slippage/gas-reserve/WETH-balance/WETH-recovery unit suite (vitest) | No on-chain swap executed. Mainnet-fork testing not runnable in this environment (no Hardhat/Foundry/archive RPC) |
| AVAX CRO BERA BASE POL ARB | Native construction | RPC chain identity, fee funding, signing, rotation and reconciliation |
| LINK USDC USDG | ERC20 signing vectors | Trusted contract verification, token balance, native gas, nonzero funded transfer, migration policy |
| BTC LTC | Native construction | Confirmed UTXOs, dust/change, actual signed vsize, signing and reconciliation |
| SOL | Native construction | Derivation interoperability, blockhash expiry, signing and confirmation |
| XRP | Native construction | Address checksum, destination tag, reserve, sequence, signing and validated ledger |
| XLM | Native construction | Address checksum, memo, reserve, sequence, signing and ledger result |
| ALGO | Native construction | Address checksum, minimum balance, genesis identity, round validity, signing and confirmation |

## Single device session
1. Build and install development app; use disposable test wallets only. Never fund deterministic fixture keys.
2. Verify receive address against independent wallet derivation and correct network.
3. Verify balances and fee quote; insufficient funds must fail closed.
4. Exercise STANDARD, PROTECTED and MAXIMUM policy decisions; do not bypass required rotation.
5. Verify exact recipient, amount, network, fee and memo/tag where required.
6. Cancel biometric signing and broadcast independently; neither cancellation may transmit.
7. Only after chain-specific signing and broadcast implementation is reviewed, use supported testnet or explicitly authorized minimal funded transaction.
8. Verify transaction hash, explorer receipt, balance change and persisted audit record.
9. Simulate timeout, restart and reconciliation; never automatically rebroadcast uncertain transactions.
10. Record pass/fail and evidence per asset. Enable production capabilities only after independent review.

Current offline coverage (re-run and confirmed passing locally on
2026-12-19, and in CI on commit `972cf78` and every commit after):
65 native chain-construction checks (13 chain fixtures × draft/partial
network-state/unavailable/zero-amount/invalid-recipient, covering
ETH, AVAX, CRO, BERA, BASE, POL, ARB, BTC, LTC, SOL, XRP, XLM, ALGO),
24 ERC20 signing vectors (LINK/USDC/USDG × 8 checks each), 10 offline
funding-arithmetic checks, the Shadow address lifecycle self-test, the
sparkline/candlestick chart regression suite, and a separate 54-test
vitest suite (`npm test`) covering the native ETH swap config, gas
reserve, slippage, WETH balance/recovery, swap-intent, and plan-signing
authorization logic. These are authored tests, not recorded on-chain
passes. Non-EVM signing and migration implementation remain incomplete;
this document does not authorize enabling them. HBAR and other
unregistered assets are outside this matrix.

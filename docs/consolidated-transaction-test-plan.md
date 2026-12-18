# Consolidated transaction acceptance
Status: prepared, not executed. No production broadcast flags changed.
Run Validate RON1N in GitHub Actions first. A passing offline suite is not a production release approval.

| Assets | Offline suite | Remaining execution gate |
|---|---|---|
| ETH | Native construction | Device regression of previously working path |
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

Current offline coverage: 26 native construction checks and 24 ERC20 signing checks, plus chart regression suites. These are authored tests, not recorded passes. Non-EVM signing and migration implementation remain incomplete; this document does not authorize enabling them. HBAR and other unregistered assets are outside this matrix.

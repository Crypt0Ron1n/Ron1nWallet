# RON1N privacy architecture

Status: proposed architecture, not production certification.

## Boundaries
Shogun owns local keys and signing. Shadow manages public address metadata locally. Sentinel evaluates risk and authorization. Syndicate uses independent optional social identities; no wallet address, balance, derivation reference or recovery data may be exported to social services automatically.

## Address lifecycle
Reserve, activate and retire addresses without transferring assets. Retired addresses remain monitored and recoverable. Persist registry updates atomically in authenticated encrypted local storage. Bind records to vault identity, network and existing derivation references. Never silently alter legacy derivation paths. Validate addresses with chain-specific canonicalization. Serialize concurrent rotation requests. A rotation requiring asset migration is a separate reviewed and authenticated transaction.

## Privacy limitations
Transparent-chain transfers remain public. Fresh addresses do not guarantee unlinkability. RPC operators can correlate requests. Display concealment is not blockchain privacy. ERC-5564/6538 require compatible senders, audited cryptography, scanning, fee funding and recovery tests. Monero and Zcash require independent protocol engines and audits. Do not advertise quantum-proof signatures.

## Social
Start with external community links and explicit user-initiated sharing. No mandatory registration, wallet-address telemetry, automatic social association or social access to signing. Verify official URLs before publishing. WalletConnect requires separate permission and transaction review.

## Release gates
1. Reconcile lockfile and pass compilation and existing offline tests.
2. Verify registry encryption, atomicity, recovery, duplicate handling and retired address monitoring.
3. Verify native and token signing through existing authorization gates.
4. Validate stealth receiving and recovery using public test fixtures.
5. Independently audit Monero and Zcash integrations before enabling real funds.
6. Validate device lifecycle, screenshot protection and accessibility.
7. Keep unsupported broadcast capabilities disabled.

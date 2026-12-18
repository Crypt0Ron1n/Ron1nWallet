import { Buffer } from 'buffer';
import { ethers } from 'ethers';
import * as bitcoin from 'bitcoinjs-lib';
import { Keypair } from '@solana/web3.js';
import { Keypair as StellarKeypair } from '@stellar/stellar-base';
import algosdk from 'algosdk';
import { ChainAdapterFactory } from './ChainAdapterFactory';
import { litecoinNetwork } from '../crypto/litecoinNetwork';
import type { TransactionIntent } from '../transactions/TransactionIntent';
import type { NetworkState } from '../network/types';

export class ChainConstructionSelfTestService {
  static async run() {
    const checks: Array<{name: string; passed: boolean; detail: string}> = [];
    const evmFrom = '0x0000000000000000000000000000000000000001';
    const evmTo = '0x0000000000000000000000000000000000000002';
    const fixtures: Array<{symbol: string; chain: NetworkState['chain']; decimals: number; from: string; to: string; state: Partial<NetworkState>}> = [];
    for (const [symbol, chainId] of [['ETH', 1], ['AVAX', 43114], ['CRO', 25], ['BERA', 80094], ['BASE', 8453], ['POL', 137], ['ARB', 42161]] as const) {
      fixtures.push({symbol, chain: 'EVM', decimals: 18, from: evmFrom, to: evmTo, state: {chainId, nonce: 0, gasPriceBaseUnits: '1000000000'}});
    }
    for (const chain of ['BITCOIN', 'LITECOIN'] as const) {
      const network = chain === 'BITCOIN' ? bitcoin.networks.bitcoin : litecoinNetwork;
      const from = bitcoin.payments.p2wpkh({hash: new Uint8Array(20).fill(1), network}).address!;
      const to = bitcoin.payments.p2wpkh({hash: new Uint8Array(20).fill(2), network}).address!;
      fixtures.push({symbol: chain === 'BITCOIN' ? 'BTC' : 'LTC', chain, decimals: 8, from, to,
        state: {feePerByteBaseUnits: '2', utxos: [{txid: 'ab'.repeat(32), vout: 0, valueBaseUnits: '200000000', statusConfirmed: true}]}});
    }
    fixtures.push({symbol: 'SOL', chain: 'SOLANA', decimals: 9,
      from: Keypair.fromSeed(new Uint8Array(32).fill(1)).publicKey.toBase58(),
      to: Keypair.fromSeed(new Uint8Array(32).fill(2)).publicKey.toBase58(),
      state: {latestBlockhash: '11111111111111111111111111111111', lastValidBlockHeight: 100, feeLamports: '5000'}});
    fixtures.push({symbol: 'XRP', chain: 'XRP', decimals: 6,
      from: 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh', to: 'rPEPPER7kfTD9w2To4CQk6UCfuHM9c6GDY',
      state: {sequence: 1, ledgerIndex: 100, baseFeeBaseUnits: '12'}});
    fixtures.push({symbol: 'XLM', chain: 'STELLAR', decimals: 7,
      from: StellarKeypair.fromRawEd25519Seed(Buffer.from(new Uint8Array(32).fill(1))).publicKey(),
      to: StellarKeypair.fromRawEd25519Seed(Buffer.from(new Uint8Array(32).fill(2))).publicKey(),
      state: {sequence: 1, baseFeeBaseUnits: '100', networkPassphrase: 'Test SDF Network ; September 2015'}});
    fixtures.push({symbol: 'ALGO', chain: 'ALGORAND', decimals: 6,
      from: algosdk.encodeAddress(new Uint8Array(32).fill(1)),
      to: algosdk.encodeAddress(new Uint8Array(32).fill(2)),
      state: {feeBaseUnits: '1000', firstValidRound: 1, lastValidRound: 100, genesisHash: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', genesisId: 'test-fixture'}});
    for (const f of fixtures) {
      const intent: TransactionIntent = {intentId: 'fixture-' + f.symbol, accountId: 'test',
        asset: {symbol: f.symbol, chain: f.chain, network: f.symbol, decimals: f.decimals, chainId: f.state.chainId},
        from: f.from, to: f.to, amount: '1', amountUnit: 'NATIVE', sendMode: 'EXACT_SEND',
        securityProfile: 'STANDARD', createdAt: 1};
      const networkState: NetworkState = {chain: f.chain, network: f.symbol, status: 'READY', fetchedAt: 1, warnings: [], ...f.state};
      const adapter = ChainAdapterFactory.get(f.chain);
      try {
        const draft = await adapter.buildDraft({intent, networkState});
        checks.push({name: f.symbol + '_DRAFT', passed: draft.signable === false && draft.amountBaseUnits === ethers.parseUnits('1', f.decimals).toString() && draft.to === f.to && draft.chain === f.chain,
          detail: 'Unsigned draft preserves exact amount, recipient and chain.'});
      } catch { checks.push({name: f.symbol + '_DRAFT', passed: false, detail: 'Fixture construction failed.'}); }
      for (const [label, invalidState] of [['PARTIAL', {...networkState, status: 'PARTIAL' as const}], ['UNAVAILABLE', {...networkState, status: 'UNAVAILABLE' as const}]] as const) {
        let blocked = false;
        try { await adapter.buildDraft({intent, networkState: invalidState}); } catch { blocked = true; }
        checks.push({name: f.symbol + '_' + label, passed: blocked, detail: 'Incomplete network state must fail closed.'});
      }
      let zeroRejected = false;
      try { await adapter.buildDraft({intent: {...intent, amount: '0'}, networkState}); } catch { zeroRejected = true; }
      checks.push({name: f.symbol + '_ZERO_AMOUNT', passed: zeroRejected, detail: 'Zero amount must fail construction.'});
      let rejected = false;
      try { await adapter.buildDraft({intent: {...intent, to: 'invalid-address'}, networkState}); } catch { rejected = true; }
      checks.push({name: f.symbol + '_INVALID_RECIPIENT', passed: rejected, detail: 'Invalid recipient must fail construction.'});
    }
    return {passed: checks.every(c => c.passed), checks};
  }
}

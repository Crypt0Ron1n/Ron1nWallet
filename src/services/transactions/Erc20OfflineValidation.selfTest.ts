import { ethers } from 'ethers';
import { getTokenMetadata } from '../../config/tokenMetadata';
import { EvmTransactionValidationService } from '../crypto/EvmTransactionValidationService';
import type { SigningEnvelope } from '../crypto/types';

export class Erc20OfflineValidationSelfTestService {
  static async run() {
    const checks: Array<{ name: string; passed: boolean; detail: string }> = [];
    // Public deterministic test key. Never fund or use this address in production.
    const wallet = new ethers.Wallet('0x' + '01'.repeat(32));
    const recipient = '0x0000000000000000000000000000000000000002';
    const other = '0x0000000000000000000000000000000000000003';
    const abi = new ethers.Interface(['function transfer(address,uint256)']);
    for (const symbol of ['LINK', 'USDC', 'USDG']) {
      const metadata = getTokenMetadata(symbol);
      if (!metadata) throw new Error('Missing metadata: ' + symbol);
      const amount = ethers.parseUnits('1.25', metadata.decimals);
      const data = abi.encodeFunctionData('transfer', [recipient, amount]);
      const tx = { type: 0, chainId: 1, nonce: 7, gasLimit: 65000n,
        gasPrice: 1000000000n, to: metadata.tokenContract, value: 0n, data };
      const envelope: SigningEnvelope = {
        intent: {
          intentId: 'offline-' + symbol, accountId: 'test',
          asset: { symbol, chain: 'EVM', network: 'ETH', chainId: 1,
            decimals: metadata.decimals, tokenContract: metadata.tokenContract },
          from: wallet.address, to: recipient, amount: '1.25', amountUnit: 'TOKEN',
          sendMode: 'EXACT_SEND', securityProfile: 'STANDARD', createdAt: 0,
        },
        draft: {
          draftVersion: '1.1.0', kind: 'EVM_ERC20_TRANSFER', chain: 'EVM',
          asset: symbol, accountId: 'test', intentId: 'offline-' + symbol,
          from: wallet.address, to: recipient, amount: '1.25', amountUnit: 'TOKEN',
          amountBaseUnits: amount.toString(), network: 'ETH', chainId: 1,
          payload: { ...tx, type: 'legacy', gasLimit: tx.gasLimit.toString(),
            gasPrice: tx.gasPrice.toString(), value: '0',
            tokenContract: metadata.tokenContract, tokenAmountBaseUnits: amount.toString(), recipient },
          signable: false,
        },
        networkState: { chain: 'EVM', network: 'ETH', status: 'READY',
          fetchedAt: 0, chainId: 1, nonce: 7, gasPriceBaseUnits: '1000000000', warnings: [] },
        transactionDigest: ethers.id('offline-' + symbol),
      };
      const raw = await wallet.signTransaction(tx);
      const parsed = EvmTransactionValidationService.validateLegacySignedTransaction(raw, envelope);
      checks.push({ name: symbol + '_VALID_NONZERO', passed: parsed.from === wallet.address,
        detail: 'Valid nonzero transfer recovers expected signer.' });
      const variants: Array<[string, ethers.TransactionRequest]> = [
        ['CONTRACT', { ...tx, to: other }],
        ['RECIPIENT', { ...tx, data: abi.encodeFunctionData('transfer', [other, amount]) }],
        ['AMOUNT', { ...tx, data: abi.encodeFunctionData('transfer', [recipient, amount + 1n]) }],
        ['CHAIN', { ...tx, chainId: 137 }],
        ['NONCE', { ...tx, nonce: 8 }],
        ['GAS', { ...tx, gasLimit: 66000n }],
        ['VALUE', { ...tx, value: 1n }],
      ];
      for (const [name, variant] of variants) {
        const signed = await wallet.signTransaction(variant);
        let rejected = false;
        try { EvmTransactionValidationService.validateLegacySignedTransaction(signed, envelope); }
        catch { rejected = true; }
        checks.push({ name: symbol + '_REJECT_' + name, passed: rejected,
          detail: 'Signed mutation must be rejected against original envelope.' });
      }
    }
    return { passed: checks.every(c => c.passed), checks };
  }
}

import { getTokenMetadata } from '../../config/tokenMetadata';
import { createTransactionIntentId, type TransactionIntent } from '../transactions/TransactionIntent';

/**
 * Native ETH swap support (docs/native-eth-swap-plan.md, S10). Builds the
 * standalone intent for recovering WETH sitting in the user's own wallet
 * (received directly, or left over from a non-Ron1n swap client) back
 * into native ETH. Goes through the exact same pipeline as any other
 * outbound transaction - TransactionSecurityGateService,
 * ProtectBeforeSendService, SigningAuthorizationService,
 * BroadcastAuthorizationService, BroadcastService - this module only
 * builds the intent; it does not sign or broadcast anything itself.
 *
 * Deliberately standalone, not a step of a swap plan: WethRecoveryService
 * calls WETH9's own withdraw() directly (see EvmProvider.encodeWethWithdraw),
 * distinct from the router-level unwrapWETH9 a swap leg uses.
 */
export class WethRecoveryService {
  static buildRecoveryIntent(accountId: string, address: string, amount: string): TransactionIntent {
    const metadata = getTokenMetadata('WETH');

    if (!metadata) {
      throw new Error('WETH recovery blocked: no trusted token metadata is registered for WETH.');
    }

    if (!amount.trim() || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount.trim()) || Number(amount) <= 0) {
      throw new Error('WETH recovery blocked: amount must be a positive decimal.');
    }

    return {
      intentId: createTransactionIntentId(),
      accountId,
      asset: {
        symbol: 'WETH',
        chain: 'EVM',
        network: metadata.network,
        decimals: metadata.decimals,
        tokenContract: metadata.tokenContract,
      },
      from: address,
      // Target is the WETH contract itself, not a recipient address -
      // withdraw() always pays msg.sender, so `to` here is purely the
      // call target ChainAdapterFactory's WETH_WITHDRAW branch validates
      // against intent.asset.tokenContract.
      to: metadata.tokenContract,
      amount: amount.trim(),
      amountUnit: 'TOKEN',
      sendMode: 'EXACT_SEND',
      securityProfile: 'STANDARD',
      createdAt: Date.now(),
      metadata: { swapAction: 'WETH_WITHDRAW' },
    };
  }
}

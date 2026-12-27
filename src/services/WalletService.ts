import { generateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { CryptoCore } from './crypto/CryptoCore';
import type { PublicAddressResult } from './crypto/types';

export type Ron1nEvmNetwork = {
  symbol: string;
  name: string;
  address: string;
  chainId: number;
};

// Every symbol below shares the single EVM address/identity - rotating that
// address protects all of them at once. Kept as a plain constant (not
// derived from getEvmNetworks, which needs an address) so callers that only
// need "is this symbol part of the EVM family" don't need one.
export const EVM_FAMILY_SYMBOLS = ['ETH', 'AVAX', 'CRO', 'BERA', 'BASE', 'POL', 'ARB'] as const;

export class WalletService {
  static createMnemonic(): string {
    return generateMnemonic(wordlist, 256);
  }

  static async getEthereumWallet(index: number = 0): Promise<PublicAddressResult> {
    return CryptoCore.getPublicAddress('EVM', { index });
  }

  static async getBitcoinWallet(index: number = 0): Promise<PublicAddressResult> {
    return CryptoCore.getPublicAddress('BITCOIN', { index });
  }

  static async getLitecoinWallet(index: number = 0): Promise<PublicAddressResult> {
    return CryptoCore.getPublicAddress('LITECOIN', { index });
  }

  static async getSolanaWallet(index: number = 0): Promise<PublicAddressResult> {
    return CryptoCore.getPublicAddress('SOLANA', { index });
  }

  static async getXrpWallet(index: number = 0): Promise<PublicAddressResult> {
    return CryptoCore.getPublicAddress('XRP', { index });
  }

  static async getStellarWallet(index: number = 0): Promise<PublicAddressResult> {
    return CryptoCore.getPublicAddress('STELLAR', { index });
  }

  static async getAlgorandWallet(index: number = 0): Promise<PublicAddressResult> {
    return CryptoCore.getPublicAddress('ALGORAND', { index });
  }

  static getEvmNetworks(ethAddress: string): Ron1nEvmNetwork[] {
    const names: Record<(typeof EVM_FAMILY_SYMBOLS)[number], string> = {
      ETH: 'Ethereum',
      AVAX: 'Avalanche C-Chain',
      CRO: 'Cronos',
      BERA: 'Berachain',
      BASE: 'Base',
      POL: 'Polygon',
      ARB: 'Arbitrum',
    };
    const chainIds: Record<(typeof EVM_FAMILY_SYMBOLS)[number], number> = {
      ETH: 1,
      AVAX: 43114,
      CRO: 25,
      BERA: 80094,
      BASE: 8453,
      POL: 137,
      ARB: 42161,
    };

    return EVM_FAMILY_SYMBOLS.map((symbol) => ({
      symbol,
      name: names[symbol],
      address: ethAddress,
      chainId: chainIds[symbol],
    }));
  }
}

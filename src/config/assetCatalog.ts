export type Ron1nAssetCategory = 'Native' | 'EVM' | 'Token' | 'Future';

export type Ron1nAssetFamily =
  | 'EVM'
  | 'UTXO'
  | 'SOLANA'
  | 'XRP'
  | 'STELLAR'
  | 'ALGORAND'
  | 'HEDERA'
  | 'SUI'
  | 'CARDANO'
  | 'ICP'
  | 'ZCASH'
  | 'MONERO'
  | 'TOKEN'
  | 'UNKNOWN';

export type Ron1nAssetConfig = {
  symbol: string;
  name: string;
  category: Ron1nAssetCategory;
  family: Ron1nAssetFamily;
  chainId?: number;
  baseChainSymbol?: string;
  enabledInWallet: boolean;
  enabledInSendReview: boolean;
  supportsReceive: boolean;
  supportsBalance: boolean;
  supportsHistory: boolean;
  supportsExposureScan: boolean;
  supportsBroadcast: boolean;
  securityLabel: string;
};

export const RON1N_ASSETS: Ron1nAssetConfig[] = [
  {
    symbol: 'BTC',
    name: 'Bitcoin',
    category: 'Native',
    family: 'UTXO',
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: true,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Address hygiene ready',
  },
  {
    symbol: 'LTC',
    name: 'Litecoin',
    category: 'Native',
    family: 'UTXO',
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: true,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Address hygiene ready',
  },
  {
    symbol: 'ETH',
    name: 'Ethereum',
    category: 'Native',
    family: 'EVM',
    chainId: 1,
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: false,
    supportsExposureScan: true,
    supportsBroadcast: true,
    securityLabel: 'EVM signing validated; broadcast remains explicit',
  },
  {
    symbol: 'SOL',
    name: 'Solana',
    category: 'Native',
    family: 'SOLANA',
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: true,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Activity monitoring ready',
  },
  {
    symbol: 'XRP',
    name: 'XRP Ledger',
    category: 'Native',
    family: 'XRP',
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: true,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Account monitoring ready',
  },
  {
    symbol: 'XLM',
    name: 'Stellar',
    category: 'Native',
    family: 'STELLAR',
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: true,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Account monitoring ready',
  },
  {
    symbol: 'ALGO',
    name: 'Algorand',
    category: 'Native',
    family: 'ALGORAND',
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: true,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Account monitoring ready',
  },

  {
    symbol: 'AVAX',
    name: 'Avalanche C-Chain',
    category: 'EVM',
    family: 'EVM',
    chainId: 43114,
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: false,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Uses EVM address',
  },
  {
    symbol: 'CRO',
    name: 'Cronos',
    category: 'EVM',
    family: 'EVM',
    chainId: 25,
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: false,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Uses EVM address',
  },
  {
    symbol: 'BERA',
    name: 'Berachain',
    category: 'EVM',
    family: 'EVM',
    chainId: 80094,
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: false,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Uses EVM address',
  },
  {
    symbol: 'BASE',
    name: 'Base',
    category: 'EVM',
    family: 'EVM',
    chainId: 8453,
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: false,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Uses EVM address',
  },
  {
    symbol: 'POL',
    name: 'Polygon',
    category: 'EVM',
    family: 'EVM',
    chainId: 137,
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: false,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Uses EVM address',
  },
  {
    symbol: 'ARB',
    name: 'Arbitrum',
    category: 'EVM',
    family: 'EVM',
    chainId: 42161,
    enabledInWallet: true,
    enabledInSendReview: true,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: false,
    supportsExposureScan: true,
    supportsBroadcast: false,
    securityLabel: 'Uses EVM address',
  },

  {
    symbol: 'LINK',
    name: 'Chainlink',
    category: 'Token',
    family: 'TOKEN',
    baseChainSymbol: 'ETH',
    enabledInWallet: false,
    enabledInSendReview: true,
    supportsReceive: false,
    supportsBalance: false,
    supportsHistory: false,
    supportsExposureScan: false,
    supportsBroadcast: false,
    securityLabel: 'Token display architecture',
  },
  {
    symbol: 'USDC',
    name: 'USD Coin',
    category: 'Token',
    family: 'TOKEN',
    baseChainSymbol: 'ETH',
    enabledInWallet: false,
    enabledInSendReview: true,
    supportsReceive: false,
    supportsBalance: false,
    supportsHistory: false,
    supportsExposureScan: false,
    supportsBroadcast: false,
    securityLabel: 'Token display architecture',
  },
  {
    symbol: 'USDG',
    name: 'USDG',
    category: 'Token',
    family: 'TOKEN',
    baseChainSymbol: 'ETH',
    enabledInWallet: false,
    enabledInSendReview: true,
    supportsReceive: false,
    supportsBalance: false,
    supportsHistory: false,
    supportsExposureScan: false,
    supportsBroadcast: false,
    securityLabel: 'Token display architecture',
  },
  {
    // Native ETH swap support (docs/native-eth-swap-plan.md). WETH is
    // internal - never offered as something to hold on purpose - so it
    // stays out of the normal wallet asset list (enabledInWallet: false)
    // and out of the generic Send picker (enabledInSendReview: false).
    // It's surfaced only via its own nonzero-balance check (see
    // Erc20BalanceService) and recovered only via its own dedicated
    // unwrap action, both built on top of this same catalog entry rather
    // than a second, parallel one.
    symbol: 'WETH',
    name: 'Wrapped Ether',
    category: 'Token',
    family: 'TOKEN',
    baseChainSymbol: 'ETH',
    enabledInWallet: false,
    enabledInSendReview: false,
    supportsReceive: true,
    supportsBalance: true,
    supportsHistory: false,
    supportsExposureScan: false,
    supportsBroadcast: false,
    securityLabel: 'Internal - recovery only',
  },
];

export const WALLET_ASSETS = RON1N_ASSETS.filter((asset) => asset.enabledInWallet);

export const SEND_REVIEW_ASSETS = RON1N_ASSETS.filter(
  (asset) => asset.enabledInSendReview
);

export function getAssetConfig(symbol: string) {
  return RON1N_ASSETS.find(
    (asset) => asset.symbol.toUpperCase() === symbol.toUpperCase()
  );
}

export function getAssetsByCategory(category: Ron1nAssetCategory) {
  return RON1N_ASSETS.filter((asset) => asset.category === category);
}

/**
 * Resolves the blockchain network identifier NetworkStateService/
 * ChainAdapterFactory need to look up RPC/chain state - this is distinct
 * from the asset's human-readable display name.
 *
 * For native/EVM-family assets (ETH, AVAX, CRO, ...), the display name
 * already doubles as a network name NetworkStateService recognizes (e.g.
 * "Ethereum", "Avalanche C-Chain"), so it is reused as-is - this preserves
 * exactly the current, working behavior for every non-token asset.
 *
 * For TOKEN-family assets (LINK, USDC, USDG, ...), the display name is the
 * token's own name ("Chainlink", "USD Coin"), not a network - using it as a
 * network identifier silently fails to resolve any chain/RPC state. The
 * asset's own `baseChainSymbol` (e.g. 'ETH') is the correct, already-existing
 * field for this; NetworkStateService.resolveEvm falls through to using an
 * unrecognized-but-already-a-symbol string directly, so passing the raw
 * chain symbol resolves correctly without inventing a second taxonomy.
 *
 * Fails closed (throws) rather than guessing or defaulting to Ethereum when
 * a token asset has no registered base chain.
 */
export function resolveNetworkIdentifier(asset: Ron1nAssetConfig): string {
  if (asset.category !== 'Token') {
    return asset.name;
  }

  if (!asset.baseChainSymbol) {
    throw new Error(
      `${asset.symbol} has no resolvable blockchain network. Token sends require a registered base chain.`
    );
  }

  return asset.baseChainSymbol;
}


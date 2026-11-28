import { RON1N_ASSETS } from '../config/assetCatalog';

// One explorer per chain symbol, matching assetCatalog.ts's own RON1N_ASSETS
// list exactly - tokens (LINK/USDC/USDG/...) resolve to their
// baseChainSymbol's explorer rather than needing an entry of their own.
const EXPLORER_TX_URL: Record<string, (hash: string) => string> = {
  BTC: (h) => `https://mempool.space/tx/${h}`,
  LTC: (h) => `https://blockchair.com/litecoin/transaction/${h}`,
  ETH: (h) => `https://etherscan.io/tx/${h}`,
  SOL: (h) => `https://solscan.io/tx/${h}`,
  XRP: (h) => `https://livenet.xrpl.org/transactions/${h}`,
  XLM: (h) => `https://stellar.expert/explorer/public/tx/${h}`,
  ALGO: (h) => `https://allo.info/tx/${h}`,
  AVAX: (h) => `https://snowtrace.io/tx/${h}`,
  CRO: (h) => `https://cronoscan.com/tx/${h}`,
  BERA: (h) => `https://berascan.com/tx/${h}`,
  BASE: (h) => `https://basescan.org/tx/${h}`,
  POL: (h) => `https://polygonscan.com/tx/${h}`,
  ARB: (h) => `https://arbiscan.io/tx/${h}`,
};

/**
 * Resolves the correct block-explorer link for a transaction hash, given
 * the asset symbol it was sent/received on. Returns null (never a guessed
 * or placeholder URL) when the symbol isn't a recognized chain or token.
 */
export function getExplorerTxUrl(symbol: string, hash: string): string | null {
  if (!symbol || !hash) return null;
  const upper = symbol.toUpperCase();

  if (EXPLORER_TX_URL[upper]) {
    return EXPLORER_TX_URL[upper](hash);
  }

  const asset = RON1N_ASSETS.find((a) => a.symbol.toUpperCase() === upper);
  if (asset?.baseChainSymbol && EXPLORER_TX_URL[asset.baseChainSymbol.toUpperCase()]) {
    return EXPLORER_TX_URL[asset.baseChainSymbol.toUpperCase()](hash);
  }

  return null;
}

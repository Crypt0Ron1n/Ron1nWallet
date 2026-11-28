export type SwapChainContracts = {
  readonly router: string;
  readonly quoter: string;
  readonly chainId: number;
};

/**
 * Static, trusted Uniswap V3 contract addresses - same trust-boundary
 * convention as tokenMetadata.ts: hardcoded deliberately, never fetched
 * from an RPC or any runtime/external source, verified against the
 * protocol's own documentation, not from memory.
 *
 * SwapRouter02 + QuoterV2, Ethereum mainnet (chainId 1) -
 * https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments
 * (Uniswap's own official deployments page), fetched and cross-checked
 * directly against that page's listed addresses.
 *
 * Deliberately ETH-mainnet-only for this first pass. Uniswap V3 is
 * deployed at the same addresses on several other EVM chains this wallet
 * already supports (Arbitrum, Polygon, Base), but that has NOT been
 * independently verified per-chain here - do not assume it and do not
 * add another chain to this file without the same documentation-sourced
 * verification this entry got.
 */
const SWAP_CONTRACTS: Readonly<Record<string, SwapChainContracts>> = Object.freeze({
  ETH: Object.freeze({
    router: '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45',
    quoter: '0x61fFE014bA17989E743c5F6cB21bF9697530B21e',
    chainId: 1,
  }),
});

/** Returns null (never throws) so callers decide how to fail closed. */
export function getSwapContracts(symbol: string): SwapChainContracts | null {
  return SWAP_CONTRACTS[symbol.trim().toUpperCase()] ?? null;
}

/** Uniswap V3 pool fee tiers, in hundredths of a bip (e.g. 3000 = 0.3%). */
export const UNISWAP_V3_FEE_TIERS = [100, 500, 3000, 10000] as const;

export const DEFAULT_SLIPPAGE_BPS = 50; // 0.5%

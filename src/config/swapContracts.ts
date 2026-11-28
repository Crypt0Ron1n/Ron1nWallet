export type SwapChainContracts = {
  readonly router: string;
  readonly quoter: string;
  readonly weth: string;
  readonly chainId: number;
};

/**
 * Static, trusted Uniswap V3 + WETH9 contract addresses - same
 * trust-boundary convention as tokenMetadata.ts: hardcoded deliberately,
 * never fetched from an RPC or any runtime/external source, verified
 * against the protocol's own documentation and GitHub source, not from
 * memory.
 *
 * SwapRouter02 + QuoterV2, Ethereum mainnet (chainId 1) -
 * https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments
 * (Uniswap's own official deployments page).
 *
 * WETH9, Ethereum mainnet - https://weth.io/ and
 * https://etherscan.io/address/0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2
 * (cross-checked against both independently; the canonical, unchanged
 * WETH9 deployment since 2017).
 *
 * Deliberately ETH-mainnet-only. Uniswap V3 is deployed at the same
 * SwapRouter02/QuoterV2 addresses on several other EVM chains this wallet
 * already supports (Arbitrum, Polygon, Base), but that has NOT been
 * independently verified per-chain here - do not assume it and do not
 * add another chain to this file without the same documentation-sourced
 * verification this entry got. Do not add a chain's WETH address from a
 * token-list service or runtime lookup, same rule as everything else here.
 */
const SWAP_CONTRACTS: Readonly<Record<string, SwapChainContracts>> = Object.freeze({
  ETH: Object.freeze({
    router: '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45',
    quoter: '0x61fFE014bA17989E743c5F6cB21bF9697530B21e',
    weth: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
    chainId: 1,
  }),
});

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

/** Returns null (never throws) so callers decide how to fail closed. */
export function getSwapContracts(symbol: string): SwapChainContracts | null {
  return SWAP_CONTRACTS[symbol.trim().toUpperCase()] ?? null;
}

/**
 * Fail-closed resolver: throws (never returns a partial/guessed config) on
 * an unknown symbol, a malformed address, or a live chain ID that doesn't
 * match the trusted configuration. `liveChainId` must come from the
 * network state actually fetched for this transaction (e.g.
 * `networkState.chainId`, itself a live `eth_chainId` read) - never a
 * cached or assumed value - so a wallet that's silently connected to the
 * wrong network can never be handed addresses that belong to a different
 * chain.
 */
export function resolveTrustedSwapContracts(symbol: string, liveChainId: number): SwapChainContracts {
  const config = getSwapContracts(symbol);

  if (!config) {
    throw new Error(`Swap blocked: no trusted swap contracts are configured for ${symbol}.`);
  }

  if (!ADDRESS_PATTERN.test(config.router) || !ADDRESS_PATTERN.test(config.quoter) || !ADDRESS_PATTERN.test(config.weth)) {
    throw new Error(`Swap blocked: a configured contract address is malformed for ${symbol}.`);
  }

  if (!Number.isInteger(liveChainId) || liveChainId <= 0) {
    throw new Error(`Swap blocked: invalid live chain ID.`);
  }

  if (config.chainId !== liveChainId) {
    throw new Error(
      `Swap blocked: live chain ID ${liveChainId} does not match the trusted configuration (${config.chainId}) for ${symbol}.`
    );
  }

  return config;
}

/** Uniswap V3 pool fee tiers, in hundredths of a bip (e.g. 3000 = 0.3%). */
export const UNISWAP_V3_FEE_TIERS = [100, 500, 3000, 10000] as const;

export const DEFAULT_SLIPPAGE_BPS = 50; // 0.5%

/** Gas-reserve safety margin, same convention/value as EvmProvider.ts's
 * ERC20_GAS_ESTIMATE_BUFFER_BPS - kept here too since swap-specific gas
 * reserve math (GasReserveService) needs it independent of any one
 * provider's internal constant. Configurable - this is just the default. */
export const DEFAULT_GAS_RESERVE_MARGIN_BPS = 2000; // 20%

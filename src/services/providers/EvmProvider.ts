import { Ron1nBalance } from '../balances/types';
import { Ron1nTransaction } from '../transactions/types';
import { ethers } from 'ethers';
import type { SignedPayload } from '../crypto/types';
import type { BroadcastReconciliation } from './types';
import { BaseMockProvider } from './BaseMockProvider';
import { resilientFetch } from '../network/ResilientFetch';

const ERC20_TRANSFER_SELECTOR = ethers.id('transfer(address,uint256)').slice(0, 10);
export const ERC20_APPROVE_SELECTOR = ethers.id('approve(address,uint256)').slice(0, 10);

// Uniswap V3 SwapRouter02 / QuoterV2 - struct shapes verified against
// Uniswap's own GitHub source (swap-router-contracts/IV3SwapRouter.sol,
// v3-periphery/IQuoterV2.sol), same trust-boundary standard as the
// contract addresses in config/swapContracts.ts. SwapRouter02's
// ExactInputSingleParams deliberately has no `deadline` field - that's a
// real difference from the original (v1) SwapRouter, not an omission.
export const EXACT_INPUT_SINGLE_SELECTOR = ethers
  .id('exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))')
  .slice(0, 10);

// SwapRouter02 inherits these from PeripheryPayments/Multicall - verified
// against Uniswap's own v3-periphery IPeripheryPayments.sol source
// (docs/native-eth-swap-plan.md S3/S4). unwrapWETH9 unwraps whatever WETH
// the router is currently holding (from a prior call in the same
// multicall) and sends native ETH to `recipient`, reverting if less than
// `amountMinimum` is available - this is what makes a token-to-ETH swap
// atomic without a separate unwrap transaction.
export const UNWRAP_WETH9_SELECTOR = ethers.id('unwrapWETH9(uint256,address)').slice(0, 10);
export const MULTICALL_SELECTOR = ethers.id('multicall(bytes[])').slice(0, 10);

// WETH9's own withdraw(uint256) - verified against the canonical WETH9
// source (standard across every deployment, including the mainnet one
// already verified in config/swapContracts.ts): burns msg.sender's own
// WETH balance and sends that much native ETH back to msg.sender
// directly (no recipient parameter - it always pays the caller). Used
// ONLY for standalone recovery of WETH sitting in the user's own wallet
// (WethRecoveryService) - never part of a swap leg, which instead uses
// the router's unwrapWETH9 above on WETH the router itself is holding.
export const WETH_WITHDRAW_SELECTOR = ethers.id('withdraw(uint256)').slice(0, 10);
const QUOTE_EXACT_INPUT_SINGLE_SELECTOR = ethers
  .id('quoteExactInputSingle((address,address,uint256,uint24,uint160))')
  .slice(0, 10);

/**
 * Basis-points safety margin applied on top of the node's own eth_estimateGas
 * result for ERC-20 transfers. eth_estimateGas can under-estimate transfers
 * that touch cold storage slots (e.g. the recipient's first-ever balance
 * entry for this token), which would otherwise risk an out-of-gas revert
 * after the user has already authorized and signed. This is the single,
 * explicit source for that margin - never scattered as inline multipliers,
 * and never a substitute for the real estimate itself.
 */
const ERC20_GAS_ESTIMATE_BUFFER_BPS = 2000; // 20%
const BPS_DENOMINATOR = 10000n;

// Ordered by preference - a second entry is only added where a specific,
// well-known public endpoint is confidently known (Ankr's rpc.ankr.com/<chain>
// pattern is well-documented and consistent); CRO and BERA stay
// single-candidate rather than guessing at an unverified second endpoint.
// read-only methods use ResilientFetch across all candidates for a chain;
// broadcastSignedTransaction deliberately keeps using only the first entry
// (networkState/this.rpcUrl) - see its own comment for why that path is
// left untouched.
const RPC_URLS: Record<string, readonly string[]> = {
  ETH: ['https://ethereum.publicnode.com', 'https://rpc.ankr.com/eth'],
  AVAX: ['https://api.avax.network/ext/bc/C/rpc', 'https://rpc.ankr.com/avalanche'],
  CRO: ['https://evm.cronos.org'],
  BERA: ['https://rpc.berachain.com'],
  BASE: ['https://mainnet.base.org', 'https://rpc.ankr.com/base'],
  POL: ['https://polygon-rpc.com', 'https://rpc.ankr.com/polygon'],
  ARB: ['https://arb1.arbitrum.io/rpc', 'https://rpc.ankr.com/arbitrum'],
};

/**
 * EVM JSON-RPC endpoints intentionally remain separate from transaction-history
 * indexing. Standard EVM JSON-RPC does not provide arbitrary address history.
 */
const HISTORY_API_URLS: Record<string, string> = {
  ETH: 'https://eth.blockscout.com/api/v2',
  AVAX: 'https://avax.blockscout.com/api/v2',
  BASE: 'https://base.blockscout.com/api/v2',
  ARB: 'https://arbitrum.blockscout.com/api/v2',
};

function formatUnits(value: bigint, decimals = 18) {
  const negative = value < BigInt(0);
  const raw = negative ? -value : value;
  const base = BigInt(10) ** BigInt(decimals);
  const whole = raw / base;
  const fraction = raw % base;
  const fractionText = fraction.toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole.toString()}${fractionText ? `.${fractionText}` : ''}`;
}

function normalizeAddress(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function blockscoutDirection(
  from: string,
  to: string,
  address: string
): Ron1nTransaction['direction'] {
  const normalizedAddress = address.toLowerCase();
  if (from.toLowerCase() === normalizedAddress && to.toLowerCase() === normalizedAddress) {
    return 'SELF';
  }
  if (from.toLowerCase() === normalizedAddress) {
    return 'OUT';
  }
  if (to.toLowerCase() === normalizedAddress) {
    return 'IN';
  }
  return 'UNKNOWN';
}

function blockscoutStatus(item: any): Ron1nTransaction['status'] {
  const status = String(item?.status ?? item?.result ?? '').toLowerCase();

  if (
    status.includes('fail') ||
    status.includes('error') ||
    status === 'reverted'
  ) {
    return 'FAILED';
  }

  if (
    status.includes('pending') ||
    status === 'pending'
  ) {
    return 'PENDING';
  }

  return 'CONFIRMED';
}

function parseBlockscoutTransaction(
  item: any,
  address: string
): Ron1nTransaction | null {
  const hash = typeof item?.hash === 'string'
    ? item.hash
    : typeof item?.transactionHash === 'string'
      ? item.transactionHash
      : '';

  const from = normalizeAddress(
    item?.from?.hash ??
    item?.from ??
    item?.fromAddress
  );

  const to = normalizeAddress(
    item?.to?.hash ??
    item?.to ??
    item?.toAddress
  );

  if (!hash || !from || !to) {
    return null;
  }

  const rawValue =
    typeof item?.value === 'string'
      ? item.value
      : typeof item?.value === 'number'
        ? String(item.value)
        : '0';

  let amount = '0';
  try {
    amount = formatUnits(BigInt(rawValue), 18);
  } catch {
    amount = '0';
  }

  const timestamp =
    typeof item?.timestamp === 'string'
      ? item.timestamp
      : typeof item?.timeStamp === 'string'
        ? new Date(Number(item.timeStamp) * 1000).toISOString()
        : new Date().toISOString();

  const blockNumber =
    typeof item?.block === 'number'
      ? item.block
      : typeof item?.block_number === 'number'
        ? item.block_number
        : typeof item?.blockNumber === 'number'
          ? item.blockNumber
          : typeof item?.blockNumber === 'string' && item.blockNumber
            ? Number(item.blockNumber)
            : undefined;

  let fee: string | undefined;
  if (typeof item?.fee === 'string') {
    try {
      fee = formatUnits(BigInt(item.fee), 18);
    } catch {
      fee = undefined;
    }
  } else if (typeof item?.gasUsed === 'string' && typeof item?.gasPrice === 'string') {
    try {
      fee = formatUnits(BigInt(item.gasUsed) * BigInt(item.gasPrice), 18);
    } catch {
      fee = undefined;
    }
  }

  return {
    id: hash,
    chain: 'EVM',
    asset: 'ETH',
    direction: blockscoutDirection(from, to, address),
    amount,
    from,
    to,
    timestamp,
    status: blockscoutStatus(item),
    ...(fee !== undefined ? { fee } : {}),
    ...(blockNumber !== undefined ? { blockNumber } : {}),
  };
}

function boundedResponseText(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return '';
  }
  return normalized.slice(0, 240);
}

export class EvmProvider extends BaseMockProvider {
  chainId: number;
  /** First configured RPC candidate - kept for existing `!this.rpcUrl`
   * availability checks and status messages. Read-only methods use
   * `this.rpcUrls` (the full ordered candidate list) via ResilientFetch;
   * `broadcastSignedTransaction` deliberately still uses this single value
   * only - see its own comment. */
  rpcUrl?: string;
  rpcUrls: readonly string[];
  historyApiUrl?: string;

  constructor(chain: string, chainId: number, rpcUrl?: string) {
    super(chain, 'EVM');
    this.chainId = chainId;
    this.rpcUrls = rpcUrl ? [rpcUrl] : RPC_URLS[chain] ?? [];
    this.rpcUrl = this.rpcUrls[0];
    this.historyApiUrl = HISTORY_API_URLS[chain];
  }

  async getStatus() {
    return {
      chain: this.chain,
      family: this.family,
      connected: Boolean(this.rpcUrl),
      mode: this.rpcUrl ? ('RPC' as const) : ('MOCK' as const),
      message: this.rpcUrl
        ? `${this.chain} RPC endpoint configured.`
        : `${this.chain} RPC endpoint not configured.`,
    };
  }

  async estimateFee(): Promise<bigint> {
    if (!this.rpcUrl) {
      return BigInt(0);
    }

    const response = await resilientFetch(this.rpcUrls, {
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'eth_gasPrice',
          params: [],
        }),
      },
    });

    if (!response.ok) {
      throw new Error(`${this.chain} gas price RPC HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.error) {
      throw new Error(data.error.message ?? `${this.chain} gas price RPC error`);
    }

    if (typeof data.result !== 'string') {
      throw new Error('Missing EVM gas price result');
    }

    const gasPriceWei = BigInt(data.result);
    const NATIVE_TRANSFER_GAS_LIMIT = BigInt(21000);

    return NATIVE_TRANSFER_GAS_LIMIT * gasPriceWei;
  }

  async getBalance(address: string): Promise<Ron1nBalance> {
    if (!this.rpcUrl) {
      return super.getBalance(address);
    }

    try {
      const response = await resilientFetch(this.rpcUrls, {
        init: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'eth_getBalance',
            params: [address, 'latest'],
          }),
        },
      });

      if (!response.ok) {
        throw new Error(`${this.chain} balance RPC HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.error) {
        throw new Error(data.error.message ?? `${this.chain} balance RPC error`);
      }

      if (typeof data.result !== 'string') {
        throw new Error('Missing EVM balance result');
      }

      const wei = BigInt(data.result);
      const confirmed = formatUnits(wei, 18);

      return {
        symbol: this.chain,
        address,
        confirmed,
        status: wei > BigInt(0) ? 'ACTIVE' : 'EMPTY',
        updatedAt: new Date().toISOString(),
      };
    } catch (error) {
      return {
        symbol: this.chain,
        address,
        confirmed: '0',
        status: 'ERROR',
        updatedAt: new Date().toISOString(),
        message: error instanceof Error ? error.message : 'EVM balance fetch failed',
      };
    }
  }

  /**
   * Broadcast an already-signed legacy EVM transaction.
   *
   * This method deliberately accepts only SignedPayload. It never constructs,
   * signs, or receives secret material.
   */
  async broadcastSignedTransaction(signed: SignedPayload): Promise<string> {
    if (signed.chain !== 'EVM' || signed.kind !== 'RAW_TRANSACTION') {
      throw new Error(
        `${this.chain} broadcast blocked: payload is not an EVM raw transaction`
      );
    }

    if (!this.rpcUrl) {
      throw new Error(`${this.chain} broadcast blocked: RPC endpoint unavailable`);
    }

    if (!/^0x[0-9a-fA-F]+$/.test(signed.rawTransaction)) {
      throw new Error(`${this.chain} broadcast blocked: malformed raw transaction`);
    }

    let parsed: ethers.Transaction;

    try {
      parsed = ethers.Transaction.from(signed.rawTransaction);
    } catch {
      throw new Error(`${this.chain} broadcast blocked: raw transaction is invalid`);
    }

    if (parsed.type !== 0 && parsed.type !== 2) {
      throw new Error(
        `${this.chain} broadcast blocked: unsupported EVM transaction type`
      );
    }

    if (parsed.chainId !== BigInt(this.chainId)) {
      throw new Error(`${this.chain} broadcast blocked: chain ID mismatch`);
    }

    if (!parsed.signature || !parsed.from) {
      throw new Error(`${this.chain} broadcast blocked: transaction is not signed`);
    }

    const response = await fetch(this.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_sendRawTransaction',
        params: [signed.rawTransaction],
      }),
    });

    if (!response.ok) {
      throw new Error(
        `${this.chain} broadcast failed: RPC HTTP ${response.status}`
      );
    }

    const data = await response.json();

    if (data.error) {
      throw new Error(
        `${this.chain} broadcast failed: ${data.error.message ?? 'RPC rejected transaction'}`
      );
    }

    if (
      typeof data.result !== 'string' ||
      !/^0x[0-9a-fA-F]{64}$/.test(data.result)
    ) {
      throw new Error(
        `${this.chain} broadcast failed: RPC returned an invalid transaction hash`
      );
    }

    return data.result;
  }

  private async rpcCall(method: string, params: unknown[]): Promise<any> {
    if (!this.rpcUrl) {
      throw new Error(`${this.chain} RPC call blocked: endpoint unavailable`);
    }

    const response = await resilientFetch(this.rpcUrls, {
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      },
    });

    if (!response.ok) {
      throw new Error(`${this.chain} ${method} RPC HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.error) {
      throw new Error(data.error.message ?? `${this.chain} ${method} RPC error`);
    }

    return data.result;
  }

  /**
   * Reconcile an already-broadcast EVM transaction. This never constructs or
   * signs anything - it only reads chain state for a known hash.
   *
   * - A receipt with status 0x1 is CONFIRMED.
   * - A receipt with status 0x0 is FAILED (the transaction was mined but reverted).
   * - No receipt, but the node still returns the transaction: PENDING (known to
   *   the node, not yet mined).
   * - No receipt and the node has no record of the transaction: UNKNOWN. This
   *   is deliberately not FAILED - a transaction can be temporarily invisible
   *   (not yet propagated, or evicted from this node's mempool) without being
   *   provably dead, and callers must keep reconciling rather than giving up.
   */
  async reconcileBroadcast(transactionHash: string): Promise<BroadcastReconciliation> {
    if (!/^0x[0-9a-fA-F]{64}$/.test(transactionHash)) {
      throw new Error(`${this.chain} reconciliation blocked: invalid transaction hash`);
    }

    if (!this.rpcUrl) {
      throw new Error(`${this.chain} reconciliation blocked: RPC endpoint unavailable`);
    }

    const observedAt = new Date().toISOString();
    const receipt = await this.rpcCall('eth_getTransactionReceipt', [transactionHash]);

    if (receipt && typeof receipt === 'object') {
      const statusHex: string | undefined = receipt.status;
      const blockNumberHex: string | undefined = receipt.blockNumber;
      const blockNumber =
        typeof blockNumberHex === 'string' ? Number(BigInt(blockNumberHex)) : undefined;

      if (statusHex === '0x0') {
        return { transactionHash, status: 'FAILED', blockNumber, observedAt };
      }

      if (statusHex === '0x1') {
        let confirmations: number | undefined;

        try {
          const latestHex = await this.rpcCall('eth_blockNumber', []);
          const latest = Number(BigInt(latestHex));

          if (blockNumber !== undefined && Number.isSafeInteger(latest)) {
            confirmations = Math.max(1, latest - blockNumber + 1);
          }
        } catch {
          // Confirmation depth is best-effort; CONFIRMED itself does not depend on it.
        }

        return { transactionHash, status: 'CONFIRMED', blockNumber, confirmations, observedAt };
      }

      // A receipt exists but its status field is unrecognized - treat it
      // conservatively as still pending rather than guessing CONFIRMED/FAILED.
      return { transactionHash, status: 'PENDING', blockNumber, observedAt };
    }

    const tx = await this.rpcCall('eth_getTransactionByHash', [transactionHash]);

    if (tx && typeof tx === 'object') {
      return { transactionHash, status: 'PENDING', observedAt };
    }

    return { transactionHash, status: 'UNKNOWN', observedAt };
  }

  /**
   * Single authoritative ERC-20 transfer(address,uint256) calldata encoder.
   * The exact same calldata produced here must be used for both gas
   * estimation and final transaction construction - never encoded twice
   * independently, so preview and signing can never diverge.
   */
  static encodeErc20Transfer(to: string, amountBaseUnits: bigint): string {
    if (!ethers.isAddress(to)) {
      throw new Error('ERC-20 transfer encoding blocked: invalid recipient address.');
    }

    if (amountBaseUnits < 0n) {
      throw new Error('ERC-20 transfer encoding blocked: amount must not be negative.');
    }

    const encoded = ethers.AbiCoder.defaultAbiCoder().encode(['address', 'uint256'], [to, amountBaseUnits]);
    return `${ERC20_TRANSFER_SELECTOR}${encoded.slice(2)}`;
  }

  /**
   * Raw current gas price. Deliberately independent of estimateFee()'s
   * native-transfer assumption - used by the ERC-20 fee-preview path so
   * preview and construction share the exact same gas-limit estimate while
   * still pricing it at the current network gas price. Does not touch or
   * change estimateFee()'s existing native behavior.
   */
  async getGasPriceWei(): Promise<bigint> {
    const result = await this.rpcCall('eth_gasPrice', []);

    if (typeof result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(result)) {
      throw new Error(`${this.chain} gas price RPC returned an invalid quantity`);
    }

    const gasPriceWei = BigInt(result);

    if (gasPriceWei <= 0n) {
      throw new Error(`${this.chain} gas price RPC returned a non-positive value`);
    }

    return gasPriceWei;
  }

  /**
   * Real eth_estimateGas for an ERC-20 transfer, simulated against the exact
   * transaction that will eventually be signed: { from, to: tokenContract,
   * value: 0, data }. `from` must be the account that will actually sign -
   * callers are responsible for passing the active SPEND identity, never an
   * INGRESS/VAULT address or arbitrary input; this method does not and
   * cannot verify identity purpose, only chain state.
   *
   * Fails closed on every malformed/unexpected RPC outcome. Never falls back
   * to a fixed, cached, or native-transfer gas limit.
   */
  async estimateErc20TransferGas(from: string, tokenContract: string, data: string): Promise<bigint> {
    if (!this.rpcUrl) {
      throw new Error(`${this.chain} gas estimation blocked: RPC endpoint unavailable`);
    }

    if (!ethers.isAddress(from)) {
      throw new Error(`${this.chain} gas estimation blocked: invalid sender address`);
    }

    if (!ethers.isAddress(tokenContract)) {
      throw new Error(`${this.chain} gas estimation blocked: invalid token contract address`);
    }

    if (!/^0x[0-9a-fA-F]+$/.test(data) || data.length < 10) {
      throw new Error(`${this.chain} gas estimation blocked: malformed calldata`);
    }

    if (!data.toLowerCase().startsWith(ERC20_TRANSFER_SELECTOR.toLowerCase())) {
      throw new Error(`${this.chain} gas estimation blocked: calldata is not an ERC-20 transfer`);
    }

    const result = await this.rpcCall('eth_estimateGas', [
      { from, to: tokenContract, value: '0x0', data },
    ]);

    if (typeof result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(result)) {
      throw new Error(`${this.chain} gas estimation failed: RPC returned an invalid gas quantity`);
    }

    let estimated: bigint;

    try {
      estimated = BigInt(result);
    } catch {
      throw new Error(`${this.chain} gas estimation failed: gas quantity could not be parsed`);
    }

    if (estimated <= 0n) {
      throw new Error(`${this.chain} gas estimation failed: RPC returned a non-positive gas estimate`);
    }

    if (estimated > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error(`${this.chain} gas estimation failed: gas estimate is implausibly large`);
    }

    // Integer-safe ceiling buffer: ceil(estimated * (10000 + BPS) / 10000).
    const bufferedNumerator = estimated * (BPS_DENOMINATOR + BigInt(ERC20_GAS_ESTIMATE_BUFFER_BPS));
    const buffered = (bufferedNumerator + BPS_DENOMINATOR - 1n) / BPS_DENOMINATOR;

    if (buffered <= 0n) {
      throw new Error(`${this.chain} gas estimation failed: buffered gas limit is invalid`);
    }

    return buffered;
  }

  /**
   * Single authoritative ERC-20 approve(address,uint256) calldata encoder -
   * same one-encoder-for-preview-and-construction discipline as
   * encodeErc20Transfer above. Callers are responsible for passing an
   * EXACT amount, never a sentinel "infinite" value (e.g. max uint256) -
   * this method does not reject a large value itself, since it has no way
   * to know what "infinite" means for an arbitrary caller, but every
   * caller in this codebase must only ever pass the exact swap amount.
   */
  static encodeErc20Approve(spender: string, amountBaseUnits: bigint): string {
    if (!ethers.isAddress(spender)) {
      throw new Error('ERC-20 approve encoding blocked: invalid spender address.');
    }

    if (amountBaseUnits < 0n) {
      throw new Error('ERC-20 approve encoding blocked: amount must not be negative.');
    }

    const encoded = ethers.AbiCoder.defaultAbiCoder().encode(['address', 'uint256'], [spender, amountBaseUnits]);
    return `${ERC20_APPROVE_SELECTOR}${encoded.slice(2)}`;
  }

  /**
   * Single authoritative Uniswap V3 SwapRouter02 exactInputSingle calldata
   * encoder. `recipient` must be the signer's own address - this wallet
   * never constructs a swap that sends output tokens anywhere else.
   */
  static encodeExactInputSingle(params: {
    tokenIn: string;
    tokenOut: string;
    fee: number;
    recipient: string;
    amountIn: bigint;
    amountOutMinimum: bigint;
    sqrtPriceLimitX96?: bigint;
  }): string {
    if (!ethers.isAddress(params.tokenIn) || !ethers.isAddress(params.tokenOut)) {
      throw new Error('Swap encoding blocked: invalid token address.');
    }

    if (!ethers.isAddress(params.recipient)) {
      throw new Error('Swap encoding blocked: invalid recipient address.');
    }

    if (params.amountIn <= 0n || params.amountOutMinimum <= 0n) {
      throw new Error('Swap encoding blocked: amounts must be positive.');
    }

    const encoded = ethers.AbiCoder.defaultAbiCoder().encode(
      ['tuple(address,address,uint24,address,uint256,uint256,uint160)'],
      [[
        params.tokenIn,
        params.tokenOut,
        params.fee,
        params.recipient,
        params.amountIn,
        params.amountOutMinimum,
        params.sqrtPriceLimitX96 ?? 0n,
      ]]
    );

    return `${EXACT_INPUT_SINGLE_SELECTOR}${encoded.slice(2)}`;
  }

  /**
   * Single authoritative unwrapWETH9(uint256,address) calldata encoder -
   * unwraps whatever WETH the router currently holds and sends native ETH
   * to `recipient`. Always used as the SECOND call inside a multicall
   * whose first call is an exactInputSingle routing its output WETH to the
   * router itself (recipient = router address), never standalone for a
   * swap leg - see ChainAdapterFactory's EVM_SWAP_EXACT_INPUT_SINGLE
   * branch. The manual WETH-recovery flow is the one exception: it calls
   * this alone, without a preceding swap, when the router is NOT the
   * current WETH holder and the call instead targets WETH9 itself via its
   * own `withdraw` - see WethRecoveryService, which encodes that
   * differently (ERC-20-level withdraw, not this router-level call).
   */
  static encodeUnwrapWeth9(amountMinimum: bigint, recipient: string): string {
    if (!ethers.isAddress(recipient)) {
      throw new Error('Unwrap encoding blocked: invalid recipient address.');
    }

    if (amountMinimum <= 0n) {
      throw new Error('Unwrap encoding blocked: amountMinimum must be positive.');
    }

    const encoded = ethers.AbiCoder.defaultAbiCoder().encode(['uint256', 'address'], [amountMinimum, recipient]);
    return `${UNWRAP_WETH9_SELECTOR}${encoded.slice(2)}`;
  }

  /**
   * Single authoritative multicall(bytes[]) calldata encoder - bundles
   * multiple router calls into one atomic transaction (all succeed, or
   * the whole transaction reverts with no partial state). Used only to
   * bundle [exactInputSingle, unwrapWETH9] for a token-to-ETH swap leg.
   */
  static encodeMulticall(calls: string[]): string {
    if (calls.length === 0) {
      throw new Error('Multicall encoding blocked: at least one call is required.');
    }

    for (const call of calls) {
      if (!/^0x[0-9a-fA-F]+$/.test(call) || call.length < 10) {
        throw new Error('Multicall encoding blocked: malformed sub-call calldata.');
      }
    }

    const encoded = ethers.AbiCoder.defaultAbiCoder().encode(['bytes[]'], [calls]);
    return `${MULTICALL_SELECTOR}${encoded.slice(2)}`;
  }

  /**
   * Single authoritative WETH9.withdraw(uint256) calldata encoder - see
   * WETH_WITHDRAW_SELECTOR's comment for why this is distinct from the
   * router's unwrapWETH9.
   */
  static encodeWethWithdraw(amountBaseUnits: bigint): string {
    if (amountBaseUnits <= 0n) {
      throw new Error('WETH withdraw encoding blocked: amount must be positive.');
    }

    const encoded = ethers.AbiCoder.defaultAbiCoder().encode(['uint256'], [amountBaseUnits]);
    return `${WETH_WITHDRAW_SELECTOR}${encoded.slice(2)}`;
  }

  /**
   * Read-only on-chain quote via QuoterV2.quoteExactInputSingle, called
   * through eth_call (never a transaction, never signed, never broadcast).
   * QuoterV2 is deliberately not a `view` function on-chain (it uses
   * revert-based returns internally for gas accounting reasons) but is
   * still safe and standard to call this way - eth_call always simulates
   * without committing state, regardless of the callee's own mutability
   * declaration.
   */
  async quoteExactInputSingle(params: {
    quoterAddress: string;
    tokenIn: string;
    tokenOut: string;
    amountIn: bigint;
    fee: number;
  }): Promise<bigint> {
    if (!this.rpcUrl) {
      throw new Error(`${this.chain} quote blocked: RPC endpoint unavailable`);
    }

    if (!ethers.isAddress(params.quoterAddress) || !ethers.isAddress(params.tokenIn) || !ethers.isAddress(params.tokenOut)) {
      throw new Error(`${this.chain} quote blocked: invalid address`);
    }

    if (params.amountIn <= 0n) {
      throw new Error(`${this.chain} quote blocked: amount must be positive`);
    }

    const encodedParams = ethers.AbiCoder.defaultAbiCoder().encode(
      ['tuple(address,address,uint256,uint24,uint160)'],
      [[params.tokenIn, params.tokenOut, params.amountIn, params.fee, 0n]]
    );
    const data = `${QUOTE_EXACT_INPUT_SINGLE_SELECTOR}${encodedParams.slice(2)}`;

    const result = await this.rpcCall('eth_call', [
      { to: params.quoterAddress, data },
      'latest',
    ]);

    if (typeof result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(result)) {
      throw new Error(`${this.chain} quote failed: RPC returned an invalid result`);
    }

    const [amountOut] = ethers.AbiCoder.defaultAbiCoder().decode(
      ['uint256', 'uint160', 'uint32', 'uint256'],
      result
    );

    if (amountOut <= 0n) {
      throw new Error(`${this.chain} quote failed: quoted output amount is not positive`);
    }

    return amountOut as bigint;
  }

  /**
   * Read-only ERC-20 allowance(address,address) check via eth_call.
   * Used to decide whether an approve step can be skipped because a
   * sufficient allowance already exists - never used to decide whether
   * a swap is safe to broadcast (that's still SigningAuthorizationService
   * and BroadcastAuthorizationService's job, unconditionally).
   */
  async getErc20Allowance(tokenContract: string, owner: string, spender: string): Promise<bigint> {
    if (!this.rpcUrl) {
      throw new Error(`${this.chain} allowance check blocked: RPC endpoint unavailable`);
    }

    if (!ethers.isAddress(tokenContract) || !ethers.isAddress(owner) || !ethers.isAddress(spender)) {
      throw new Error(`${this.chain} allowance check blocked: invalid address`);
    }

    const selector = ethers.id('allowance(address,address)').slice(0, 10);
    const encoded = ethers.AbiCoder.defaultAbiCoder().encode(['address', 'address'], [owner, spender]);
    const data = `${selector}${encoded.slice(2)}`;

    const result = await this.rpcCall('eth_call', [{ to: tokenContract, data }, 'latest']);

    if (typeof result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(result)) {
      throw new Error(`${this.chain} allowance check failed: RPC returned an invalid result`);
    }

    const [allowance] = ethers.AbiCoder.defaultAbiCoder().decode(['uint256'], result);
    return allowance as bigint;
  }

  /**
   * Read-only ERC-20 balanceOf(address) check via eth_call. Native ETH
   * supply its own balance via getBalance() (eth_getBalance) above - this
   * is only for ERC-20 tokens (e.g. WETH), which getBalance() does not
   * and has never covered.
   */
  async getErc20TokenBalance(tokenContract: string, owner: string): Promise<bigint> {
    if (!this.rpcUrl) {
      throw new Error(`${this.chain} token balance check blocked: RPC endpoint unavailable`);
    }

    if (!ethers.isAddress(tokenContract) || !ethers.isAddress(owner)) {
      throw new Error(`${this.chain} token balance check blocked: invalid address`);
    }

    const selector = ethers.id('balanceOf(address)').slice(0, 10);
    const encoded = ethers.AbiCoder.defaultAbiCoder().encode(['address'], [owner]);
    const data = `${selector}${encoded.slice(2)}`;

    const result = await this.rpcCall('eth_call', [{ to: tokenContract, data }, 'latest']);

    if (typeof result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(result)) {
      throw new Error(`${this.chain} token balance check failed: RPC returned an invalid result`);
    }

    const [balance] = ethers.AbiCoder.defaultAbiCoder().decode(['uint256'], result);
    return balance as bigint;
  }

  /**
   * Real eth_estimateGas for an ERC-20 approve or a Uniswap swap call,
   * simulated against the exact transaction that will eventually be
   * signed - same discipline as estimateErc20TransferGas above (fails
   * closed on every malformed/unexpected RPC outcome, never falls back to
   * a fixed/cached gas limit), generalized by an expected-selector check
   * instead of being hardcoded to the transfer selector.
   */
  async estimateContractCallGas(from: string, to: string, data: string, expectedSelector: string): Promise<bigint> {
    if (!this.rpcUrl) {
      throw new Error(`${this.chain} gas estimation blocked: RPC endpoint unavailable`);
    }

    if (!ethers.isAddress(from) || !ethers.isAddress(to)) {
      throw new Error(`${this.chain} gas estimation blocked: invalid address`);
    }

    if (!/^0x[0-9a-fA-F]+$/.test(data) || data.length < 10) {
      throw new Error(`${this.chain} gas estimation blocked: malformed calldata`);
    }

    if (!data.toLowerCase().startsWith(expectedSelector.toLowerCase())) {
      throw new Error(`${this.chain} gas estimation blocked: calldata does not match the expected call`);
    }

    const result = await this.rpcCall('eth_estimateGas', [
      { from, to, value: '0x0', data },
    ]);

    if (typeof result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(result)) {
      throw new Error(`${this.chain} gas estimation failed: RPC returned an invalid gas quantity`);
    }

    let estimated: bigint;

    try {
      estimated = BigInt(result);
    } catch {
      throw new Error(`${this.chain} gas estimation failed: gas quantity could not be parsed`);
    }

    if (estimated <= 0n) {
      throw new Error(`${this.chain} gas estimation failed: RPC returned a non-positive gas estimate`);
    }

    if (estimated > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error(`${this.chain} gas estimation failed: gas estimate is implausibly large`);
    }

    const bufferedNumerator = estimated * (BPS_DENOMINATOR + BigInt(ERC20_GAS_ESTIMATE_BUFFER_BPS));
    const buffered = (bufferedNumerator + BPS_DENOMINATOR - 1n) / BPS_DENOMINATOR;

    if (buffered <= 0n) {
      throw new Error(`${this.chain} gas estimation failed: buffered gas limit is invalid`);
    }

    return buffered;
  }

  /**
   * Address history requires an indexer. Standard Ethereum JSON-RPC exposes
   * balance, receipts, blocks, logs, etc., but does not expose arbitrary
   * address transaction history.
   *
   * The primary endpoint is Blockscout v2. A legacy Blockscout account API
   * fallback is also attempted because some Blockscout deployments return
   * HTTP 422 for otherwise valid v2 address-history requests.
   *
   * Never return [] when the history provider is unavailable: doing so would
   * incorrectly classify a used address as fresh.
   */
  async getTransactions(address: string): Promise<Ron1nTransaction[]> {
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
      throw new Error(`${this.chain} transaction history blocked: invalid EVM address`);
    }

    if (!this.historyApiUrl) {
      throw new Error(
        `${this.chain} transaction history unavailable: no production history indexer is configured`
      );
    }

    // Blockscout v2 uses cursor-based pagination (next_page_params in the
    // response), not a literal "page" query param - sending one is rejected
    // outright with HTTP 422, which forced every single call down to the
    // rate-limited legacy fallback below. The first page needs no params.
    const v2Url = `${this.historyApiUrl}/addresses/${encodeURIComponent(address)}/transactions`;

    let v2Failure = '';

    try {
      const response = await fetch(v2Url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      const body = await response.text();

      if (!response.ok) {
        v2Failure =
          `v2 HTTP ${response.status}` +
          (body ? `: ${boundedResponseText(body)}` : '');
      } else {
        let data: any;

        try {
          data = JSON.parse(body);
        } catch {
          v2Failure = 'v2 returned non-JSON response';
          data = undefined;
        }

        if (data && Array.isArray(data.items)) {
          return data.items
            .map((item: any) => parseBlockscoutTransaction(item, address))
            .filter(
              (item: Ron1nTransaction | null): item is Ron1nTransaction =>
                item !== null
            );
        }

        if (!v2Failure) {
          v2Failure = 'v2 returned an invalid response shape';
        }
      }
    } catch (error) {
      v2Failure =
        error instanceof Error
          ? `v2 request failed: ${boundedResponseText(error.message)}`
          : 'v2 request failed';
    }

    // Blockscout retains a legacy account endpoint on the same explorer host.
    // This fallback is intentionally read-only and returns native transactions.
    const legacyBase = this.historyApiUrl.replace(/\/api\/v2\/?$/, '');
    const legacyUrl =
      `${legacyBase}/api?module=account&action=txlist` +
      `&address=${encodeURIComponent(address)}&page=1&offset=100&sort=desc`;

    try {
      const response = await fetch(legacyUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      const body = await response.text();

      if (!response.ok) {
        throw new Error(
          `legacy HTTP ${response.status}` +
          (body ? `: ${boundedResponseText(body)}` : '')
        );
      }

      let data: any;
      try {
        data = JSON.parse(body);
      } catch {
        throw new Error('legacy returned non-JSON response');
      }

      if (data?.status === '1' && Array.isArray(data?.result)) {
        return data.result
          .map((item: any) => parseBlockscoutTransaction(item, address))
          .filter(
            (item: Ron1nTransaction | null): item is Ron1nTransaction =>
              item !== null
          );
      }

      if (Array.isArray(data?.result)) {
        return data.result
          .map((item: any) => parseBlockscoutTransaction(item, address))
          .filter(
            (item: Ron1nTransaction | null): item is Ron1nTransaction =>
              item !== null
          );
      }

      const legacyMessage =
        typeof data?.message === 'string'
          ? data.message
          : typeof data?.result === 'string'
            ? data.result
            : 'invalid legacy response';

      throw new Error(legacyMessage);
    } catch (error) {
      const legacyFailure =
        error instanceof Error
          ? boundedResponseText(error.message)
          : 'legacy request failed';

      throw new Error(
        `${this.chain} transaction history unavailable: ${v2Failure}; ${legacyFailure}`
      );
    }
  }
}



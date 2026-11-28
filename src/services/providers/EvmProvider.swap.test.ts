import { describe, it, expect } from 'vitest';
import { ethers } from 'ethers';
import {
  EvmProvider,
  UNWRAP_WETH9_SELECTOR,
  MULTICALL_SELECTOR,
  EXACT_INPUT_SINGLE_SELECTOR,
} from './EvmProvider';

const ADDR = `0x${'1'.repeat(40)}`;

describe('EvmProvider.encodeUnwrapWeth9', () => {
  it('encodes with the verified unwrapWETH9(uint256,address) selector', () => {
    const data = EvmProvider.encodeUnwrapWeth9(1000n, ADDR);
    expect(data.slice(0, 10)).toBe(UNWRAP_WETH9_SELECTOR);
  });

  it('round-trips amountMinimum and recipient through ABI decode', () => {
    const data = EvmProvider.encodeUnwrapWeth9(123456n, ADDR);
    const [amountMinimum, recipient] = ethers.AbiCoder.defaultAbiCoder().decode(['uint256', 'address'], `0x${data.slice(10)}`);
    expect(amountMinimum).toBe(123456n);
    expect(recipient.toLowerCase()).toBe(ADDR.toLowerCase());
  });

  it('rejects a non-positive amountMinimum (no minimum-output bypass)', () => {
    expect(() => EvmProvider.encodeUnwrapWeth9(0n, ADDR)).toThrow();
    expect(() => EvmProvider.encodeUnwrapWeth9(-1n, ADDR)).toThrow();
  });

  it('rejects an invalid recipient address', () => {
    expect(() => EvmProvider.encodeUnwrapWeth9(1000n, 'not-an-address')).toThrow();
  });
});

describe('EvmProvider.encodeMulticall', () => {
  it('encodes with the verified multicall(bytes[]) selector', () => {
    const swapCall = EvmProvider.encodeExactInputSingle({
      tokenIn: ADDR,
      tokenOut: `0x${'2'.repeat(40)}`,
      fee: 3000,
      recipient: ADDR,
      amountIn: 1000n,
      amountOutMinimum: 900n,
    });
    const unwrapCall = EvmProvider.encodeUnwrapWeth9(900n, ADDR);
    const data = EvmProvider.encodeMulticall([swapCall, unwrapCall]);
    expect(data.slice(0, 10)).toBe(MULTICALL_SELECTOR);
  });

  it('round-trips the exact sub-calls through ABI decode, in order', () => {
    const swapCall = EvmProvider.encodeExactInputSingle({
      tokenIn: ADDR,
      tokenOut: `0x${'2'.repeat(40)}`,
      fee: 3000,
      recipient: ADDR,
      amountIn: 1000n,
      amountOutMinimum: 900n,
    });
    const unwrapCall = EvmProvider.encodeUnwrapWeth9(900n, ADDR);
    const data = EvmProvider.encodeMulticall([swapCall, unwrapCall]);
    const [calls] = ethers.AbiCoder.defaultAbiCoder().decode(['bytes[]'], `0x${data.slice(10)}`);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toBe(swapCall);
    expect(calls[1]).toBe(unwrapCall);
    expect(calls[0].slice(0, 10)).toBe(EXACT_INPUT_SINGLE_SELECTOR);
    expect(calls[1].slice(0, 10)).toBe(UNWRAP_WETH9_SELECTOR);
  });

  it('rejects an empty call list', () => {
    expect(() => EvmProvider.encodeMulticall([])).toThrow();
  });

  it('rejects a malformed sub-call', () => {
    expect(() => EvmProvider.encodeMulticall(['not-hex-data'])).toThrow();
  });
});

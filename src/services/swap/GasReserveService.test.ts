import { describe, it, expect } from 'vitest';
import { GasReserveService } from './GasReserveService';

describe('GasReserveService.calculateReserve', () => {
  it('applies the default 20% margin on top of estimatedGas x feePerGasWei', () => {
    const reserve = GasReserveService.calculateReserve({ estimatedGas: 100000n, feePerGasWei: 20n });
    // base = 2,000,000; +20% = 2,400,000
    expect(reserve).toBe(2400000n);
  });

  it('scales up correctly under a high fee', () => {
    const reserve = GasReserveService.calculateReserve({ estimatedGas: 100000n, feePerGasWei: 500n });
    // base = 50,000,000; +20% = 60,000,000
    expect(reserve).toBe(60000000n);
  });

  it('respects a configurable margin', () => {
    const reserve = GasReserveService.calculateReserve({ estimatedGas: 100000n, feePerGasWei: 20n, marginBps: 0 });
    expect(reserve).toBe(2000000n);
  });

  it('rejects non-positive estimatedGas or feePerGasWei', () => {
    expect(() => GasReserveService.calculateReserve({ estimatedGas: 0n, feePerGasWei: 20n })).toThrow();
    expect(() => GasReserveService.calculateReserve({ estimatedGas: 100000n, feePerGasWei: 0n })).toThrow();
  });
});

describe('GasReserveService.calculateMaxSendable', () => {
  it('low balance: balance just above the reserve leaves only the difference', () => {
    const max = GasReserveService.calculateMaxSendable(1000100n, 1000000n);
    expect(max).toBe(100n);
  });

  it('low balance: balance below the reserve floors at 0, never negative', () => {
    const max = GasReserveService.calculateMaxSendable(500n, 1000000n);
    expect(max).toBe(0n);
  });

  it('zero balance: always 0, regardless of reserve size', () => {
    expect(GasReserveService.calculateMaxSendable(0n, 1000000n)).toBe(0n);
    expect(GasReserveService.calculateMaxSendable(0n, 0n)).toBe(0n);
  });

  it('high fee: a larger reserve correctly shrinks the sendable amount', () => {
    const balance = 10_000_000n;
    const lowFeeReserve = GasReserveService.calculateReserve({ estimatedGas: 100000n, feePerGasWei: 20n });
    const highFeeReserve = GasReserveService.calculateReserve({ estimatedGas: 100000n, feePerGasWei: 2000n });
    const maxLowFee = GasReserveService.calculateMaxSendable(balance, lowFeeReserve);
    const maxHighFee = GasReserveService.calculateMaxSendable(balance, highFeeReserve);
    expect(maxHighFee).toBeLessThan(maxLowFee);
  });
});

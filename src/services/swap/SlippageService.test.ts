import { describe, it, expect } from 'vitest';
import { SlippageService } from './SlippageService';

describe('SlippageService.calculateAmountOutMinimum', () => {
  it('applies 0.5% slippage correctly', () => {
    const min = SlippageService.calculateAmountOutMinimum(1_000_000n, 50);
    expect(min).toBe(995_000n);
  });

  it('applies 0% slippage as the quoted amount unchanged', () => {
    const min = SlippageService.calculateAmountOutMinimum(1_000_000n, 0);
    expect(min).toBe(1_000_000n);
  });

  it('rejects a zero or negative quoted amount', () => {
    expect(() => SlippageService.calculateAmountOutMinimum(0n, 50)).toThrow();
    expect(() => SlippageService.calculateAmountOutMinimum(-1n, 50)).toThrow();
  });

  it('rejects a negative slippage value', () => {
    expect(() => SlippageService.calculateAmountOutMinimum(1_000_000n, -1)).toThrow();
  });

  it('rejects slippage at or above 100%', () => {
    expect(() => SlippageService.calculateAmountOutMinimum(1_000_000n, 10000)).toThrow();
    expect(() => SlippageService.calculateAmountOutMinimum(1_000_000n, 15000)).toThrow();
  });

  it('rejects when the resulting minimum would round down to zero', () => {
    expect(() => SlippageService.calculateAmountOutMinimum(1n, 9999)).toThrow();
  });
});

import { describe, it, expect } from 'vitest';
import { WethRecoveryService } from './WethRecoveryService';

const ADDR = `0x${'1'.repeat(40)}`;

describe('WethRecoveryService.buildRecoveryIntent', () => {
  it('builds an intent targeting the WETH contract with swapAction WETH_WITHDRAW', () => {
    const intent = WethRecoveryService.buildRecoveryIntent('primary', ADDR, '0.5');
    expect(intent.asset.symbol).toBe('WETH');
    expect(intent.to).toBe(intent.asset.tokenContract);
    expect(intent.metadata?.swapAction).toBe('WETH_WITHDRAW');
    expect(intent.from).toBe(ADDR);
  });

  it('rejects a zero or missing amount', () => {
    expect(() => WethRecoveryService.buildRecoveryIntent('primary', ADDR, '')).toThrow();
    expect(() => WethRecoveryService.buildRecoveryIntent('primary', ADDR, '0')).toThrow();
  });

  it('rejects a malformed amount', () => {
    expect(() => WethRecoveryService.buildRecoveryIntent('primary', ADDR, 'abc')).toThrow();
  });
});

import { describe, it, expect } from 'vitest';
import { getSwapContracts, resolveTrustedSwapContracts } from './swapContracts';

describe('swapContracts - fail closed on anything unknown', () => {
  it('resolves ETH with the verified addresses when the live chain ID matches', () => {
    const config = resolveTrustedSwapContracts('ETH', 1);
    expect(config.router).toBe('0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45');
    expect(config.quoter).toBe('0x61fFE014bA17989E743c5F6cB21bF9697530B21e');
    expect(config.weth).toBe('0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2');
  });

  it('throws for an unknown chain symbol rather than returning a guessed config', () => {
    expect(() => resolveTrustedSwapContracts('AVAX', 43114)).toThrow(/no trusted swap contracts/i);
  });

  it('throws when the live chain ID does not match the trusted configuration', () => {
    expect(() => resolveTrustedSwapContracts('ETH', 5)).toThrow(/does not match the trusted configuration/i);
  });

  it('throws on a non-integer or non-positive live chain ID', () => {
    expect(() => resolveTrustedSwapContracts('ETH', 0)).toThrow(/invalid live chain id/i);
    expect(() => resolveTrustedSwapContracts('ETH', NaN)).toThrow(/invalid live chain id/i);
  });

  it('getSwapContracts stays non-throwing for callers that want to check without failing closed themselves', () => {
    expect(getSwapContracts('DOES_NOT_EXIST')).toBeNull();
  });
});

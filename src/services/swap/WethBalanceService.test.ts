import { describe, it, expect, vi, afterEach } from 'vitest';
import { WethBalanceService } from './WethBalanceService';

const ADDRESS = `0x${'1'.repeat(40)}`;

function mockEthCallBalance(rawWei: bigint) {
  const hex = `0x${rawWei.toString(16).padStart(64, '0')}`;
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ jsonrpc: '2.0', id: 1, result: hex }),
  }) as unknown as typeof fetch;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WethBalanceService - tracked separately from native ETH', () => {
  it('parses a nonzero on-chain balanceOf result into a correctly-scaled decimal (18 decimals)', async () => {
    mockEthCallBalance(1_500_000_000_000_000_000n); // 1.5 WETH
    const balance = await WethBalanceService.getWethBalance(ADDRESS);
    expect(balance.symbol).toBe('WETH');
    expect(balance.confirmed).toBe('1.5');
    expect(balance.status).toBe('ACTIVE');
  });

  it('reports EMPTY status for a zero balance, not an error', async () => {
    mockEthCallBalance(0n);
    const balance = await WethBalanceService.getWethBalance(ADDRESS);
    expect(balance.confirmed).toBe('0');
    expect(balance.status).toBe('EMPTY');
  });

  it('hasNonzeroWethBalance is false for a zero balance and true for a nonzero one', async () => {
    mockEthCallBalance(0n);
    expect(await WethBalanceService.hasNonzeroWethBalance(ADDRESS)).toBe(false);

    mockEthCallBalance(1n);
    expect(await WethBalanceService.hasNonzeroWethBalance(ADDRESS)).toBe(true);
  });

  it('hasNonzeroWethBalance fails closed (false) rather than throwing when the read fails', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('network down')) as unknown as typeof fetch;
    expect(await WethBalanceService.hasNonzeroWethBalance(ADDRESS)).toBe(false);
  });
});

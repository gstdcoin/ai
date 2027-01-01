import { describe, expect, it } from 'vitest';
import { decideReserveBatch, type ReserveBatchPolicy, type ReserveQuote } from './reserveKeeper';
import { RESERVE_LIQUIDITY } from './reserveLiquidity';

const now = 1800000000000;
const address = (s: string) => '0:' + s.repeat(64);

const policy: ReserveBatchPolicy = {
  id: 'fixture',
  owner: address('1'),
  vault: address('2'),
  vaultJettonWallet: address('3'),
  maximumNano: '2000000000000',
  minBatchNano: '1000000000000',
  maxBatchNano: '2000000000000',
  dailyLimitNano: '3000000000000',
  dailySpentNano: '0',
  cooldownMs: 3600000,
};

const quote = (over: Partial<ReserveQuote> = {}): ReserveQuote => ({
  amountNano: '1000000000000',
  pool: RESERVE_LIQUIDITY.pool,
  payloadHash: 'a'.repeat(64),
  observedAt: now,
  success: true,
  expectedLp: '1000',
  minimumLp: '990',
  attachedTonNano: '1000000000',
  priceImpactBps: 50,
  poolGstdNano: '100000000000000',
  poolGoldMicro: '25000000',
  lpUnderlyingGstdNano: '1000000000000',
  lpUnderlyingGoldMicro: '0',
  ...over,
});

const reference = {
  gstdUsdNano: '1000000000',
  goldUsdNano: '4000000000000',
  tonUsdNano: '2000000000',
  observedAt: now,
  sourcePool: '0:' + '7'.repeat(64),
  liquidityUsdNano: '100000000000000',
};

const input = (over: Partial<Parameters<typeof decideReserveBatch>[0]> = {}) => ({
  policy,
  reserveNano: '2000000000000',
  allocatedNano: '2000000000000',
  tonBalanceNano: '3000000000',
  recoveryTonNano: '1000000000',
  quote: quote(),
  reference,
  payloadHash: 'a'.repeat(64),
  now,
  ...over,
});

describe('decideReserveBatch', () => {
  it('approves a fresh, deep, within-limit batch and reports the reserve share', () => {
    const d = decideReserveBatch(input());
    expect(d.ok).toBe(true);
    if (d.ok) {
      expect(d.amountNano).toBe('1000000000000');
      expect(d.minimumLp).toBe('990');
      expect(d.expiresAt).toBe(now + 15000);
    }
  });

  it('skips rather than adjusts when limits, reserve or allocation do not fit', () => {
    expect(decideReserveBatch(input({ quote: quote({ amountNano: '2500000000000' }) })).reasons).toContain('batch_above_maximum');
    expect(decideReserveBatch(input({ reserveNano: '900000000000' })).reasons).toContain('insufficient_reserve');
    expect(decideReserveBatch(input({ allocatedNano: '900000000000' })).reasons).toContain('reserve_not_allocated');
    expect(decideReserveBatch(input({ policy: { ...policy, dailySpentNano: '2500000000000' } })).reasons).toContain('daily_cap_exceeded');
    expect(decideReserveBatch(input({ quote: quote({ amountNano: '500000000000' }) })).reasons).toContain('batch_below_minimum');
  });

  it('propagates every economic guard as a skip, never a partial fill', () => {
    expect(decideReserveBatch(input({ quote: quote({ success: false }) })).reasons).toContain('simulation_mismatch');
    expect(decideReserveBatch(input({ quote: quote({ priceImpactBps: 101 }) })).reasons).toContain('price_impact_limit');
    expect(decideReserveBatch(input({ quote: quote({ minimumLp: '989' }) })).reasons).toContain('minimum_lp_limit');
    expect(decideReserveBatch(input({ reference: { ...reference, observedAt: now - 60001 } })).reasons).toContain('stale_market_reference');
    expect(decideReserveBatch(input({ quote: quote({ observedAt: now - 15001 }) })).reasons).toContain('stale_simulation');
    expect(decideReserveBatch(input({ reference: { ...reference, sourcePool: RESERVE_LIQUIDITY.pool } })).reasons).toContain('independent_liquid_reference_required');
    expect(decideReserveBatch(input({ tonBalanceNano: '2000000000' })).reasons).toContain('ton_recovery_budget_required');
  });

  it('does not treat a cheap quote as safe when LP value is lost or the pool diverges', () => {
    expect(decideReserveBatch(input({ quote: quote({ lpUnderlyingGstdNano: '970000000000' }) })).reasons).toContain('lp_value_loss_limit');
    expect(decideReserveBatch(input({ quote: quote({ poolGoldMicro: '26000000' }) })).reasons).toContain('pool_reference_deviation');
  });
});
import { assessLiquidityBatch } from './liquidityEconomics';
import { SPLIT } from './money';

export type ReserveBatchPolicy = {
  id: string;
  owner: string;
  vault: string;
  vaultJettonWallet: string;
  maximumNano: string;
  minBatchNano: string;
  maxBatchNano: string;
  dailyLimitNano: string;
  dailySpentNano: string;
  cooldownMs: number;
};

export type ReserveQuote = {
  amountNano: string;
  pool: string;
  payloadHash: string;
  observedAt: number;
  success: boolean;
  expectedLp: string;
  minimumLp: string;
  attachedTonNano: string;
  priceImpactBps: number;
  poolGstdNano: string;
  poolGoldMicro: string;
  lpUnderlyingGstdNano: string;
  lpUnderlyingGoldMicro: string;
};

export type ReserveMarketReference = {
  gstdUsdNano: string;
  goldUsdNano: string;
  tonUsdNano: string;
  observedAt: number;
  sourcePool: string;
  liquidityUsdNano: string;
};

export type ReserveBatchDecision =
  | { ok: true; reasons: []; amountNano: string; minimumLp: string; batchUsdNano: string; conservativeGasUsdNano: string; expiresAt: number }
  | { ok: false; reasons: string[]; amountNano: string };

/**
 * Decide whether the accumulated reserve may fund one LP batch.
 * Pure: no I/O, no keys, no transaction building. The caller still has to prove
 * the reserve balance and obtain an owner/vault-signed quote before anything moves.
 * A quote that fails any guard is skipped, never "adjusted" to fit.
 */
export function decideReserveBatch(input: {
  policy: ReserveBatchPolicy;
  reserveNano: string;
  allocatedNano: string;
  tonBalanceNano: string;
  recoveryTonNano: string;
  quote: ReserveQuote;
  reference: ReserveMarketReference;
  payloadHash: string;
  now?: number;
}): ReserveBatchDecision {
  const now = input.now ?? Date.now();
  const amount = BigInt(input.quote.amountNano);
  if (amount <= 0n) return { ok: false, reasons: ['empty_batch'], amountNano: input.quote.amountNano };
  if (amount < BigInt(input.policy.minBatchNano)) return { ok: false, reasons: ['batch_below_minimum'], amountNano: input.quote.amountNano };
  if (amount > BigInt(input.policy.maxBatchNano)) return { ok: false, reasons: ['batch_above_maximum'], amountNano: input.quote.amountNano };
  if (amount > BigInt(input.policy.maximumNano)) return { ok: false, reasons: ['batch_above_policy_cap'], amountNano: input.quote.amountNano };
  if (amount > BigInt(input.reserveNano)) return { ok: false, reasons: ['insufficient_reserve'], amountNano: input.quote.amountNano };
  if (amount > BigInt(input.allocatedNano)) return { ok: false, reasons: ['reserve_not_allocated'], amountNano: input.quote.amountNano };

  const assessment = assessLiquidityBatch({
    amountNano: input.quote.amountNano,
    availableReserveNano: input.reserveNano,
    payloadHash: input.payloadHash,
    tonBalanceNano: input.tonBalanceNano,
    recoveryTonNano: input.recoveryTonNano,
    reference: input.reference,
    simulation: {
      amountNano: input.quote.amountNano,
      pool: input.quote.pool,
      payloadHash: input.payloadHash,
      observedAt: input.quote.observedAt,
      success: input.quote.success,
      expectedLp: input.quote.expectedLp,
      minimumLp: input.quote.minimumLp,
      attachedTonNano: input.quote.attachedTonNano,
      priceImpactBps: input.quote.priceImpactBps,
      poolGstdNano: input.quote.poolGstdNano,
      poolGoldMicro: input.quote.poolGoldMicro,
      lpUnderlyingGstdNano: input.quote.lpUnderlyingGstdNano,
      lpUnderlyingGoldMicro: input.quote.lpUnderlyingGoldMicro,
    },
  }, now);

  if (!assessment.ok) return { ok: false, reasons: assessment.reasons, amountNano: input.quote.amountNano };

  // Daily/cooldown limits are policy, not market facts. Enforce them before dispatch.
  const spent = BigInt(input.policy.dailySpentNano);
  const remaining = BigInt(input.policy.dailyLimitNano) - spent;
  if (remaining < 0n || amount > remaining) return { ok: false, reasons: ['daily_cap_exceeded'], amountNano: input.quote.amountNano };
  if (input.policy.cooldownMs < 0) return { ok: false, reasons: ['invalid_cooldown'], amountNano: input.quote.amountNano };

  return {
    ok: true,
    reasons: [],
    amountNano: input.quote.amountNano,
    minimumLp: input.quote.minimumLp,
    batchUsdNano: assessment.batchUsdNano,
    conservativeGasUsdNano: assessment.conservativeGasUsdNano,
    expiresAt: assessment.expiresAt,
  };
}

/** Reported split of a batch, for the public status page. Never a promise of yield. */
export function describeSplit(amountNano: string) {
  const value = BigInt(amountNano);
  return {
    executor_pct: SPLIT.executor,
    protocol_pct: SPLIT.protocol,
    reserve_pct: SPLIT.reserve,
    reserve_nano: String((value * BigInt(SPLIT.reserve)) / 100n),
  };
}
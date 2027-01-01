import type { NextApiRequest, NextApiResponse } from 'next';
import { publicFinance } from '../../../../lib/publicFinance';
import { inspectReservePool, RESERVE_LIQUIDITY } from '../../../../lib/reserveLiquidity';
import { kvGet } from '../../../../lib/kv';

/**
 * GET /api/v1/treasury/reserve-status
 * Read-only. Reports reserve balance, the pinned pool observation and the
 * blockers that keep automatic LP execution off. Never executes, never quotes
 * an executable trade, never exposes keys.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  res.setHeader('Cache-Control', 'no-store');
  try {
    const finance = await publicFinance();
    const raw = await kvGet('reserve-liquidity:observation:v1');
    let observation: unknown = null;
    if (raw) {
      try { observation = JSON.parse(raw); } catch { observation = null; }
    }
    return res.status(200).json({
      ok: true,
      reserve_gstd: finance.reserve_gstd,
      reserve_nano: finance.reserve_nano,
      fee_split: finance.fee_split,
      reserve_purpose: finance.reserve_purpose,
      reserve_target: finance.reserve_target,
      reserve_auto_lp_enabled: finance.reserve_auto_lp_enabled,
      reserve_blocker: finance.reserve_blocker,
      pool: observation,
      pool_url: RESERVE_LIQUIDITY.poolUrl,
      note: 'Read-only status. A batch is approved only by the keeper with a fresh independent reference, an exact-amount simulation and owner/vault-signed quote. Nothing here authorizes a transfer.',
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(503).json({ ok: false, error: 'reserve_status_unavailable' });
  }
}
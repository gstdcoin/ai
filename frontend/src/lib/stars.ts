/**
 * Telegram Stars purchase catalogue.
 *
 * Telegram Stars (XTR) are the only currency accepted here. Each pack maps to an
 * exact GSTD nano amount; the invoice total and the ledger credit both use the
 * same integer, so there is no rounding path that credits more than the user paid.
 * Prices are policy: they are not a promise of GSTD value.
 */
export type StarPack = { stars: number; gstdNano: string; label?: string };

export const STAR_PACKS: StarPack[] = [
    { stars: 10, gstdNano: '1000000000', label: 'Starter' },
    { stars: 50, gstdNano: '5000000000', label: 'Plus' },
    { stars: 100, gstdNano: '10000000000', label: 'Pro' },
    { stars: 500, gstdNano: '50000000000', label: 'Max' },
];

export function isStarPack(stars: number): boolean {
    return STAR_PACKS.some(p => p.stars === stars);
}

export function starsToGstdNano(stars: number): bigint {
    const pack = STAR_PACKS.find(p => p.stars === stars);
    if (!pack) throw new Error('not_a_star_pack');
    return BigInt(pack.gstdNano);
}

export function purchaseAmountNano(stars: number): bigint {
    if (!Number.isInteger(stars) || stars <= 0) throw new Error('invalid_star_amount');
    return starsToGstdNano(stars);
}

/** Telegram invoice total is in stars; keep the payload minimal and exact. */
export function starsInvoice(stars: number): { currency: 'XTR'; total_amount: number } {
    if (!isStarPack(stars)) throw new Error('not_a_star_pack');
    return { currency: 'XTR', total_amount: stars };
}

const PAYLOAD_RE = /^stars:(\d{1,6})$/;

/** Parse and validate an invoice payload; returns the pack stars or null. */
export function parseStarsPayload(payload: unknown): number | null {
    const m = PAYLOAD_RE.exec(String(payload ?? ''));
    if (!m) return null;
    const stars = Number(m[1]);
    return isStarPack(stars) ? stars : null;
}
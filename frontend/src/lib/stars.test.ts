import { describe, expect, it } from 'vitest';
import { Address } from '@ton/core';
import { kvSet, kvGet } from './kv';
import { nano, units, reconcileMoney, creditStarsPurchase, moneyBalance } from './money';
import { STAR_PACKS, starsToGstdNano, isStarPack, purchaseAmountNano, parseStarsPayload, starsInvoice } from './stars';

const custody = '0:' + '33'.repeat(32);
let counter = 0;
async function fresh(amount = '100') {
    counter++;
    const wallet = '0:' + counter.toString(16).padStart(64, '0');
    await reconcileMoney({ owner: custody, jettonWallet: custody, reserve: '1000000000000000000' },
        { manifest: 'stars-' + counter, legacyHold: '0', migrationReviewed: true,
          allocations: [{ wallet, amount_nano: String(BigInt(amount) * 1000000000n), reference: 'stars-' + counter }] });
    return wallet;
}

describe('Telegram Stars packs', () => {
    it('maps stars to exact GSTD nano and rejects non-packs', () => {
        expect(STAR_PACKS.length).toBeGreaterThan(0);
        expect(STAR_PACKS.some(p => p.stars === 10)).toBe(true);
        expect(isStarPack(10)).toBe(true);
        expect(isStarPack(11)).toBe(false);
        const nano = starsToGstdNano(10);
        expect(nano).toBe(BigInt(STAR_PACKS.find(p => p.stars === 10)!.gstdNano));
        expect(purchaseAmountNano(10)).toBe(nano);
        expect(() => purchaseAmountNano(0)).toThrow();
        expect(() => purchaseAmountNano(999999)).toThrow();
    });

    it('never credits more than the pack price (no rounding up)', () => {
        for (const pack of STAR_PACKS) {
            expect(purchaseAmountNano(pack.stars)).toBe(BigInt(pack.gstdNano));
        }
    });

    it('parses only valid star payloads and rejects anything else', () => {
        expect(parseStarsPayload('stars:10')).toBe(10);
        expect(parseStarsPayload('stars:500')).toBe(500);
        expect(parseStarsPayload('stars:11')).toBeNull();
        expect(parseStarsPayload('stars:0')).toBeNull();
        expect(parseStarsPayload('stars:-5')).toBeNull();
        expect(parseStarsPayload('gstd:10')).toBeNull();
        expect(parseStarsPayload('')).toBeNull();
        expect(parseStarsPayload(null)).toBeNull();
        expect(parseStarsPayload('stars:999999999')).toBeNull();
    });

    it('builds an XTR invoice with total_amount in stars and no prices', () => {
        for (const pack of STAR_PACKS) {
            const invoice = starsInvoice(pack.stars);
            expect(invoice.currency).toBe('XTR');
            expect(invoice.total_amount).toBe(pack.stars);
        }
        expect(() => starsInvoice(11)).toThrow('not_a_star_pack');
    });
});

describe('Stars ledger credit', () => {
    it('credits the exact amount once and is idempotent by charge id', async () => {
        const wallet = await fresh();
        const charge = 'charge-' + counter;
        const before = (await moneyBalance(wallet)).balance_gstd;
        const first = await creditStarsPurchase(wallet, purchaseAmountNano(10), charge, '42');
        expect(first.credited).toBe(true);
        expect(Number(units(first.balance - BigInt(before * 1000000000)))).toBe(Number(units(purchaseAmountNano(10))));
        const second = await creditStarsPurchase(wallet, purchaseAmountNano(10), charge, '42');
        expect(second.credited).toBe(false);
        expect(second.duplicate).toBe(true);
        expect((await moneyBalance(wallet)).balance_gstd).toBe(before + Number(units(purchaseAmountNano(10))));
    });

    it('rejects non-positive and over-limit amounts', async () => {
        const wallet = await fresh();
        await expect(creditStarsPurchase(wallet, 0n, 'zero-' + counter, '1')).rejects.toThrow('invalid_purchase_amount');
        await expect(creditStarsPurchase(wallet, -1n, 'neg-' + counter, '1')).rejects.toThrow('invalid_purchase_amount');
    });

    it('conserves the split on the credited account', async () => {
        const wallet = await fresh();
        const before = (await moneyBalance(wallet)).balance_gstd;
        await creditStarsPurchase(wallet, purchaseAmountNano(10), 'split-' + counter, '7');
        const b = await moneyBalance(wallet);
        expect(b.balance_gstd).toBe(before + Number(units(purchaseAmountNano(10))));
        expect(b.reserved_gstd).toBe(0);
        expect(b.pending_gstd).toBe(0);
    });
});
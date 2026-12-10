import { describe, expect, it } from 'vitest';
import { isNodeRoutable } from './node-status';

const NOW = Date.UTC(2026, 11, 11, 1, 0, 0);
const FRESH = NOW - 60_000;
const KEY = 'a'.repeat(64);

function record(overrides: Record<string, unknown> = {}) {
    return {
        node_id: 'node-1',
        node_url: 'https://node1.example.com',
        last_seen: new Date(NOW - 30_000).toISOString(),
        endpoint_verified_url: 'https://node1.example.com',
        endpoint_verified_key: KEY,
        endpoint_verified_at: FRESH,
        ...overrides,
    };
}

describe('isNodeRoutable', () => {
    it('rejects a node that only sent a heartbeat', () => {
        expect(isNodeRoutable(record({
            endpoint_verified_url: undefined,
            endpoint_verified_key: undefined,
            endpoint_verified_at: undefined,
        }), NOW)).toBe(false);
    });

    it('accepts a node with a public URL and a fresh signed proof', () => {
        expect(isNodeRoutable(record(), NOW)).toBe(true);
    });

    it('rejects loopback and container addresses even with a proof', () => {
        for (const url of ['http://127.0.0.1:8080', 'http://localhost:8080', 'http://172.17.0.2:8080']) {
            expect(isNodeRoutable(record({
                node_url: url,
                endpoint_verified_url: url,
            }), NOW)).toBe(false);
        }
    });

    it('rejects a proof older than 24 hours', () => {
        expect(isNodeRoutable(record({ endpoint_verified_at: NOW - 25 * 60 * 60 * 1000 }), NOW)).toBe(false);
    });

    it('rejects a node whose heartbeat is stale', () => {
        expect(isNodeRoutable(record({ last_seen: new Date(NOW - 20 * 60 * 1000).toISOString() }), NOW)).toBe(false);
    });
});

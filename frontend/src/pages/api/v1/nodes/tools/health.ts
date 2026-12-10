/**
 * GET /api/v1/nodes/tools/health
 * Network health summary for node operators. Only values read from the registry
 * are reported; latency and uptime are not synthesized.
 */
import type { NextApiRequest, NextApiResponse } from 'next';
import { kvKeys, kvMGet } from '../../../../../lib/kv';
import { dedupeNodeRecords, isNodeOnline, isNodeRoutable, parseNodeRecords } from '../../../../../lib/node-status';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');

    try {
        const rootKeys = (await kvKeys('node:')).filter((k: string) => !k.slice(5).includes(':'));
        const records = dedupeNodeRecords(rootKeys.length > 0 ? parseNodeRecords(await kvMGet(rootKeys)) : []);
        const heartbeat = records.filter(n => isNodeOnline(n)).length;
        const routable = records.filter(n => isNodeRoutable(n)).length;
        return res.status(200).json({
            status:          'ok',
            nodes_registered: records.length,
            nodes_online:    routable,
            nodes_heartbeat: heartbeat,
            nodes_unroutable: Math.max(0, heartbeat - routable),
            uptime_pct:      null,
            uptime_basis:    'Not measured: this endpoint has no historical samples and does not claim an SLA.',
            api_latency_ms:  null,
            last_checked:    new Date().toISOString(),
        });
    } catch (err: any) {
        console.error('[nodes/tools/health]', err.message);
        return res.status(500).json({ error: 'Internal error' });
    }
}

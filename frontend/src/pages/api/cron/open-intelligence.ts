import type { NextApiRequest, NextApiResponse } from 'next';
import { harvestGithubEcosystem } from '../../../lib/openIntelligence';
import { isValidOpenIntelligenceCronRequest } from '../../../lib/openIntelligenceAuth';
import { repairTelegramDomain } from '../../../lib/telegramDomainMaintenance';

const TELEGRAM_MAINTENANCE_PATH = '/api/v1/telegram/admin/canonical-domain';

/**
 * Repair the Telegram webhook/menu idempotently using the worker's own secrets.
 * Runs on every scheduled invocation so a dropped/misconfigured webhook self-heals.
 * Never throws; returns a lightweight status object.
 */
async function repairTelegramWebhook(req: NextApiRequest): Promise<unknown> {
    try {
        const secret = process.env.OPEN_INTELLIGENCE_CRON_SECRET;
        const token = process.env.TELEGRAM_BOT_TOKEN;
        if (!secret || !token) return { skipped: true, reason: 'not_configured' };

        const maintenance = new Request(`https://app.gstdtoken.xyz${TELEGRAM_MAINTENANCE_PATH}`, {
            method: 'POST',
            headers: {
                authorization: `Bearer ${secret}`,
                'x-gstd-maintenance': 'canonical-domain-v1',
            },
        });
        // Sanitised env: repairTelegramDomain requires these two and forbids GSTD_PRIVATE_PREVIEW.
        const env = {
            OPEN_INTELLIGENCE_CRON_SECRET: secret,
            TELEGRAM_BOT_TOKEN: token,
        };
        const response = await repairTelegramDomain(maintenance, env);
        return { status: response.status, body: await response.json().catch(() => null) };
    } catch (error) {
        return { error: String(error) };
    }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ error: 'Method not allowed' });
    }
    if (!isValidOpenIntelligenceCronRequest(req)) {
        return res.status(401).json({ error: 'Unauthorized scheduled invocation' });
    }

    // Run the Telegram self-heal concurrently with the harvest so one slow
    // integration cannot delay the other, and both always report status.
    const [result, telegram] = await Promise.all([
        harvestGithubEcosystem(),
        repairTelegramWebhook(req),
    ]);

    if (!result.acquired) {
        return res.status(409).json({ ...result, telegram, error: 'A collection run is already in progress' });
    }
    if (!result.ok) {
        return res.status(502).json({ ...result, telegram, error: 'All configured GitHub sources failed' });
    }
    const failed = result.sources.filter(source =>
        source.status === 'error' || source.status === 'skipped_after_attempt',
    );
    return res.status(failed.length > 0 ? 207 : 200).json({
        ...result,
        telegram,
        complete: failed.length === 0,
    });
}

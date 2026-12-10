/**
 * GET /api/v1/enterprise/pricing
 * Public reference pricing. Rates are indicative ranges, not a quote.
 */
import type { NextApiRequest, NextApiResponse } from 'next';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');

    const { monthly_tokens = '10000000' } = req.query;
    const tokens = Math.max(1_000_000, Math.min(10_000_000_000, Number(monthly_tokens)));

    // GPU-backed models cannot be sold below their electricity/hardware cost. The
    // $0.10 rate is therefore scoped to sub-1B CPU models, where it is defensible.
    const tiers = [
        { id: 'edge',  label: 'up to 1B parameters (CPU/edge)', per_1m_usd: 0.10 },
        { id: 'small', label: '7-9B parameters (GPU)',          per_1m_usd: 0.90 },
        { id: 'large', label: '70B parameters (GPU)',           per_1m_usd: 4.00 },
    ];
    const defaultTier = tiers[0];

    function cost(per1M: number) {
        return parseFloat(((tokens / 1_000_000) * per1M).toFixed(2));
    }

    const competitors = [
        { provider: 'OpenAI GPT-4o',                          per_1m_usd: 5.00, notes: 'Input tokens only; output costs more' },
        { provider: 'OpenAI GPT-4 Turbo',                     per_1m_usd: 10.00, notes: 'Input tokens only' },
        { provider: 'AWS Bedrock (Claude 3.5 Sonnet)',        per_1m_usd: 3.00, notes: 'Input tokens; proprietary model' },
        { provider: 'AWS Bedrock (Llama 3 8B)',               per_1m_usd: 0.65, notes: 'Open-weight model on a hosted cloud' },
        { provider: 'Azure OpenAI GPT-4o',                    per_1m_usd: 5.00, notes: 'Input tokens only' },
        { provider: 'Google Vertex AI (Gemini 1.5 Pro)',      per_1m_usd: 3.50, notes: 'Input tokens only' },
        { provider: 'Anthropic Claude 3.5 Sonnet (direct)',   per_1m_usd: 3.00, notes: 'Input tokens only' },
    ];

    const comparison = competitors.map(c => ({
        ...c,
        cost_usd: cost(c.per_1m_usd),
        // Ratio only; not a claim of equivalent quality or savings.
        multiplier_vs_edge_tier: parseFloat((c.per_1m_usd / defaultTier.per_1m_usd).toFixed(1)),
    }));

    return res.status(200).json({
        gstd: {
            per_1m_tokens_usd: defaultTier.per_1m_usd,
            applies_to:        defaultTier.label,
            total_cost_usd:    cost(defaultTier.per_1m_usd),
            monthly_tokens:    tokens,
            tiers: tiers.map(t => ({ ...t, total_cost_usd: cost(t.per_1m_usd) })),
            model:             'any open-weight model installed on a participating node; availability varies by node hardware',
            infrastructure:    'Decentralized node network — no single data-center lock-in',
            pricing_basis: [
                'The $0.10 rate is a reference for sub-1B CPU models only.',
                'GPU-backed 7-9B models are priced from $0.90/1M to cover electricity and hardware.',
                'No per-seat fee and no egress charge.',
                'Rates are indicative, not a quote: /api/v1/models/available lists what is actually online.',
            ],
            limitations: [
                'No SLA or uptime guarantee unless separately agreed in writing.',
                'Output quality and context window depend on the chosen open-weight model.',
                'Inference runs on third-party operator hardware; encrypt sensitive data end-to-end.',
            ],
        },
        competitors: comparison.sort((a, b) => b.per_1m_usd - a.per_1m_usd),
        comparison_note:
            'List prices for hosted proprietary models, input tokens only, for orientation. ' +
            'They are not like-for-like: different models, quality, context limits and SLAs. ' +
            'Output tokens usually cost several times more.',
        enterprise_tiers: [
            {
                name:     'Starter',
                tier:     'starter',
                price:    'Free',
                tokens:   'pay-as-you-go',
                rpm:      10,
                features: ['API key access', 'OpenAI-compatible chat completions', 'Best-effort routing to verified nodes'],
            },
            {
                name:     'Professional',
                tier:     'professional',
                price:    'Usage-based',
                tokens:   'volume pricing on request',
                rpm:      60,
                features: ['Priority routing to verified nodes', 'Usage analytics'],
            },
            {
                name:     'Enterprise',
                tier:     'enterprise',
                price:    'Custom',
                tokens:   'committed capacity',
                rpm:      500,
                features: [
                    'Dedicated capacity subject to contract',
                    'Private deployment review',
                    'Support terms by agreement',
                    'SLA only if signed separately',
                ],
            },
        ],
        onboarding: {
            step_1: 'POST /api/v1/enterprise/keys to create an API key',
            step_2: 'Use endpoint: https://app.gstdtoken.xyz/api/v1/chat/completions',
            step_3: 'Authorization: Bearer gstd_your_api_key',
            step_4: 'OpenAI-compatible chat completions; verify model/tool support before migration',
            openai_compatible: true,
            sdk_example: `
// OpenAI-compatible client
import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: 'gstd_your_api_key',
  baseURL: 'https://app.gstdtoken.xyz/api/v1',
});

const response = await client.chat.completions.create({
  model: 'llama3.1:8b',
  messages: [{ role: 'user', content: 'Hello!' }],
});
            `.trim(),
        },
        timestamp: Date.now(),
    });
}

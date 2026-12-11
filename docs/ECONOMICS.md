# GSTD unit economics

Status: reference model, 2026-12-11. Numbers are estimates; replace them with your own
measurements before making commitments.

## What the token pays for

GSTD is a payment unit for compute, not a yield instrument:

- Demand side pays per accepted task or per 1M tokens.
- A funded task is split **85% executor / 10% protocol / 5% reserve**. The split is
  applied to money that was actually captured, never to a self-reported counter.
- Supply is fixed at 1,000,000,000 GSTD with minting disabled. Rewards move tokens
  from funded payments; they are not new emission.
- Installing a model, registering, or heartbeating earns nothing.

## Cost floor per 1M tokens

The floor is dominated by GPU time. A rough model (2026 consumer electricity,
0.15-0.30 USD/kWh, plus hardware amortisation):

| Hardware | Throughput (7-9B, 4-bit) | Power | Compute cost / 1M output tokens |
|----------|--------------------------|-------|----------------------------------|
| CPU only (4 cores) | 3-8 tok/s | 15-40 W | 0.05-0.20 USD |
| RTX 3060 12 GB | 40-70 tok/s | 120-170 W | 0.25-0.55 USD |
| RTX 4090 | 90-140 tok/s | 300-400 W | 0.45-0.90 USD |
| A100 40 GB (rented) | 150-250 tok/s | 250-400 W | 0.60-1.20 USD |

Add cooling, bandwidth, failures and idle time: a sustainable 7-9B price is roughly
**0.90-1.50 USD / 1M output tokens**. A 70B model is 4-10x that.

## Published reference rates

| Tier | Rate | Why |
|------|------|-----|
| <=1B parameters, CPU/edge | 0.10 USD / 1M | CPU cost floor is below this; useful for drafts, classification, embeddings |
| 7-9B parameters, GPU | 0.90 USD / 1M | Covers GPU power and amortisation with a thin margin |
| 70B parameters, GPU | 4.00 USD / 1M | Multi-GPU or long-latency single-GPU serving |

The 0.10 USD rate must not be advertised for 7B+ models. At that price an operator
loses money on every request, which either drains the reserve or pushes honest
operators offline.

## Operator break-even

For a node earning `p` USD per 1M tokens at `t` tokens/second:

```
revenue/hour   = p * t * 3600 / 1e6
power cost/hour = watts/1000 * price_per_kWh
break-even p   = power_cost_per_hour * 1e6 / (t * 3600)
```

Example: RTX 3060 at 50 tok/s, 150 W, 0.25 USD/kWh.
Power cost is 0.0375 USD/hour; break-even is `0.0375 * 1e6 / 180000` = **0.21 USD / 1M**.
Add hardware amortisation (1,000 USD over 2 years, 30% utilisation) and the real floor
is roughly 0.5-0.7 USD / 1M. This is why 0.90 USD is the smallest defensible GPU tier.

## How this compares with vast.ai

vast.ai rents whole GPUs (hourly), so the comparison is only meaningful at the
hardware level:

| Item | vast.ai (median, 2026-12-10) | GSTD target |
|------|------------------------------|-------------|
| H100 SXM | ~3.34 USD/hour | not offered as a whole GPU |
| A100 SXM4 | ~0.87 USD/hour | not offered as a whole GPU |
| L40S | ~0.74 USD/hour | not offered as a whole GPU |
| Billing unit | GPU-hour, rented by the user | accepted task / token |
| Minimum commitment | usually hours | one request |
| Ops burden | user manages the VM and model | operator manages the node |

GSTD is not cheaper than vast.ai for raw GPU-hours. It is cheaper for **small,
intermittent inference** where renting a GPU for an hour is wasteful, and it removes
the VM setup step. Any comparison that claims otherwise is measuring different things.

## Levers that actually improve the economics

1. **Batch requests per model load.** Switching models dominates cost on small nodes.
2. **Route by measured latency and proof, not by advertised hardware.**
3. **Price per model tier.** One rate for every model guarantees a loss on large models.
4. **Keep the reserve funded.** The 5% reserve pays for probe verification and refunds;
   it is not profit.
5. **Publish utilisation.** Tokens per kWh is the only metric that makes decentralised
   inference defensible against rented GPUs.

---
type: Decision
title: "Four groups of numbers become metrics, and no metric carries a tenant"
date: 2026-11-29
state: answered
governs:
  - packages/foundation/primitive/observability/src/Keys.vocab.ts#MetricLabel
reversal: "Remove the instruments; the numbers stay on spans."
---

Question: which numbers the app already computes become metrics, and with which labels. `effect/Metric` has three
instruments today, and model tokens, cost and fallback answers are dropped at `Answerer.adapter.ts:37`.

Answer: counters and histograms for model use (tokens, cost, fallbacks, by model), import row outcomes (by the five
outcome words), uploads (bytes, duration) and refusals (by error tag). Labels are bounded sets only. Organization
and import ids go on spans, never on a metric. "I chose; the agent recommended the same."

Rationale: the series count in each isolate stays small, and no tenant id sits in the metrics store. Rejected: the
organization as a label, and spans only (charts would depend on the vendor's span analytics and on sampling).

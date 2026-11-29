---
type: Decision
title: "The site Worker exports under the model Worker's rule, to any OTLP endpoint"
date: 2026-11-29
state: answered
reversal: "Unset the site Worker's OTEL settings in the stack."
---

Question: whether the site Worker's own spans, logs and metrics leave a deployed stage. Only the model Worker
exports today (2026-11-26, "same rule, same collector"), and production names no collector.

Answer: yes, under the same rule, with the collector's authorization header, flushed under `waitUntil` with a
timeout. It stays off until a collector URL is set. "I chose; the agent recommended the same."

Rationale: the rich attributes are otherwise seen in development only, and naming the vendor stays Benjamin's step
and blocks nothing. Rejected: naming the collector inside this exploration, and Cloudflare's dashboard only.

Deferred, until a collector is named: the vendor, sampling per stage, and retention.

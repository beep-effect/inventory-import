---
type: Decision
title: "The reference a person quotes is the trace id, in every stage"
date: 2026-11-29
state: answered
reversal: "Show no reference when nothing is exported."
---

Question: what the reference shown with a defect is when telemetry is off.

Answer: always the trace id, which Effect makes for every request whether or not anything is exported. Every log
line carries it, so with telemetry off it is findable in Cloudflare's logs, and with telemetry on it opens the
trace. "I chose; the agent recommended the same."

Rationale: a person's report can be matched to a line in every stage. Rejected: a reference only when telemetry is
on.

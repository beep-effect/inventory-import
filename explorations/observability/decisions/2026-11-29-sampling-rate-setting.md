---
type: Decision
title: "A stage sends everything, and one setting per stage lowers the rate"
date: 2026-11-29
state: answered
reversal: "Remove the setting; every stage sends all traces."
---

Question: how much a stage sends once a collector is set. The vendor and retention stay deferred by the 2026-11-26
answer ("I name a collector later").

Answer: all traces by default, with one setting per stage, a rate from 0 to 1 applied to Cloudflare's own sampling
too so the two agree. "I chose; the agent recommended the same."

Rationale: volume or cost can lower it without a code change. Rejected: no setting, and building nothing about
sampling until a collector is named.

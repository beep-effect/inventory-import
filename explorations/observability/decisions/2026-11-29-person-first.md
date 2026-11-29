---
type: Decision
title: "The failures a person feels are fixed first, then telemetry export"
date: 2026-11-29
state: answered
reversal: "Reorder the brief's Map."
---

Question: which part of the audit is built first.

Answer: the error path the person feels: a chosen file that silently is not kept (`SavedProgress.hook.ts` drops
`FileNotKept`), an interrupt read as "Something went wrong", a reader-worker crash with no record, and one
`sayCause` in place of the 20 squash sites. Telemetry export follows. "I chose; the agent recommended the same."

Rationale: the person's experience comes first, and export waits on the collector decision anyway. Rejected:
telemetry export first, and rules and skill before any fix (the person-facing defects would wait).

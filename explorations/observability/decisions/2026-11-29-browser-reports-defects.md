---
type: Decision
title: "The browser reports defects only, and only when telemetry is on"
date: 2026-11-29
state: answered
reversal: "Remove the browser reporter; the console line remains."
---

Question: whether the browser is an error sink. Today a browser defect is a console line and nothing reaches the
collector.

Answer: a browser `ErrorReporter` sends defects, never typed refusals and never interrupts, through the same-origin
`/api/otlp` relay with the trace id, when telemetry is on. With telemetry off the console line stays as now. No row
content is sent. "I chose; the agent recommended the same."

Rationale: a bug a person hits should be known without them reporting it, at the least volume. Rejected: also
reporting the typed failures that fall to the generic sentence (more volume, and request URLs carrying import ids
leave the browser), and console only.

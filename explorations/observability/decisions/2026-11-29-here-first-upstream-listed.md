---
type: Decision
title: "Fixes are built here, and the general ones are listed for upstream"
date: 2026-11-29
state: answered
reversal: "Drop the list from the brief."
---

Question: where fixes go, when the telemetry layers came from create-beep-app's telemetry module and the skill is
copied from beep-effect.

Answer: everything is built and proven here. The brief lists what is general (trace ids on log lines, the dropped
`tracerLogger`, the unguarded per-request scope, the skill guidance), and when the goals close that list becomes
proposals to create-beep-app and beep-effect, which Benjamin decides then. "I chose; the agent recommended the same."

Rationale: those repositories have no deployed Worker to prove a fix on. Rejected: upstream first, and here only.

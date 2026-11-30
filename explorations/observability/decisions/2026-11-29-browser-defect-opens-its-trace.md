---
type: Decision
title: "A defect in the browser opens a trace for its report, and that is its reference"
date: 2026-11-29
state: answered
reversal: "Show no reference for a failure that ran in no trace."
---

Question: what reference a person gets for a bug in the browser itself, when the page makes no span until telemetry
is on and so the failure usually ran in no trace.

Answer: the browser opens a span for the defect when it reports it. Its trace id is the reference: it is on the
console line, and with telemetry on it is the trace the report is sent under. Every "on our side" message then has a
reference. "I chose; the agent recommended the same."

Rationale: the earlier decision gives every defect a reference in every stage; a real span keeps it a trace id and
never a made-up one. Rejected: no reference without a trace.

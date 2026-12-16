---
type: Decision
title: "Trial 1 is written in Quint and checked with TLC"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Quint with TLC"
  - "TLA+ with TLC"
  - "Both, to compare"
recommended: "Quint with TLC"
answer: "Quint with TLC"
---

# Trial 1 is written in Quint and checked with TLC

I chose; the agent recommended the same.

## Question

[Trial 1](2026-12-09-trial-1-models-only-what-verify-leaves-out.md) models the confirm writer and the take-back
walk across requests, and left the tool to the census. The
[census](../research/01-the-ladder-rung-by-rung-and-checked.md) is in. Which model checker does the trial use?

## Answer

Quint, checked with `quint verify --backend tlc`. The trial is scratch work and nothing of it enters the app.

## Rationale

All three research lanes chose Quint. Sceptics confirmed its version (v0.35.0 of 2026-11-27), that TLC is one of
its backends, and that `quint run --mbt --out-itf` writes each run as a trace with the action taken and the values
picked, which is the route to a replay on the real code. TLC enumerates every state, which suits a small protocol.

TLA+ with TLC is what Lauren Tan's pstack skills use and has the longer record, but it is a separate toolchain with
a syntax far from the code, and no checked route leads from its traces to a replay in TypeScript. Writing the
protocol twice would say which reads better here at about twice the trial's effort.

Not checked: that Quint is the cheapest to adopt, how it compares with TLA+ on a protocol of this kind, and whether
its TLC backend needs a JVM. The trial finds out the last on its first run.

## How to reverse

A new decision that names another tool. The model is one scratch file; nothing depends on it.

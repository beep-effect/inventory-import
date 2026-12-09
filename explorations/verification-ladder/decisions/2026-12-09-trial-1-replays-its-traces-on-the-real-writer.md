---
type: Decision
title: "Trial 1 replays its traces on the real writer"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, a thin replay written here"
  - "Yes, through quint-connect's effect4 tag"
  - "No, the model alone"
recommended: "Yes, a thin replay written here"
answer: "Yes, a thin replay written here"
---

# Trial 1 replays its traces on the real writer

I chose; the agent recommended the same.

## Question

A model that passes proves nothing about code it is not run against. Does
[trial 1](2026-12-09-trial-1-is-written-in-quint-and-checked-with-tlc.md) also replay the model's traces on the
real confirm writer and take-back code, and through what?

## Answer

Yes. A thin driver written in the trial reads Quint's traces and calls the real handlers. The trial passes only
when a planted break in the real writer is caught by a replayed trace.

## Rationale

The packet's rule is that a trial is done when it has been seen to fail on a broken variant of the code it guards.
The model alone would meet that for the model only.

Quint's traces are JSON, so a driver for one protocol is small. The TypeScript replay library,
`@firfi/quint-connect`, targets Effect 3 in its latest release (2.1.1); its `effect4` tag holds a prerelease
(2.0.2-effect4.3) that nobody has checked against effect 4.2, so a trial resting on it could spend its time on the
library. Quint's own replay library is Rust.

## How to reverse

If the trial graduates into a goal, that goal asks again whether the driver stays ours or the library has caught
up. Until then the driver is scratch code.

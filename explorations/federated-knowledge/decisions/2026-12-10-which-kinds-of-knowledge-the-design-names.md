---
type: Decision
title: "The design names three kinds of knowledge and defers two"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Three now, two deferred"
  - "Five kinds"
  - "Three kinds only"
  - "Claims only"
recommended: "Three now, two deferred"
answer: "Three now, two deferred"
---

# The design names three kinds of knowledge and defers two

I chose; the agent recommended the same.

## Question

Which kinds of knowledge does the design name, each with its own strictness: who may write, whether review comes
before or after, and what history is kept?

I was first asked this with four kinds, two kinds or claims only, and did not choose: "I think we should research
this as I've heard many answers to this question." Research
[23](../research/23-kinds-lane-grok-the-field.md),
[24](../research/24-kinds-lane-opus-local-sources-and-prior-art.md) and
[25](../research/25-kinds-lane-gemini-what-decides-strictness.md) then surveyed the field, twenty memory
systems, beep-effect and eleven human practices. They agree on three kinds and differ on two more.

## Answer

Three kinds are named:

- **An agent's own memory**: lessons one agent keeps across sessions.
- **Guidance**: what agents load as instructions (instruction files, skills, standards).
- **Claims of record**: what someone acts on, as the pilot already designs them.

Two are deferred, each until a question that must be answered requires it:

- **Scratch**: one agent's working notes within a session.
- **Shared drafts**: prose several people and agents touch. For the pilot these stay files in git. They return
  when a team space is designed.

## Rationale

The rule comes from my own essay on the CI ontology: no concept enters the model unless a question we need
answered requires it. Research 25 applied it and found no question only scratch answers, and that a goal's plan
file in git already serves shared drafts. Research 24 names both for the destination's team and organization
spaces, so they are recorded as deferred, not dropped.

## What this does not decide

How strict guidance must be. Research 23 and 25 argue that a person accepts guidance before other agents load it;
research 23 says plainly that nobody has measured free writes against gated writes.
[Research 28](../research/28-lane-muse-evidence-and-an-eval-for-gating.md) and
[29](../research/29-lane-gemini-is-gating-known-or-argued.md) then checked the evidence and found no
such measurement.
The rule held meanwhile is [its own decision](2026-12-10-guidance-passes-automatic-checks-then-a-person.md).

## Rejected options

- **Five kinds**: admits two kinds that no question requires yet.
- **Three kinds only**: leaves the team tier with no named place when it arrives.
- **Claims only**: would undo [the decision to design the freer kinds
  now](2026-12-10-the-pilot-builds-claims-and-designs-the-other-kinds.md).

## How to reverse

A new decision that admits scratch or shared drafts, naming the question that requires it.

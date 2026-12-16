---
type: Decision
title: "A policy I signed may accept mechanical guidance fixes, and only I write such a policy"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, policies only you write"
  - "No, every change gets a ruling"
  - "Yes, agents may propose policies"
recommended: "Yes, policies only you write"
answer: "Yes, policies only you write"
---

# A policy I signed may accept mechanical guidance fixes, and only I write such a policy

I chose; the agent recommended the same.

## Question

For a mechanical guidance fix a machine can verify, such as a renamed file path, may a policy I signed accept it
without a ruling each time?

## Answer

Yes, once Stage A of [the eval](2026-12-10-the-gating-eval-runs-offline-then-live.md) clears it. I write narrow
rules. A matching fix is accepted under the rule and recorded as delegated, and I confirm them weekly in one
batch, with a way back. An agent never proposes a policy.

## Rationale

It is how this repository already records delegated decisions: one ruling on a rule in place of a ruling on each
instance.
[Research 29](../research/29-lane-gemini-is-gating-known-or-argued.md) reports an attack in which agents' proposed
allow-rules were approved and then exploited, which is
why agents do not write policies. I have not opened that study.

## Rejected options

- **No, every change gets a ruling**: a ruling spent on each rename the git history already proves.
- **Yes, agents may propose policies**: the route the reported attack uses.

## How to reverse

A new decision that withdraws delegation, if the weekly confirmation finds accepted fixes that were wrong.

---
type: Decision
title: "The last Claude tier is Opus 5.6"
date: 2026-12-21
state: answered
chose: benjamin
asked: chat
options:
  - "Point the default at Opus 5.6"
  - "Keep Opus 5.5"
recommended: "Point the default at Opus 5.6"
answer: "Point the default at Opus 5.6"
decides: goals/agent-routing
supersedes:
  - "explorations/account-pool/decisions/2026-12-14-launch-order#the model id of the last Claude tier"
---

# The last Claude tier is Opus 5.6

## Question

Which Opus does a new launch use when it reaches the last Claude tier?

Benjamin asked for this in chat, outside this repository, and the request reached this change through a written
brief. No dialog was shown. The labels above, the recommended one included, were written afterwards for the record.

## Answer

Use `claude-opus-5-6` with `effort` high. In his words, as the brief quotes them: "update everything to point by
default to opus 5.6 instead of 5.5". The tier order, the accounts, the efforts and the other three models stay as
the [launch order](2026-12-14-launch-order.md) has them.

## Rationale

The brief, dated 2026-12-21, says Opus 5.6 was just released and that `claude --model claude-opus-5-6` answered that
day. Records of what ran on Opus 5.5 keep its name.

## How to reverse

Set `opus` in `AgentRouting.ts` back to `claude-opus-5-5`, with the guide, the skill, the goal's table and the
successor test, in a new decision.

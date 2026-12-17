---
type: Decision
title: "Start with workflow and look for missing rules"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Develop a reusable way to find missing rules and failing examples. Start with workflow so we can test it against a real escape."
  - "Stay within workflow. Settle its concurrency and recovery guarantees in depth before looking elsewhere."
  - "Start across several domains. Compare what escapes in each before choosing a method."
recommended: "Develop a reusable way to find missing rules and failing examples. Start with workflow so we can test it against a real escape."
answer: "Develop a reusable way to find missing rules and failing examples. Start with workflow so we can test it against a real escape."
---

# Start with workflow and look for missing rules

## Question

What should this exploration teach us to discover?

## Answer

Start with workflow. Find a way an agent can discover an assumption nobody wrote down
and produce a small example that tests it. Describe what another domain would have to supply.

## Rationale

Both runners shared the [race](https://github.com/beep-effect/inventory-import/pull/2078).
The [verification goal](../../../goals/verification-evidence/SPEC.md) already compares runners and checks
named rules. A workflow repair alone would leave the next agent guessing which rule to try.
Starting in several domains would make it harder to tell which part of the search found the error.

## How to reverse

Narrow the work if the search depends on workflow internals. Add a second domain when we need
to test which assumptions carry over.

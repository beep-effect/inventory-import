---
type: Decision
title: "The kit keeps its exemption from the UI-grammar laws for now"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the exemption for now"
  - "Hold the kit to the laws"
recommended: "Keep the exemption for now"
answer: "Keep the exemption for now"
decides: goals/ui-sdk-migration
---

# The kit keeps its exemption from the UI-grammar laws for now

## Question

The kit's files are vendored and exempt from the UI-grammar laws (component names, prop types, atom builds, fast refresh, throw, silenced). Rewritten on ui-sdk they are our own code. Do they stay exempt?

## Answer

Keep the exemption for now.

## Rationale

I chose; the agent recommended the same. The pull request stays the migration only and the lanes keep today's file shapes; bringing the kit under those laws is a follow-up goal. The repository's other bans (readonly props, no type assertion, atoms, effect imports, no new ledger line) still hold for every rewritten file.

## How to reverse it

A new answered decision in this folder that supersedes this one.

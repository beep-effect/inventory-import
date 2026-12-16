---
type: Decision
title: One command creates or adopts a public module and verifies its import
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - One command creates or adopts a public module, updates missing keys and verifies the import. Show any extra files before widening a pattern
  - Infer public modules from every eligible file outside internal/ during sync. Less typing, but a helper can become public by accident
  - Require agents to edit exports by hand and let checks suggest fixes. Maximum manual control
recommended: One command creates or adopts a public module, updates missing keys and verifies the import. Show any extra files before widening a pattern
answer: One command creates or adopts a public module, updates missing keys and verifies the import. Show any extra files before widening a pattern
---

## Question

How does an agent expose a new or existing module?

## Answer

One operation creates or adopts it, adds any required key and proves the consumer path. Show additional files
before widening a pattern. Follow the [family rules](2026-12-15-direct-paths.md).

## Rationale

Benjamin chose the recommendation. Blind discovery could publish a helper. Editing by hand makes the agent
rediscover each family's conventions. An existing pattern already exposes matching files on disk, even before
adoption. Report that fact and leave a sufficient map alone.

## How to reverse

Replace the command policy by decision and migrate its callers. Keep existing import contracts intact.

---
type: Decision
title: "The packet graduates now to the goal merge-conflicts, built logs first, a pull request a step"
date: 2026-11-29
state: answered
reversal: "Set the goal's status to dropped and the packet's to parked."
---

Question: whether the packet is ready to graduate, and the order it is built in.

Answer: graduate now to `goals/merge-conflicts`. The order is by conflicts removed per change: decisions folders,
the freeze and the move command; plan status; the type test; ledgers per package; tiers and sorting; the sweep
standard; the census command. Each is its own pull request. "I chose; the agent recommended the same."

Rationale: rejected were one pull request for everything (it touches `package.json`, `turbo.json`, every ledger and
every plan at once, the largest possible conflict with the open pull requests), and recording the decisions and
parking (the logs keep conflicting meanwhile).

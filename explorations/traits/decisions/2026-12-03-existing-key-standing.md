---
type: Decision
title: "Agent sessions use the existing OpenRouter key, standing"
date: 2026-12-03
state: answered
reversal: "Create a key for Traits with its own limit and point the server's reference at it."
---

Question: which key agent sessions use once Traits is set up, the earlier answer having allowed the existing key for the trial only. The whole investigation, 30-odd runs and several hundred probe calls, cost well under a dollar.

Answer: `op://BEEP_SECRETS/BEEP_SECRETS/AI_OPENROUTER_API_KEY`, read by each session's server through `op run` when it starts. It has a $100 limit already. "I chose; the agent recommended the same."

Rationale: nothing to create, and the goal is not blocked. Rejected: a new key with its own cap (separate spend, but the goal would wait on it). This supersedes the "trial only" of `2026-12-03-openrouter-key-for-the-trial.md`.

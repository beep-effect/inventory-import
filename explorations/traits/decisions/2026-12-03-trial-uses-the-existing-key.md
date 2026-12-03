---
type: Decision
title: "The trial uses the OpenRouter key already in 1Password"
date: 2026-12-03
state: answered
reversal: "Create a capped key for Traits and point the trial's reference at it."
---

Question: which key runs the trial, once the 1Password item `BEEP_SECRETS` was found to hold `AI_OPENROUTER_API_KEY` and `TYPESAFE_AI_API_KEY` already (field names read, no values). This corrects round 1, which said a new key was needed.

Answer: the existing OpenRouter key, read as `op://BEEP_SECRETS/BEEP_SECRETS/AI_OPENROUTER_API_KEY` through `op run` and never written to a file. It serves the decision model and the language model. "I chose; the agent recommended the same."

Rationale: no new account, and the setup guide's default path. Rejected: a fresh capped key (the trial would wait on it; the spend limit is kept by the appetite decision instead), and TypeSafe direct with a second provider (two packages and two keys, not the path the guide tests first).

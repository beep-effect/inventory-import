---
type: Decision
title: "One OpenRouter key, for the trial only"
date: 2026-12-03
state: answered
reversal: "Revoke the key; a later decision may allow a standing one or none."
---

Question: whether the exploration may use a new paid key, since Traits needs a decision model and only OpenRouter's Decisions API (or TypeSafe) serves one: no subscription or the local proxy does.

Answer: an OpenRouter key for the trial only. One key runs the decision model (`~typesafe/jev-latest`) and the language model, as the setup guide defaults. Benjamin creates it with a small spend cap and keeps it in 1Password; it is used as an `op://` reference. "I chose; the agent recommended the same."

Rationale: the trial reports what a check costs before any standing use is decided. Rejected: a standing key now (cost not yet measured), and no key (nothing could be run, and the packet would be a reading only). Standing use after the trial is a new question.

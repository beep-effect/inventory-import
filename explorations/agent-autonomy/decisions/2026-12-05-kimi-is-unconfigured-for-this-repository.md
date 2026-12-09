---
type: Decision
title: "Kimi Code counts as unconfigured for this repository"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/standing-authority#2
options:
  - "Treat as unconfigured"
  - "Rewrite rules and retest"
  - "Accept as is"
recommended: "Treat as unconfigured"
answer: "Treat as unconfigured"
---

# Kimi Code counts as unconfigured for this repository

## Question

Kimi Code's rules in `~/.kimi-code/config.toml` did not take effect: prompt mode ran everything without asking, even a denied `gh pr merge`, and ACP asked for every command. What happens with Kimi?

## Answer

I chose to treat it as unconfigured; the agent recommended the same. Kimi is recorded as unproven, and no unattended Kimi session publishes, until its rules are shown working in the TUI or in a later release.

## How to reverse

Rewrite its rule patterns and run the dry-run proof again, or accept it and rely on the repository's hooks and GitHub's rules.

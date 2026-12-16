---
type: Decision
title: "Each Claude plan and each credit pool is also a command on every machine"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes: one small command per account"
  - "T3 Code instances only"
  - "Commands for ChatGPT too"
recommended: "Yes: one small command per account"
answer: "Yes: one small command per account"
---

Question: in T3 Code an account is an instance, not a binary. Is each account also a command on each machine's PATH,
for use outside T3 Code?

Answer: I chose yes, one small command per account. The agent recommended the same.

The enroll command installs `claude-gmail`, `claude-pm`, `claude-oip` and `claude-krieg` (plain `claude` with that
plan's token, read from a file only I can read) and `grokc` on every machine.

Rationale: an orchestrator, a headless lane or I over SSH can pick an account by name. Without them a headless
`claude -p` lane stays on whichever sign-in `~/.claude` holds. ChatGPT plans get no command: their sign-in lives
inside T3 Code, and a command each would be ten more device-code sign-ins tonight.

Reverse: the enroll command removes what it installed.

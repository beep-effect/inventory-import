---
type: Decision
title: "The Console credits run through grokc, never the Claude harness"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Claude instances with the API key, grokc as backup"
  - "grokc through ACP only"
  - "Both, for every account"
recommended: "Claude instances with the API key, grokc as backup"
answer: "They do not work in the claude harness I've verified this."
---

Question: T3 Code's Grok driver is retired, so `grokc` can only run as a Local ACP command, untested in this build.
T3 Code drives Claude through the Agent SDK, which the credits name. How do the four credit pools appear in T3
Code?

Answer: "They do not work in the claude harness I've verified this." I chose against the recommendation: the
credits are reached through `grokc` only, one Local ACP command instance an account.

Rationale: the agent recommended Claude instances carrying the Console key, with `grokc` as the backup, because a
thread would resume natively on them. I had tried it, and told the agent it could test for itself. It did, on
2026-12-09 with the `pm` key and one one-word turn on Haiku 5.5 each way: `claude-credits pm -p` answered "Credit
balance is too low" and exited 1; `grokc pm -p` answered "ok". Anthropic's page says the same: Claude Code is not
covered ([research 02](../research/02-vendor-docs-and-similar-projects.md)). A thread that falls to the credits
therefore gets a summary handoff, not its session.

Not tested yet: `grokc <account> agent stdio` under T3 Code's Local ACP command driver.

Reverse: a new decision, should a Claude instance on a Console key be shown to spend the credits.

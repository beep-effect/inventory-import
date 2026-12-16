---
type: Decision
title: "Each Claude plan is one setup-token, used on every machine"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "One setup-token per plan, used on every machine"
  - "One setup-token per plan per machine"
  - "A folder per plan with a browser sign-in"
recommended: "One setup-token per plan, used on every machine"
answer: "One setup-token per plan, used on every machine"
---

Question: T3 Code lets a thread move only between Claude instances that share one config folder, and an instance can
carry its own token ([research 03](../research/03-t3-code-instances-and-switching.md)). How are the four plans signed
in?

Answer: I chose one setup-token per plan, used on every machine. The agent recommended the same.

I run `claude setup-token` four times, once a plan. Each one-year token goes to 1Password and becomes that
instance's `CLAUDE_CODE_OAUTH_TOKEN` on every machine. All four instances stay on the shared `~/.claude`.

Rationale: four sign-ins in all, no refresh chain to race, threads resume across plans, and every plan has the same
skills and plugins. Accepted: no Remote Control or claude.ai connectors on those instances, and usage may be known
only when a limit is hit. A token a machine means up to twenty sign-ins for the gain of revoking one machine alone.
A folder a plan with a browser sign-in ends after about four weeks, and its threads cannot resume across plans.
One token on several machines at once is not confirmed by Anthropic's docs; nothing rotates, and the first night's
use is the test.

Reverse: give a plan's instance a `homePath` and a browser sign-in, and remove its token.

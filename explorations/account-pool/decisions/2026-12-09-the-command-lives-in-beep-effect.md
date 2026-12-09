---
type: Decision
title: "The manifest and the enroll command live in beep-effect; the skill and docs live here"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Command in beep-effect, skill and docs here"
  - "Everything in this repository"
  - "Settings in the T3 Code fork only"
recommended: "Command in beep-effect, skill and docs here"
answer: "Command in beep-effect, skill and docs here"
---

Question: where do the manifest (accounts, order, machines, MCP servers) and the enroll command live?

Answer: I chose the command in beep-effect, the skill and docs here. The agent recommended the same.

Rationale: beep-effect owns `beep accounts`, the fleet's SSH wrappers and `/auth-environments`, which the new
command replaces. This repository gets the skill and the page that tell an orchestrator what the pools are and the
policy. A command here would copy the host routes into an app repository. Settings shipped with the fork alone
leave secrets and sign-ins without a route, and make every change a fork release. The manifest holds short account
names only.

Reverse: move the command; the manifest's shape does not change.

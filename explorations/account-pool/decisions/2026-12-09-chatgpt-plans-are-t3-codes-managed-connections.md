---
type: Decision
title: "Each ChatGPT plan is a managed connection in T3 Code"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "T3 Code's managed ChatGPT connection"
  - "Shadow homes with device-code sign-in"
  - "DankStation and two workers only"
recommended: "T3 Code's managed ChatGPT connection"
answer: "T3 Code's managed ChatGPT connection"
---

Question: each ChatGPT plan needs its own sign-in on each machine, since OpenAI says never to share one `auth.json`
across machines. Which route?

Answer: I chose T3 Code's managed ChatGPT connection. The agent recommended the same.

Two Codex instances a machine in managed mode. I sign in once for each instance in T3 Code's own page, and T3 Code
stores and refreshes the tokens itself under a lock.

Rationale: no device code and no SSH session, and the refresh is T3 Code's, not a CLI's that two processes can
race. Shadow homes with device-code sign-in also serve the bare `codex` CLI, at a YubiKey touch a host and a code a
sign-in. Signing in on three machines only was the smaller evening; I want every machine.

Reverse: change an instance's `setupMode` to `existing` with a shadow home, and sign it in by device code.

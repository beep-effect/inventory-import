---
type: Decision
title: "The first goal enrolls the four machines that have 1Password"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The four with 1Password now"
  - "All five that answer"
  - "DankStation and tbk-worker first"
recommended: "The four with 1Password now"
answer: "The four with 1Password now"
---

Question: six T3 Code machines are linked. DankStation, beep-worker, dankserver and tbk-worker have the `op` shim
and read `BEEP_SECRETS`. tom-pc-1-wsl has no 1Password CLI, and grok-bot-vm did not answer
([the probe](../research/01-current-state.md)). Which machines does the first goal enroll?

Answer: the four with 1Password now: DankStation, beep-worker, dankserver and tbk-worker. "I chose; the agent
recommended the same."

Rationale: on these four a token is only ever a 1Password reference, so one rule holds everywhere. Deferred, with
the reason: tom-pc-1-wsl has no `op` and runs Node 24.22.1 against the pinned 22.23.4, and grok-bot-vm was
unreachable; each joins with the same enroll command once it has the `op` shim and the pinned toolchain. Rejected:
enrolling tom-pc-1-wsl now with its write token as a raw value in a file; starting with two machines only.

Reverse: enroll a deferred machine by adding its principal and running the enroll command there, or remove a
machine's file and revoke its principal.

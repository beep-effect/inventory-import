---
type: Decision
title: "grok-bot-vm gets its principal now and is enrolled when it is next awake"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Principal now, enroll when awake"
  - "I'll wake it now"
  - "Leave grok-bot-vm out"
recommended: "Principal now, enroll when awake"
answer: "Principal now, enroll when awake"
---

Question: Benjamin asked for tom-pc-1-wsl and grok-bot-vm to be enrolled next. grok-bot-vm is asleep and does not
answer: it is an attended VM that sleeps when the Grok Bot computer view closes, so it can be neither surveyed nor
enrolled now. What is done for grok-bot-vm?

Answer: its principal now, its enrollment when it is awake. "I chose; the agent recommended the same."

Rationale: one beep-effect pull request adds its write principal beside tom-pc-1-wsl's, so the deploy happens once
and the token waits in Alchemy state. When Benjamin next opens the Grok Bot computer view he says so; the agent then
surveys the machine (1Password, Node, Bun) and enrolls it. How that machine reads its token is asked then, once the
survey says what it has. Rejected: waking it now, which is Benjamin's to do at his screen; leaving it out, which
would mean a second deploy later for one name.

Reverse: revoke the principal in beep-effect's cache Worker; nothing on the machine has changed until it is
enrolled.

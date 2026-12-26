---
type: Decision
title: "An erased session also leaves the copies of what was sent"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, at its next send"
  - "No, leave them"
  - "Only with a command by hand"
recommended: "Yes, at its next send"
answer: "Yes, at its next send"
decides: goals/agent-threads#5
reversal: "Stop clearing the copies; what was cleared by then comes back only from the original transcript."
---

# An erased session also leaves the copies of what was sent

**Question.** Each capturing machine keeps a copy of what it sent, with secrets stripped, in its `sent/` folder. An
erase removes a session from the shared store and leaves those copies. Should the session go from them too?

**Answer.** I chose; the agent recommended the same. Each machine removes the session from its `sent/` folder the next
time it sends.

**Rationale.** Erased then means gone from every copy that the record made. Left in place, a rebuild from that folder
would show the session again. A command to run by hand would be forgotten on some machine.

**What follows.** The original transcripts stay untouched. A machine that does not send keeps its copy until it does.

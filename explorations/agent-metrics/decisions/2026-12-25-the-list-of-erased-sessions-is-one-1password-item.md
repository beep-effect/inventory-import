---
type: Decision
title: "The list of erased sessions is one 1Password item that each machine reads"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "One 1Password item"
  - "The erase copies it over SSH"
  - "I copy the file by hand"
recommended: "One 1Password item"
answer: "One 1Password item"
decides: goals/agent-threads#5
reversal: "Pass the same list another way; its entries and the refusals stay as they are."
---

# The list of erased sessions is one 1Password item that each machine reads

**Question.** An erased session can go on being written, and its next lines would be sent again. One machine captures and
sends, another rebuilds and erases, and the live Worker has no way to pass a list on. How does the list of erased
sessions reach the machine that captures?

**Answer.** I chose; the agent recommended the same. The erase writes the identifiers of the sessions to one 1Password
item, and each machine reads it before it sends or rebuilds.

**Rationale.** Neither machine has to reach the other, and more machines can join. Copying over SSH fails while the
other machine is off. Copying by hand lets the next lines be stored again until I do it.

**What follows.** If 1Password cannot be read, nothing is sent and the runs wait on the machine. The list is private and
never enters this repository.

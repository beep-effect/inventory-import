---
type: Decision
title: "A failed tool call's output is left unredacted, and documented"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/blind-secret-capture#5
options:
  - "Accept and document"
  - "Pipe every Bash command"
recommended: "Accept and document"
answer: "Accept and document"
---

# A failed tool call's output is left unredacted, and documented

## Question

Claude Code cannot change a failed tool call's output, so a Bash command that exits non-zero shows its output as printed. What is done about it?

## Answer

I chose to accept and document it; the agent recommended the same. The capture commands print only fixed messages when they fail. The gap is written in the step note and the hook's documentation.

## How to reverse

Rewrite every Bash command so its output passes through the redactor, changing how every command's output and exit code behave.

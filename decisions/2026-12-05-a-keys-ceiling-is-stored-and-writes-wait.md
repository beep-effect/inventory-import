---
type: Decision
title: "A key's ceiling is stored, and writes wait"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Admin picks; writes wait"
  - "Read only for now"
  - "Build editor writes now"
recommended: "Admin picks; writes wait"
answer: "Admin picks; writes wait"
decides: goals/better-auth-plugins#17
---

# A key's ceiling is stored, and writes wait

**Question.** An admin picks a key's ceiling, viewer or editor, but no route yet lets a key change items. What does an editor key do today?

**Answer.** I chose Admin picks; writes wait. The agent recommended the same.

**Rationale.** The ceiling is stored as chosen. Every key reads items now, and an editor key gains writes only when a write route for keys is built and named. A personal key never exceeds its person's role.

**Reversal.** A later decision can name the write routes an editor key may use.

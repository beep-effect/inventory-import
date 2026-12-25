---
type: Decision
title: "A secret erased by its fingerprint has at least 8 bytes"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "At least 8 bytes"
  - "Any length, with a warning"
recommended: "At least 8 bytes"
answer: "At least 8 bytes"
decides: goals/agent-threads#5
reversal: "Lower the limit in the fingerprint command; nothing stored changes."
---

# A secret erased by its fingerprint has at least 8 bytes

**Question.** A short value also turns up by chance inside ordinary words, and each place it is found removes that piece
of the stored session. How short may a secret be when I erase it by its fingerprint?

**Answer.** I chose; the agent recommended the same. At least 8 bytes, the limit that the secret stripping uses now.

**Rationale.** A four-digit code would take unrelated parts of many sessions with it, and that cannot be undone.

**What follows.** For anything shorter, I erase the whole session instead.

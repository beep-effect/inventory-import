---
type: Decision
title: "Operator recovery signs the recovered member out everywhere"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Sign the member out everywhere"
  - "Keep the member’s existing sessions"
recommended: "Sign the member out everywhere"
answer: "Sign the member out everywhere"
decides: goals/better-auth-plugins#6
---

# Operator recovery signs the recovered member out everywhere

**Question.** When a named Inventory operator verifies a member’s identity and resets a lost authenticator because all recovery codes are gone, what happens to the member’s sessions?

**Answer.** I chose “Sign the member out everywhere.” Clear their trusted browsers as well, so a lost device cannot keep access. Other members on a shared browser stay signed in. The agent recommended the same.

**Rationale.** A recovered member must establish a new session on every browser, including a browser that previously earned authenticator trust. The reset applies to the member’s account across organizations. Other accounts keep their own sessions and trust, even on the same device. The operator’s identity check and Activity entry remain part of recovery.

**Reversal.** A later decision can allow some of the recovered member’s sessions to survive and specify how an operator identifies them.

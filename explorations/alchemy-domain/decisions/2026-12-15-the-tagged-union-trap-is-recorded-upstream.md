---
type: Decision
title: "The tagged-union trap of the library's loader is recorded upstream"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Record it, keep workaround"
  - "Patch the library"
  - "Add a repository law"
recommended: "Record it, keep workaround"
answer: "Record it, keep workaround"
---

Asked in #1879 (move 5, the suggestion pass).

**Question:** `@alchemy.run/domain` takes any function carrying a string `tag` for one of its own classes, and every
Effect 4 tagged-union schema carries one. The suggestion saga listed its outcome union raw, so the explorer read every
other `_tag` union of the model as that outcome, and nearly every rule went unread. The saga now lists it behind
`S.suspend`. What should the repository do about the trap?

**Answer:** I chose to record it as an upstream finding and keep the workaround; the agent recommended the same. The
note is [docs/upstream-tagged-union-taken-for-a-class.md](../../../docs/upstream-tagged-union-taken-for-a-class.md),
and the workaround stays in `SuggestionPass.saga.ts` with its comment.

**Why:**
- The fix belongs in the library, and the patch set stays small.
- Rejected, patch the library: it protects every model now, but it is one more patch to carry until a re-pin.
- Rejected, a repository law: cheap, but it catches only the forms anyone thinks of.

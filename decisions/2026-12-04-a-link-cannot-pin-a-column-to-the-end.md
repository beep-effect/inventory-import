---
type: Decision
title: "A link cannot pin a column to the end: the key is refused with a note"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Refuse it, with a note"
  - "Keep it, offer Unpin"
  - "Keep it as it is"
recommended: "Refuse it, with a note"
answer: "Refuse it, with a note"
---

# A link cannot pin a column to the end: the key is refused with a note

**Question.** A person can pin a column to the start only, but a link may still say `pin=<column>.end`, which the
table read before the handling slice. Such a column was held at the end and its menu offered no Unpin and no Move,
so the person could not undo it. What does such a link do?

**Answer.** I chose that it is refused with a note. The agent recommended the same. The key is not applied and the
address note names it, as it does for a width out of range or a column that does not exist. A table's own
definition may still hold a column at the end.

**Rationale.** It matches the rule that a person does not pin to the end, and it leaves no state a person cannot
leave. Keeping the pin and adding Unpin would keep pinning to the end as something only a link can do; keeping it
as it was leaves a column stuck.

**Reversal.** A new decision that lets a person pin to the end, with its menu entries.

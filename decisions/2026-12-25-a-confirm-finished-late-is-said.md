---
type: Decision
title: "A confirm that was finished late is said to the person"
date: 2026-12-25
state: answered
chose: orchestrator
asked: delegated
options:
  - "Say it when it was finished more than a minute after the press"
  - "Say it whenever someone other than the press's own request finished it"
  - "Say nothing"
recommended: "Say it when it was finished more than a minute after the press"
answer: "Say it when it was finished more than a minute after the press"
decides: goals/alchemy-domain-uptake#3
governs:
  - packages/catalog/domain/src/Confirm/CutOffConfirms.handler.ts
---

# A confirm that was finished late is said to the person

**Question.** A confirm whose request is cut off after the catalog's model took it is finished by the server: by the
next read of the import, or by the schedule once the press is a minute old. The person who pressed Import got no
answer, and until now nothing told them afterwards that the import went in later than they pressed. It touches every
item of the import (155 in the sample). When a take-back is finished this way, the Result step and Activity say so
([decision](2026-12-10-a-cut-off-take-back-is-finished-and-said.md)). What does the person read after a confirm?

**Answer.** The orchestrator, to whom Benjamin delegated the choice, took the recommendation. A confirm finished more
than a minute after the press is said in two places. The Result step reads "The import of items_messy.csv took longer
than usual and has now finished: created 155 items." for as long as the import stands. Activity holds a second line
beside the import's own, "Finished an import late", with the counts, the person who pressed Import and the time it was
finished. A confirm finished within the minute says nothing extra.

**Rationale.** A minute is how long the schedule already leaves a confirm to its own request, so one number decides
both. Within it the person is most likely still watching the import being written, and a page reloaded during a slow
confirm sees it finish: a line about a delay would worry them about nothing they noticed. After it they have
probably left the page, and items appear that they last saw unconfirmed. The import's own line keeps the time of the
press, so the second line is the only place that says when the items arrived. The Result step reads that line, so no
column was added to the stored confirm.

The words do not claim an interruption, as the take-back's do. The server finishes a press once it is a minute old,
whether its request was cut off or is only slow, and it cannot tell the two apart. "Took longer than usual" is true of
both.

**How to reverse.** A new decision. The confirm's write itself is unchanged by this one, and a line already in Activity
stays as it was recorded.

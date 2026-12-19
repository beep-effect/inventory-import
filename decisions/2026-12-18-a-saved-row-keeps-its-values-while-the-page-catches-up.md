---
type: Decision
title: "A saved row keeps the typed values, with no new sentence, until the page catches up"
date: 2026-12-18
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#4
options:
  - "Keep showing, ask again"
  - "Say it is still saving"
  - "Offer Try again"
recommended: "Keep showing, ask again"
answer: "Keep showing, ask again"
---

Asked for web-31, whose brief left this sentence to me.

**Question:** after Save, the dialog closes and the row shows the typed values while the page catches up. If the page
has still not caught up after the wait (`ConsistencyTimeout`, about ten seconds), what does that row say?

**Answer:** I chose that it keeps showing the typed values and says nothing new, while the page asks again in the
background until the stored values arrive; the agent recommended the same. It is the rule of
[the Result step's slow write](2026-11-30-a-slow-write-keeps-saying-writing-your-items.md).

**Why:** a slow write is not a failure, and the person can do nothing with a sentence about it. Rejected: a line
"Still saving…", one more sentence for a case nobody can act on; and an error with Try again, which calls a save still
running a failure.

---
type: Decision
title: "Activity, Imports shows every confirmed import, so the Upload step's note about older imports is true"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Show them in Activity"
  - "Change the sentence"
  - "Leave it for now"
recommended: "Show them in Activity"
answer: "Show them in Activity"
---

**Question (a review comment on pull request #915):** on the Upload step, when more imports exist than the short list
shows, a note reads "N older imports are listed under Activity, Imports." Activity's Imports table shows the same
capped rows and says the older ones are "not listed", so the note sends the person to a list that does not have them.
What should happen?

**Answer:** show them in Activity. I chose; the agent recommended the same (by dialog, 2026-12-03).

**Why:** nothing a person imported should be out of reach. With every confirmed import listed under Activity,
Imports, the Upload step's note is true as it reads today, and an older import's result can still be opened.

**Rejected:** changing the sentence to say the older imports are not listed (the smallest change, but an older
import's result stays unreachable from any screen); leaving it for now.

**What it changes:** the server's list of past imports is paged, or its cap is lifted for Activity, and Activity's
table shows every confirmed import. No stored data changes. It is older than step 12 of `goals/ui-grammar`, whose
pull requests only move code, so it is built as its own row of that goal's plan after step 12 closes, and seen on
screen with more imports than the short list holds.

**To reverse:** a new decision that supersedes this one; the sentence then changes instead.

---
type: Decision
title: "what Edit again keeps after someone else's save"
date: 2026-11-29
state: answered
---

A product decision of `goals/forms`, found while step 6 (the item editor) was seen on screen. Asked by dialog, the
recommended option first.

- Question: when someone else saved the item first and I press "Edit again", the form reopens with everything I had
  typed, boxes I never touched included (seen: Qty on hand read 3847 while Marcus had just stored 3848), under a
  notice saying "Here is the item as it is now". Saving there would store 3847 over Marcus's 3848 without a word.
  Main does the same. What should "Edit again" keep?
- Options: only my changes; their values, start over; leave as it is and correct the notice's words.
- Answer: "Only my changes". I chose; the agent recommended the same.

A box I changed keeps what I typed. A box I left alone shows the other person's new value. Nothing of theirs is
overwritten unless I typed over that same box. It is built as its own step after the item editor's (step 6a of the
plan), with its own pull request. No stored data changes by the decision itself.

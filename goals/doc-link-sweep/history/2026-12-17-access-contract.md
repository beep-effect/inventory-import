---
type: History
title: Access contract review
description: The first two readings of the access contract and the links chosen for the six disagreements.
---

# Access contract review

At `12fb4e6f3e`, both readers covered the same 173 items in 39 batches.
The review made 78 calls in 26 minutes 1 second. The readers agreed on
100 edits and split on six other blocks. None required escalation.

The edits connect 41 schemas to their encoded forms in both directions.
The remaining 24 blocks explain relationships in the API, services,
values and tests. The add-person problem now names all three reason codes,
including the case where another request removed the member during the add.

On the six splits, the group payload and defined role overviews link to the
stored role that limits permissions. The session helper links to the state
that has an actor. The reader constructor links to the preference resolver.
The contract and demo tests link to the schemas whose wire formats they check.

A source comparison found no changes outside JSDoc in the 30 TypeScript
files. Each of the 82 missing directions has a leading see tag naming the
requested target. Independent verification of the edits is pending.

## First verification

All four required checks passed on `825001baf1`. The full reread took
21 minutes 35 seconds and made 76 calls. Both readers covered all 173 items.
Verification matched the verdict pairs, block hashes and 63 source and target
files. All 82 required companion links were present. Of the original 106
findings, 103 cleared. Three remained open and three were new. None escalated.

Both readers wanted a concrete identifier comparison, a link from preference
selection to reader creation and a link to the local test accounts. On the
three splits, the edits connect the middleware to the locale it supplies,
the account without an active member to its organization choices, and the
encoded session to the encoded actor. These six edits await a second reread.

## Second verification

All four required checks passed on `380b5708fe`. The reread took 7 minutes
52 seconds and made 14 calls. Both readers covered all 173 items. All six
previous findings cleared, all required companion links remained present
and no finding reached escalation.

The readers split on one new block. The encoded settings link explains
which fields can be null. The revised details also link to
`ReaderSettings.preferences` and explain how it chooses a language and
time zone when the saved values are null. This edit awaits verification.

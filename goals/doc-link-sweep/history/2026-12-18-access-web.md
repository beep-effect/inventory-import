---
type: History
title: Access web review
description: Independent readings of session, sign-in, people and access screen documentation and the first corrections.
---

# Access web review

At `b756606f72` the two readers made 460 calls across 230 batches.
All 1,013 item IDs and ranges matched the archived inventory of 228 modules.
Verification matched 367 source and target hashes, every block hash and
both verdicts per item. The local archive of the receipts and log has
SHA-256 `12412e8e81c78ce269cd7b3e854f82be3f7384aade21f94136053d866671654b`.

Both readers requested edits on 410 blocks. They split between an edit
and a standalone description on 76 more. None reached escalation.
The 486 findings include 46 missing directions between 23 schemas
and their encoded types across 18 files.

## First corrections

The edits cover all 486 blocks and the reciprocal purpose on
`Message.Encoded`. The sign-in events describe steps on the card.
The comment for `onBoxes` moved out of the imports to the helper.
The session documentation distinguishes the old member finishing work
from the later phases that block writes during a switch.

Rebuilding the Better Auth documentation index made nine imports resolve.
The form description links the selected form and the panels that display
alternate methods because the private credential section has no record.
All seven package checks reported zero findings. Bun produced identical
output before and after editing all 201 TypeScript and TSX files.
The new revision still needs independent review.

## Reread at `90a9e5ecb0`

All four required checks passed. The runner rejected the first reader's
ballot for `DemoFragment.browser.ts` after 65 minutes. The saved readings
included 85 new pairs covering 382 distinct items. The resumed run took
85 minutes and made 272 additional calls on the same revision.

Both readers covered the same 1,013 IDs. All 367 source and target hashes,
1,013 block hashes and verdict pairs matched. All 46 required companion
directions cleared. Of 486 findings, 459 cleared and 27 remained. Another
66 were new. Both readers requested edits on 40 of the resulting 93 items
and split on 53. None reached escalation. The local archive of both logs
and the receipts has SHA-256
`73737fab39137495e337e73e6f287c965a5401111ea5bf8a66b88877c44c872c`.

The follow-up covers those 93 blocks in 60 files. Both readers requested
removal of a detached summary above `decodeSession`. Its attached block
still links `SessionState` and retains the converting category. Compare
that block by hash in the next inventory because the duplicate used the
same declaration ID with a different ordinal. The other edits distinguish
the events a form accepts, the conditions for retrying a grant and the
values used by session, team and people views.

## Reread at `d32d8fa641`

All four required checks passed. The Fable subscription reached its limit
after 56 minutes. The other three subscriptions also reported limits. A
local launcher selected Opus 5.5 at medium effort for the remaining calls.
The same runner checked isolation, model attribution and ballot coverage.
After 41 minutes it rejected reader 2's ballot for `SocialSignIn.atoms.ts`.
The last run took 27 minutes and made 61 calls. The 460 saved readings
include 166 reused readings, 157 new Fable readings and 137 Opus readings.

Both readers covered 1,012 items. All 367 source and target hashes and
1,012 block hashes matched. The attached `decodeSession` block kept its
hash when the detached summary was removed. Of the 93 previous findings,
91 cleared, one disappeared with that summary and one reached escalation
on `codeProblemOf`. Another 62 findings were new. No required companion
directions were missing.

Of the 63 open items, both readers requested edits on 27 and one reader
requested an edit on 34. On the private test helpers `saved` and `entering`,
the readers chose different labels (`Keep` and `Standalone`) but both
recommended leaving the text alone. The original receipts retain those
disagreements. The local archive of receipts and logs has SHA-256
`4a0f80abc95b59a9bb867c5754b6efc4fc3b5458e8e52facfd3b526475cb69a0`.

The request to move the `Intent.Encoded` cross-reference was already
satisfied. Its only `@see` links to `Intent` with the requested purpose
and precedes `@category models`. The original block hash matched, as did
the hashes of both private helpers. All three remain unchanged.

Benjamin chose both links for `codeProblemOf` after three rounds.
`ChunkNotLoaded` always selects `Reload`. Only the `Check` caller uses
`checkFailureOf` to select a fallback for the code’s purpose. The `Send`
and `SecondFactor` callers supply `SendFailed` and `SignInFailed` respectively.

The follow-up changed 60 blocks in 38 files. The baseline hashes and
UTF-16 ranges matched, text outside the blocks stayed unchanged, and Bun
produced identical runtime output. All seven package documentation checks
returned zero findings. The new revision still needs independent review.

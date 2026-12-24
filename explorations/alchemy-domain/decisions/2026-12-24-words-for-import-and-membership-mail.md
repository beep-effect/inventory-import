---
type: Decision
title: "Words for import and membership mail"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
governs:
  - apps/model/src/NoticeWords.rules.ts#importWords
  - apps/model/src/NoticeWords.rules.ts#membershipWords
  - packages/kernel/src/Notice.catalog.ts#noticeTexts
options:
  - "Approve as shown"
  - "Approve, and add the file name"
  - "Change the wording"
recommended: "Approve as shown"
answer: "Approve as shown"
---

## What do the notices say?

Use the organization's display name from a lookup scoped to that organization. Omit the file name,
other people's names and row contents. These examples show the approved subjects and full messages.
The [recipient and timing decision](../../../decisions/2026-12-23-the-confirmer-receives-the-import-correction.md)
and [sender decision](2026-12-24-inventory-sends-automatic-notices.md) apply. Delivery stays off.

### Your import is complete

```text
Your import in Example Works (test) is complete.

Imported 155
Updated 0
Already there 0
Not imported 45
All 200

Open the Result step in Inventory to see why 45 rows were not imported.

This is an automatic message. Replies are not read.
```

Show all four final counts and their sum. For one row use “why 1 row was not imported”.
For zero omit the sentence about opening Result.

### Correction to your import result

```text
The import you confirmed in Example Works (test) on December 24 at 14:05 UTC was taken back.

Removed 154
Restored 0
Kept 1

Inventory kept 1 item because it changed after the import.

This is an automatic message. Replies are not read.
```

Use the time of the original confirmation in UTC, with the month spelled out and the time on a
24-hour clock. Kept includes changed creations and changed replacements. For several use
“Inventory kept 2 items because they changed after the import.” with the actual count. For zero
omit that sentence.

### You’ve been added to an organization in Inventory

```text
You’ve been added to Example Works (test) as an Editor.

Sign in to Inventory with this email address. If another organization opens, choose Example Works (test) in the sidebar.

This is an automatic message. Replies are not read.
```

Use “an Admin”, “an Editor” or “a Viewer” according to the role recorded when the person joined.

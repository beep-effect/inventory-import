---
type: Decision
title: "Each row of the Items page carries the version an edit of it expects"
date: 2026-12-20
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#4
options:
  - "Version on each page row"
  - "Ask when the editor opens"
recommended: "Version on each page row"
answer: "Version on each page row"
---

Asked when move 4's edit delivery (slice 4) was designed, for catalog-31 and web-31, after
[the Items page sends EditItem itself](2026-12-18-the-items-page-sends-edititem-itself.md).

**Question:** `EditItem` checks the edit against the item's opaque version (`expect`, such as `confirm/row/part`), not
the row's revision number, and the page does not carry that version today. How does the editor get the version it
edits?

**Answer:** I chose the version on each page row; the agent recommended the same. `ItemsPage` answers each row with its
version, read in the same statement as its values, so an editor never pairs a row with a later version. The legacy
`StoredItem` stays as it is.

**Why:** one read gives the values and the version they belong to. Rejected: a second query when the editor opens,
which adds a wait to every open and a moment where the two can disagree.

---
type: History
title: "Step 5, access-host's unchecked ledger emptied"
description: How access-host's four unchecked places, each a query's request, took their checks back in step 5 of reference-grade.
from: goals/reference-grade
---

# Step 5: access/host, 2026-12-03

Four places, each the request a query or a write is handed, now made with their checks on: `MemberIn` and `Chosen` in
`MemberDirectory.adapter.ts` (a member's own ids; the signed-in user's id and active organization), `Scope` in
`PeopleStore.adapter.ts` (an organization and a member id) and `Guarded` in `internal/auditLine.ts` (an activity
line and a member id). Each is built from values already typed by the very schemas its fields hold, so nothing is
refused that was not; a refusal, were one possible, would now come at the make rather than at the statement's encode.
The package's `ledgers/unchecked.json` is gone.

Checked: access-host's type-check and its 76 tests, and `bun run unchecked:check`. Nothing a person sees changed.

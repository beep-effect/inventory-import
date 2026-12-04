---
type: History
title: "Step 13: access's stores on Drizzle"
description: "What step 13 of goals/drizzle moved to Drizzle in access-host (four stores, every read and write), how each batch kept its statements and its order, what changed outside the stores, and what was checked and what was not."
---

# Step 13, 2026-12-03: access's stores on Drizzle

The plan named three stores, `PeopleStore`, `MemberDirectory` and `AuditTrailStore`. `access-host` holds a fourth,
`ReaderPreferences` (a person's language), added after the packet was written; the acceptance line asks for every
store of `access-host`, so it moved too. Nothing of the four stays hand-written.

## What moved

- **Reads** run through `Drizzle.query`, still inside `SqlSchema.findAll`, `findOne` and `findOneOption`, so every row
  decodes through the same row schema as before. `internal/reads.ts` binds `Drizzle.query` to the store's `Drizzle`
  once, where its Layer is built, so a port method asks for no service. `readRefused` now reads a `D1Error` too: at
  `execute` it is "read", the person's `StorageUnavailable`; at `encode` or `decode` it dies, as a `SchemaError` does.
- **Writes** are built with `Drizzle.statement` and sent in the same `D1.batch` calls, in the same order:
  - `PeopleStore.add`: the member's insert (`ON CONFLICT (organizationId, userId) DO NOTHING RETURNING id`) and its
    audit line.
  - `PeopleStore.setRole`: the role lines first, one `INSERT INTO activity … SELECT` over a `UNION ALL` with one select
    per role the member may hold as the batch lands, then the guarded update. The last-admin guard is an `EXISTS` over
    `member` aliased `admin`, where the raw SQL relied on the inner unaliased `member` shadowing the outer one.
  - `PeopleStore.remove`: the audit line, then the unlink, under one condition.
  - `ReaderPreferences.save`: the user's language, through the current membership's `userId`.
- **The audit line** (`internal/auditLine.ts`) is an `INSERT INTO activity … SELECT … FROM member` built with Drizzle.
  Its guard now applies to the member's own row in the outer select, where it was an `EXISTS` over the same row: the
  outer select already names the one row by `(organizationId, id)`, so the line is written in exactly the cases it was.
  `PersonAdded`'s guard (that row exists) is the outer select itself, so it has none.
- `json_object(…)` for an audit fact, `coalesce(user.name, member.name)` for a name, `lower(user.email)` for the
  account lookup and the scalar subqueries stay as `sql` fragments inside the builders. `lower("user"."email") = ?`, as
  Drizzle writes it, still searches `user_email_lower_idx` (`EXPLAIN QUERY PLAN` on SQLite 3: `SEARCH user USING INDEX
  user_email_lower_idx (<expr>=?)`).

## Outside the stores

- Each store provides `Drizzle.layer` itself, so its requirement is now `D1Client` (and `D1` for a store that writes)
  where it was `SqlClient`. Both Workers already provide `D1Client`: the site through `D1.layer`, the model Worker
  through Alchemy's `SQL.D1Layer`. `apps/model` changed nothing. `makeApp`'s `database` option in
  `apps/inventory/src/server/App.layer.ts` is typed `D1 | D1Client | SqlClient`; it said `D1 | SqlClient`, which hid
  the client every caller's layer already gives.
- `access-host` depends on `@effect/sql-d1` (the catalog pin `@beep/d1` already uses), for the `D1Client` type.
- The fast tests that built the stores over a stub `SqlClient` (`AuditTrailStore.test.ts`, `StorageRefused.test.ts`)
  build them over `D1Client` on a stub binding (`test/support/binding.ts`) that answers no rows or fails. The model
  Worker's `WorkerDatabase.test.ts` stub answers the directory's read through `raw()` for `from "member"`, as Drizzle
  asks for it, where it answered `.all()` for `FROM member`.

## Checked

- `access-host`: type-check, 88 fast tests, 22 slow tests on local workerd (`AccessD1.slow.test.ts` unchanged: adds,
  role changes with three lines, last-admin races, removals, the session over the directory).
- `apps/inventory` and `apps/model` type-check. Slow tests: `MemberStillIn`, `Auth` (the language read and saved),
  `WhenLeft`, `StorageRefused`, `NewestFirst`, `FailedWrites` (29 tests); the model Worker's `SignIn`,
  `SignInDrizzle`, `ModelWorker`, `Database` (13 tests).
- The SQL Drizzle writes for the update, the role lines and the insert was printed once from the builders and read.

## Not checked

- The step's screen walk runs on hosted CI only (Benjamin, by dialog: no local dev server). The Chromium journey
  `journey two-reviewers` already starts from an empty database and signs Marcus in from his account menu; it gained
  one step: after the reloads, Dana takes `items_messy.csv` from the first screen, the review must offer
  "Import 155, skip 45", the confirm "Import 155 items", the Result "Imported items_messy.csv", and the Items screen
  must count "155 items" (printed as `sampleItems` in the journey's JSON). Its outcome is in the pull request's
  "Two reviewers on one draft" job.
- The full `check:changed` after the last law fixes: stopped mid-run for the same reason; hosted CI runs it.
- Anything on a deployed stage.

## For step 14

- Catalog's stores can bind `Drizzle.query` the same way; `internal/reads.ts` is access-host's own, so catalog gets
  its own copy or the driver gains a bound reader (`Drizzle.reads`), which would be a change to `@beep/d1`.
- An `INSERT … SELECT` needs `.as("<column>")` on each `sql` field, or Drizzle's types refuse it.
- A store that provides `Drizzle.layer` itself changes its requirement to `D1Client`; a composition typed narrower
  than `D1.layer` (as `makeApp` was) has to name it.

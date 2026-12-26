---
type: History
title: The tests' own database
description: Why the app's slow tests went over the ceiling in the measured week, and what made each statement cheaper.
---

# The tests' own database

## What failed

The measured week began at 2026-12-25T15:49:37Z. By 2026-12-26T10:26Z the fourth set of the app's slow tests had gone
over 300 seconds in two of 26 merge groups (307 and 317), and its p95 there was 307. Every other job kept to the
ceiling. So the week starts again after this change lands.

Dealing the files again would not have been enough. The four sets are about equally full (medians of 210 to 245
seconds), and a fifth set would be a 42nd job in a merge group, one more than Benjamin allowed.

## Where the time went

A CPU profile of `TakeBackBatch.slow.test.ts` gave 5.8 of about 12 seconds to one function, Miniflare's
`receiveReply`. wrangler's `getPlatformProxy` hands Node a proxy of the D1 binding. On that proxy `prepare`, `bind`
and the first use of each method are requests of their own, and each one stops Node's whole thread until workerd
replies. Only the statement itself is asked without waiting.

## What changed

`D1Test` opens its database through `packages/drivers/d1/src/internal/localDatabase.ts`. In Node, `prepare` and `bind`
keep the SQL and the values. Running a statement or a batch sends one request to a small Worker beside the database,
which prepares, binds and runs on workerd's own binding.

| Four files, three workers, the same machine | Seconds |
| --- | --- |
| Before | 139 |
| After | 93 |

The files are TakeBackBatch, TakeBack, Imports and Auth, and their 41 tests pass both ways. The machine was shared,
so the hosted run says what a set gains.

## What a test can still rely on

`LocalDatabase.slow.test.ts` gives the same 52 uses, in the same order, to this database and to wrangler's proxy, and
compares everything but the timings. They cover text that is not SQL, an unknown table, too few and too many values,
each kind of value, broken constraints, a batch refused part-way with the rows after it, and `changes`, `rows_read`
and `rows_written`. Messages and causes are the same.

- **Bad SQL fails when the statement runs, not at `prepare`.** The proxy did the same, and so does D1 in production.
- **A value D1 cannot take is refused by `bind`, at once**, not when the statement runs. The first version of this
  change refused it late, so a batch that dies in production was a failure a test could recover from. The review found
  it. Any value but text, a number, true, false or null is now shown to workerd's own `bind` first, and the comparison
  tells a use that threw from one whose answer failed. It fails when that call is taken out.
- **Statements sent together run one at a time, in the order they were sent**, as one D1 database runs them. A second
  test sends 20 at once.
- `exec`, `withSession` and `dump` are still the proxy's.

## Found on the way

- `make-migrations --check` runs `D1Test` in Bun. Miniflare's `dispatchFetch` depends on undici, which Bun replaces, so
  it looked up the Worker's made-up host name. Three tests in `MigrationCommands.slow.test.ts` caught it. The requests
  now go to the address Miniflare listens on.
- `turnAfterIdle` stays, with its reason brought up to date, as
  [its decision](../../../decisions/2026-12-01-the-50000-row-confirm-test-gets-240-s-and-a-turn-before-a-late-statement.md)
  says. It may no longer be needed: the requests now use Node's own `fetch`, whose
  undici (6.29.1) gives the event loop a turn itself before it reuses an idle socket. With the loop held for 3, 5, 14,
  14.9, 15, 15.1, 16 and 20 seconds and `turnAfterIdle` taken out, the next statement was answered each time.
- The production bundle's check knew the test database by the word `getPlatformProxy`, which `D1Test` no longer holds.
  A message of the new file is now one of its markers.

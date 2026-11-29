---
type: Research
title: "TestClock: an inventory of places to use it"
description: "31 places to act on: 14 tests that wait on real time or fake it by hand (A), 9 timed code paths no test moves time over (B) and 8 reads of time outside Clock that keep TestClock out (C), with 25 look-alikes where TestClock is the wrong tool (D) and 9 places that already use it, swept against main at 0729900d."
from: explorations/effect-test-services
---

# TestClock: an inventory of places to use it

Swept `apps/` and `packages/` (source and tests, not `node_modules`, `dist` or `generated/`) for every signal in
[01](01-the-three-modules.md)'s TestClock table and for retries, timeouts, schedules, polling, debounce, expiry,
sessions, rate limits, stamps on stored rows and ids made from time. Each hit was read and classified. Every
`file:line` below was checked in this worktree.

## Summary

| Class | Count | What it means here |
| --- | --- | --- |
| A | 14 | A test waits on real time or fakes it by hand. 9 need only test changes (TC-1 to TC-4, TC-6, TC-9, TC-10, TC-14, TC-15); 2 wait only on the support change TC-10 (TC-11, TC-13); 3 wait on a C item (TC-5, TC-7, TC-12; TC-12 also on TC-10). |
| B | 9 | Code on `Clock`, `DateTime.now` or Effect timing that no test moves time over. |
| C | 8 | Time read outside `Clock` (`DateTime.nowUnsafe`, an Effect forked on the default runtime, a library's `Date.now`). TC-25 to TC-29 each block an A item; TC-30, TC-31 and D-14 block nothing and only add determinism. |
| D | 25 | Looks like a signal; TestClock is the wrong tool. |
| On TestClock already | 9 | Listed at the end so nobody redoes them. |

Most of the real waits share one cause. The client and the catalog's screens are tested through atom registries
whose effects run on runtimes the test builds outside its own fiber (`provideApi(layer)`, `ManagedRuntime.make`,
`Effect.runPromise`, `Effect.runFork`). The test's `TestClock` reaches them only when the test hands its own clock
to each of those runtimes as a layer. `packages/client/test/Connection.atoms.test.ts:54-69` already does this
(`Layer.succeed(Clock.Clock, clock)`), and its half-minute test runs on TestClock. Three things never follow the
test clock:

- the registry's idle sweep (`defaultIdleTTL`, `Atom.setIdleTTL`), which uses `Date.now()` and `setTimeout`
  (`node_modules/effect/src/reactivity/AtomRegistry.ts:681`, `:688`);
- `Atom.debounce` (`node_modules/effect/src/reactivity/Atom.ts:2336`), on `setTimeout`;
- `Atom.swr`'s staleness, which compares `Date.now()` (`Atom.ts:2532`) with the answer's `AsyncResult` timestamp,
  itself `Date.now()` (`AsyncResult.ts:279`). The client's `freshEnough` runs through it
  (`packages/client/src/Api.atoms.ts:535`).

So a test of what happens after the registry lets an atom go still needs a short real wait or vi's fake timers.
`packages/catalog/web/test/SessionAsked.test.ts:62-69` puts the whole page on vi's fake timers (`setTimeout`,
`clearTimeout`, `Date`), which covers the sweep too; its comment's reason is that waits then rest on the page's own
steps, not on a busy machine.

## Rules and checks that already touch this

- `docs/building.md`, "Tests": "anything timed: the `TestClock`".
- `docs/standards/engineering.md:67-73`: "Anything timed is tested on `TestClock`, never with a real wait. Check: no
  `sleep` or timer in a test." It says itself that the rule is not held, and gives 28 files. Today the count is 31
  test files with a real `Effect.sleep` (plus one fixture, `packages/client/test/Counting.fixture.ts:159`), and 4
  files on vi's fake timers. `packages/tooling/tool/cli/test/PrSession.test.ts:51` is not counted: its live wait is
  deliberate, beside a TestClock adjust.
- `vitest.shared.ts`, `realTime`: a failed test is tried again up to three times, 500 ms apart, and each retry is reported
  (`vitest.retries.ts`). It is used by `apps/inventory/vitest.config.ts:33`, `packages/client/vitest.config.ts:4`,
  `packages/catalog/web/vitest.config.ts:26` and `packages/review/vitest.config.ts:4`. This is Benjamin's
  2026-11-22 decision, "Retry for now, said aloud; remove after TestClock". It comes out in the change that moves
  the last of those tests. Because of the idle sweep above, that is only possible if vi's fake timers count as "not a
  real wait" (open question 1).
- `docs/standards/engineering.md:76-77`: a test never asserts how long something took on the clock; a budget is held
  in processor time (`packages/tooling/tool/cli/test/Startup.test.ts`).
- `docs/laws.md:113`: no `setTimeout` on Workers. `docs/laws.md:135-136`: "time from `Clock` or `DateTime`" is part of
  the enforced profile.
- `tsconfig.base.json:156-157` (`globalDate`, `globalDateInEffect`) and `:166-167` (`globalTimers`,
  `globalTimersInEffect`) are errors everywhere, tests included, with no per-file override (`:101-102`). They do not
  see `DateTime.nowUnsafe()`, `window.setTimeout`, `performance.now()`, `requestAnimationFrame`, or an Effect run on
  the default runtime with `Effect.runFork` or `Effect.runPromise`, and all of these occur in source today (class C
  and D).
- No law under `packages/tooling/tool/cli` refuses `Effect.sleep`, `vi.useFakeTimers` or `DateTime.nowUnsafe`
  (searched `src/` for all three).

## How the tests run

Counted by pattern over each package's `test/`, so the numbers are rough. "plain" is `it(`, `test(` and their
`.each`/`.skip` forms. "layer" counts `layer(` blocks.

| Package | Test files | `it.effect` | `it.live` | plain | `it.prop` | `layer` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| apps/inventory | 53 | 168 | 45 | 21 | 1 | 98 |
| apps/model | 9 | 34 | 0 | 6 | 0 | 2 |
| packages/access/contract | 2 | 3 | 0 | 1 | 1 | 0 |
| packages/access/domain | 7 | 11 | 0 | 8 | 5 | 3 |
| packages/access/host | 7 | 22 | 0 | 3 | 1 | 8 |
| packages/access/web | 1 | 0 | 0 | 1 | 0 | 0 |
| packages/catalog/contract | 10 | 19 | 0 | 3 | 37 | 0 |
| packages/catalog/domain | 47 | 232 | 0 | 129 | 33 | 51 |
| packages/catalog/host | 7 | 17 | 1 | 1 | 2 | 0 |
| packages/catalog/web | 43 | 83 | 124 | 173 | 7 | 1 |
| packages/client | 14 | 4 | 65 | 26 | 0 | 0 |
| packages/drivers/better-auth | 13 | 36 | 0 | 6 | 2 | 5 |
| packages/drivers/d1 | 5 | 31 | 0 | 1 | 2 | 4 |
| packages/drivers/openrouter | 3 | 33 | 0 | 8 | 1 | 28 |
| packages/infra | 7 | 10 | 0 | 39 | 4 | 1 |
| packages/kernel | 6 | 10 | 0 | 11 | 3 | 0 |
| packages/ontology | 9 | 238 | 0 | 10 | 1 | 0 |
| packages/patches | 7 | 19 | 0 | 1 | 20 | 7 |
| packages/review | 11 | 7 | 5 | 89 | 11 | 0 |
| packages/tooling/tool/cli | 72 | 616 | 3 | 257 | 9 | 12 |
| packages/ui | 1 | 0 | 0 | 1 | 0 | 0 |
| packages/usage/contract | 2 | 0 | 0 | 3 | 1 | 0 |
| packages/usage/domain | 8 | 16 | 0 | 13 | 0 | 3 |

Tests that are `it.live` because of time (243 `it.live` in all):

- Every `it.live` in `packages/client/test` (65), `packages/catalog/web/test` (124), `apps/inventory/test/web/session.test.ts`,
  `root.test.ts` and `workspace.test.ts` (35), and `packages/review/test/SavedProgress.test.ts` (5). Each sleeps in
  its own fiber (a `settle` of 10 to 40 ms, or longer waits). Under `it.effect` that sleep would hang on the frozen
  clock. Most of these waits only let async work finish. The timed rules they cross are named in A.
- `apps/inventory/test/server/Telemetry.test.ts:248` (ten real seconds) and `Telemetry.slow.test.ts:47` (the
  exporters' real retries).
- `packages/tooling/tool/cli/test/Vitest.test.ts:86` (a real two-second limit).
- `packages/catalog/host/test/OutcomeRows.property.test.ts:421` (a wall-time budget, D-9).

Tests that are `it.live` for another reason: `apps/inventory/test/web/modelTrace.test.ts:82`, the other five in
`Telemetry.test.ts`, both in `RequestTelemetry.test.ts`, and the other two in `Vitest.test.ts` (real processes).

## A. A test waits on real time or fakes it by hand

| id | file:line | what it is | the TestClock version | size | risk or catch |
| --- | --- | --- | --- | --- | --- |
| TC-1 | apps/inventory/test/server/Telemetry.test.ts:248 | "a collector silent for ten seconds is a quiet 204": waits ten real seconds for `collectorWaits` (`src/server/Telemetry.layer.ts:199`, `HttpClient.timeout` at `:254`), with a 20 s limit | `it.effect`: fork the serve, `TestClock.adjust("10 seconds")`, join, assert 204. Removes 10 s from every fast run | M | `toTracedServe` builds its own runtimes (`src/server/App.layer.ts:231-232`), so the test clock has to be passed in as a layer. Module state `collectorMissedAt` (`Telemetry.layer.ts:87`) carries over between tests in a file. |
| TC-2 | apps/inventory/test/server/Telemetry.slow.test.ts:47 | after a refused connection, the next requests build nothing. It is slow because it waits for the OTLP exporters' real retries. The end of the 30 s window (`Telemetry.layer.ts:139`) is never tested | Adjust past the exporters' retry delays. Then adjust 30 s and show that the collector is tried again | M | Same runtimes and module state as TC-1. The retries come from the library's policy (`effect/src/observability/OtlpExporter.ts:45`). |
| TC-3 | packages/tooling/tool/cli/test/Vitest.test.ts:86 | "stops a run at its limit": a real child process left to run into `limit: 2` (`Vitest.service.ts:106`) | Fork the run, wait live until the stand-in has printed (as `PrSession.test.ts:48-53` does), `TestClock.adjust("2 seconds")`, join | S | It is a real process: adjusting before it has printed tests nothing. The kill check (`kill -0`) stays live. |
| TC-4 | packages/client/test/Connection.atoms.test.ts:82, :107, :155 | three `it.live` tests on `settle` (30 ms, `:39`) and a server that sleeps 1 ms, although `world` (`:54`) already takes a clock | `world(O.some(clock))` under `it.effect`, `tick` in place of `settle`, as the same file's `:189` does | S | `later` (`src/Api.atoms.ts:134`) still forks on the default runtime (TC-26). Its delay is zero, so it runs, but its order against an adjust is not guaranteed. |
| TC-5 | packages/client/test/Model.atoms.test.ts:162, :170 | `withJumps`: vi fake timers with `shouldAdvanceTime`, to make the five minutes of `keepUnwatched` pass (used at `:557`, `:578`, `:718`) | `TestClock.adjust(keepUnwatched + 1 s)` | M | Blocked by TC-26: the five-minute sleep runs under `Effect.runFork` (`src/Api.atoms.ts:174`), which TestClock cannot reach. The registry's 400 ms idle sweep in the same tests stays on real time. |
| TC-6 | packages/client/test/Model.atoms.test.ts:325, :906 | a write sent again after a failure that may pass: real waits through `writeRetry`, 400 ms exponential with jitter (`src/Api.atoms.ts:88-91`) | Give the page's runtime the test clock and adjust past the backoff (up to 1.2 times each step, for the jitter) | M | Jitter reads `Random`: adjust by the upper bound, or seed it. `page()` builds its registry itself, so it needs the clock option `Connection.atoms` has. |
| TC-7 | packages/client/test/Seed.atoms.test.ts:29 | 17 `it.live` tests and 53 real sleeps (server `takes` 10 to 200 ms). "Asked again since a write" compares request times taken with `DateTime.nowUnsafe()` in the test (`:319`, `:332`, `:350`) and in the code | `yield* DateTime.now` and `TestClock.adjust` throughout. The race between "request out" and "write sent" becomes exact | L | Blocked by TC-25: the code stamps `request.at` with `nowUnsafe` (`src/Api.atoms.ts:478`). The idle tests (`idle: 50`) stay on real time. This file is the one most exposed to the retries the standard describes. |
| TC-9 | packages/client/test/SignOut.atoms.test.ts:79, Optimistic.atoms.test.ts:51, Member.atoms.test.ts:27, Paging.atoms.test.ts:25, Answer.atoms.test.ts:24, SignedIn.atoms.test.ts:51 | `settle` waits and stand-in servers that sleep (for example `SignOut.atoms.test.ts:47`, 20 ms) | `provideApi(Layer.merge(layer, Layer.succeed(Clock.Clock, clock)))`, servers that answer at once or on a TestClock sleep, adjusts in place of `settle` | M | The waits past an idle TTL (`SignOut` `:84`, `:91`; `Optimistic` `idleTTL: O.some(20)`, `:187`) cover the registry's sweep and stay real or move to vi. |
| TC-10 | packages/catalog/web/test/support/catalog.ts:88 | `registryFor`, which every catalog screen test builds on: three runtimes, none with the test clock. They are `Effect.runPromise` on the default runtime (`:99`), `ManagedRuntime.make(catalogLayer(client))` for `callWrite` (`:101`) and `ManagedRuntime.make(Layer.empty)` for `fork` (`:102`) | An optional clock merged into all three and into `provideApi(...)`. This one change is what TC-11 to TC-13 wait on | M | `:99` has to become a runtime that can carry the clock. `configureCatalog` is module-wide, so a test that skips the clock gets the last one configured. |
| TC-11 | packages/catalog/web/test/ReviewDraft.test.ts:338 | waits 1,500 real ms for the second try of a save (`callWrite`'s 400 ms exponential with jitter, `packages/client/src/ApiRuntime.runtime.ts:49-50`) | After TC-10: `TestClock.adjust` past the first backoff, then assert the second save | S | Jitter: adjust by 1.2 times the step. |
| TC-12 | packages/catalog/web/test/TabRows.test.ts:586, :592, :757 | 600 and 700 real ms to outlast the take-up's claim (`claimKept`, 500 ms, `src/Draft.atoms.ts:265`). `:757` builds the 30-day notices records from `DateTime.nowUnsafe()` to match the code | Adjust 500 ms. `TestClock.setTime` for the 30 days | M | `:586` and `:592` are blocked by TC-27 (the claim sleeps under `Effect.runPromise` inside a Web Lock); `:757` by TC-29. |
| TC-13 | packages/catalog/web/test: ConfirmDraft.test.ts:69, ReviewHistory.test.ts:69, ResultRows.test.ts:26, RemoveImportAddress.test.ts:37, RemoveImport.test.ts:30, KeptRows.test.ts:137, ItemEditor.test.ts:152, ItemColumns.test.ts:51, ImportViewAnswers.test.ts:23, ImportPage.test.ts:61, DraftRegion.test.ts:61, UploadOwner.test.ts:77, TakenBackWords.test.ts:57, SessionStandIn.test.ts:12 | `settle` (10 to 40 ms) or similar waits in 14 files. Three have a stand-in server that sleeps before it answers (`RemoveImport.test.ts:156`, `ItemEditor.test.ts:257`, `ImportPage.test.ts:81`); the rest only let async work finish | After TC-10: adjusts in place of `settle`, servers on TestClock sleeps. Each file can move on its own | L | `ItemEditor`'s `afterIdle` (80 ms) and `DraftRegion.test.ts:220` (300 ms) wait for the registry's idle sweep and stay real. A file that touches `lastAnswered` also needs TC-28. |
| TC-14 | apps/inventory/test/web/session.test.ts:61, root.test.ts:22, workspace.test.ts:44 | the app's root and session atoms on `settle` (30 to 40 ms), with modules loaded fresh through `vi.resetModules()` | The seam exists: `rootRegistry({ api })` (`src/web/lib/Root.atoms.ts:49`) takes the api layer, so the test clock goes in beside it (`session.test.ts:344` passes a layer already), then adjusts | M | The root registry sweeps idle atoms at 400 ms (`Root.atoms.ts:53`), which stays real. Whether the session's own requests run on that runtime was not checked. |
| TC-15 | packages/usage/domain/test/inProcess.ts:51 | a hand clock: the library's memory host is given a fixed number (`now: () => now`). Crossing midnight is shown only by a slow app test (`apps/inventory/test/server/Assistant.slow.test.ts:229`) | `now: () => clock.currentTimeMillisUnsafe()`, as `apps/inventory/test/server/support/app.ts:154-158` does. Add a fast test: 40 calls, adjust to midnight UTC, the 41st is taken | S | None found: it is the app support's pattern, moved down to the domain package. |

## B. Timed code no test moves time over

| id | file:line | what it is | the TestClock version | size | risk or catch |
| --- | --- | --- | --- | --- | --- |
| TC-16 | packages/catalog/web/src/Upload.atoms.ts:126-127 | each staging request (begin `:283`, chunk `:308`, finish `:332`, through `staged` at `:104-105`) that fails on the network or the server is tried three more times, 400 ms exponential. No test fails one of them for a reason that may pass | A stand-in that fails twice and then answers: adjust 400 ms and 800 ms, the upload goes on. A final refusal is not tried again | M | Needs TC-10's clock in the upload's runtime. The upload reads in a worker; only the sending part is testable here. |
| TC-17 | apps/inventory/src/server/RequestTelemetry.service.ts:149-150 | the flush after an answer is bounded (2 s for spans, 4 s for closing) so that a silent collector holds `waitUntil` for seconds at most. Untested | A collector that never answers: fork the `done`, adjust 6 s, it ends | M | The same runtimes as TC-1. The DevTools retry window (`:122-138`: read at `:125`, a miss recorded at `:137`, 30 s) only runs in DEV. |
| TC-18 | apps/inventory/src/server/App.handlers.ts:40-50 | `checkAi` reports `millis`, the model's time, to the person. No test checks the number | A stand-in model that sleeps 1,200 ms: fork, adjust, assert `millis: 1200` | S | The test app's layer already carries the test clock (`layer(...)`). |
| TC-19 | apps/inventory/src/server/Telemetry.layer.ts:155-157 | `RequestMetrics` records each request's duration in `httpDuration`. Untested | Same pattern as TC-18, reading the metric | S | Low value: plumbing, by `docs/building.md`'s own rule. |
| TC-20 | packages/access/host/src/AuditTrailStore.adapter.ts:40, packages/catalog/host/src/internal/importReads.ts:36 | lists "newest first" by `createdAt`, stamped from `DateTime.now` (`packages/access/domain/src/People/People.handler.ts:40`, `ImportStore.adapter.ts:173` and its users). Every test stamps at time 0, so the order rests on ties. The tests use `A.findFirst` (`apps/inventory/test/server/TakeBack.slow.test.ts:179`) | Two acts with an adjust between them, and an assertion that the later one comes first | S | `AuditTrailStore`'s `ORDER BY createdAt DESC` has no tie-breaker, so two acts in one millisecond come back in no set order, in production too. `importReads.ts:36` breaks ties by `rowid`. These are slow tests (D1). |
| TC-21 | packages/catalog/domain/src/internal/memoryUploads.ts:76-84 | the memory store's rule that an upload left unfinished for an hour is gone. Only the D1 store's twin is tested (`apps/inventory/test/server/AbandonedUploads.slow.test.ts:59`) | The same property, `TestClock.setTime` then `adjust(gap)`, against the memory store: fast | S | The memory store is the fast double, so this proves parity, not production. |
| TC-22 | packages/tooling/tool/cli/test/Release.test.ts:196, :627 | the release notes' date (`Release.task.ts:778`) is masked with `/\d{4}-\d{2}-\d{2}/`, which hides that it is `1970-01-01` under the frozen clock | `TestClock.setTime(Date.UTC(2026, 10, 29))` and assert `2026-11-29` exactly | S | None found. |
| TC-23 | packages/tooling/tool/cli/src/commands/Decisions/Decisions.task.ts:122, :149 | `decisions move` names an entry that has no date with today's date. No move test has an undated entry | An undated entry, `setTime`, assert the file is `<that day>-<slug>.md` | S | None found. |
| TC-24 | packages/ontology/scripts/reason.ts:85 | the reasoner's run is stopped after five minutes (`:46`). Untested | A stand-in spawner that never ends: fork, adjust 5 minutes, assert "stopped after 5m" | S | The file waits for a port in the commands-only ledger. Do it when it becomes a command. |

## C. Time read outside `Clock`: a code change comes first

| id | file:line | what it is | the change, and where it sits | size | risk or catch |
| --- | --- | --- | --- | --- | --- |
| TC-25 | packages/client/src/Api.atoms.ts:469, :478, :620 | `DateTime.nowUnsafe()` for a request's start (`:478`), a given answer's age (`:469`) and the time an answer was given (`:620`) | `:478` and `:469` both sit in the read function, whose branches return an Effect (`:476`, `:479`): each becomes `Effect.map(DateTime.now, ...)`, which is easy. `:620` is in the writer, plain synchronous atom code with no Effect: it needs the time from the runtime (a `Clock` read through the api runtime), not the wall clock | M | Unblocks TC-7. It must move together with TC-28, or a test-clock request time is compared with a wall-clock answer time. |
| TC-26 | packages/client/src/Api.atoms.ts:134, :174 | `later` and `keepFor` run Effects with `Effect.runFork`, so they get the default Clock. `keepFor` holds a read for five minutes this way | Fork on the api runtime (or the registry's), so a test's clock reaches them. Inside an Effect already, but started outside every runtime: easy to state, and it touches the hold's lifetime | M | Unblocks TC-5 and makes TC-4 exact. |
| TC-27 | packages/catalog/web/src/Draft.atoms.ts:301 | the take-up's claim is held `claimKept` (500 ms, `:265`) by `Effect.runPromise(... Effect.sleep(claimKept))` inside a Web Locks callback | Browser boundary (`LockManager`). Run the sleep on the catalog runtime instead of the default one | M | Unblocks TC-12's `:586` and `:592`. The test's lock manager is a stand-in, so the lock's own timing is not at stake. |
| TC-28 | packages/catalog/web/src/ReviewDraft.atoms.ts:199 | `lastAnswered`: when the server last answered a write, `DateTime.nowUnsafe()`. It is compared with a read's start (`:337`, then `src/Api.atoms.ts:650`) | Plain registry code. Take the time from the same clock as TC-25 | S | Moves with TC-25: the two times are compared with each other. |
| TC-29 | packages/catalog/web/src/Notices.atoms.ts:99, :147, :172 | notices left for tabs that did not come back are kept for 30 days and 20 tabs. `nowUnsafe` stamps them and bounds them | Plain browser-storage code. Pass `now` in from the caller's Clock, or make `bounding` an Effect | S | Unblocks TC-12's `:757`, which today matches the wall clock by reading it too. |
| TC-30 | packages/review/src/SavedProgress.hook.ts:120 | `progressWith` stamps `savedAt` with `nowUnsafe` | Plain function in a React hook module. Pass `now` in | S | Low value alone: nothing in a test reads `savedAt`. See D-18 for what it is compared with. |
| TC-31 | node_modules/@alchemy.run/domain/src/InMemory.ts:180, used by packages/catalog/domain/test/MatchColumn.api.test.ts:55, ItemRows.test.ts:192, ImportStatus.api.test.ts:109, DraftRows.test.ts:456, CatalogApis.api.test.ts:159, CatalogApi.api.test.ts:198, ActReplies.api.test.ts:87 and packages/client/test/Model.atoms.test.ts:896 | `InMemory.make()` with no `now` stamps every command with `Date.now()` | The library's code: the change is in our tests, one option at each call site (`now: () => clock.currentTimeMillisUnsafe()`), or one shared helper | S | Nothing asserts those stamps today. The gain is determinism, and the library's timers (`InMemory.ts:382`) would then follow the test. |
| D-14 | packages/ui/src/Dates.ts:32, :47 | `DateTime.nowUnsafe()` decides "this year", which sets the date format (`whenShort`, `day`) | Plain display functions. Pass the year or `now` in from the caller's Clock, as TC-30 does | S | Low value alone, as TC-30: no test reads it. |

## Not opportunities (D)

| id | file:line | what it is | why TestClock is the wrong tool |
| --- | --- | --- | --- |
| D-1 | node_modules/effect/src/reactivity/AtomRegistry.ts:681, :688 | the registry's idle sweep (`defaultIdleTTL`, `Atom.setIdleTTL` throughout `src/`) | library `setTimeout` and `Date.now` |
| D-2 | packages/ui/src/TableSearch.component.tsx:167 | `Atom.debounce` of typing (300 ms) | library `setTimeout`, not `Clock` |
| D-3 | packages/catalog/web/test/ItemsTableAddress.test.ts:80 | vi's timers for the vendored `oneTimer` (`packages/ui/src/components/data-table/data-table-state.ts:196`) | vendored `setTimeout`: vi fits |
| D-4 | packages/catalog/web/test/SessionAsked.test.ts:69 | vi's timers and `Date` for the whole page | covers the sweep TestClock cannot |
| D-5 | apps/model/test/SignIn.test.ts:52 | moves `Date` two days on for Better Auth | Better Auth reads global `Date` |
| D-6 | packages/access/host/test/AuthOptions.test.ts:168 | `expect.any(Date)` on a stored session | Better Auth's own stamps |
| D-7 | apps/inventory/test/server/Auth.slow.test.ts:440 | sign-in limited to 10 a minute | Better Auth's own window |
| D-8 | apps/inventory/test/server/AddressLimit.test.ts:109 | 30 a minute per address | Cloudflare's binding keeps the window |
| D-9 | packages/catalog/host/test/OutcomeRows.property.test.ts:421 | linear-time budget, under 1,000 ms of wall time | real elapsed time is the point (but see question 3) |
| D-10 | packages/tooling/tool/cli/src/commands/Quality/Strict.check.ts:301, :386; Mutants/Mutants.task.ts:1014, :1033 | durations reported to whoever runs the command | real elapsed time, nothing to fake |
| D-11 | packages/tooling/tool/cli/src/commands/Mutants/Mutants.task.ts:1011 | a run's folder stamp from `Clock` | uniqueness, not time |
| D-12 | packages/catalog/web/src/TableAssistant.screen.tsx:349 | a conversation turn's id from epoch millis | an id: `SecureRandom`, not time |
| D-13 | packages/catalog/web/src/internal/reader.worker.ts:48 | `performance.now()` paces progress messages (50 ms) | Worker display pacing only |
| D-15 | packages/catalog/web/src/ReviewStep.screen.tsx:448; packages/review/src/internal/parts.tsx:192; packages/review/src/internal/ReviewGrid.atoms.ts:449; packages/review/src/internal/atoms/regionTable.ts:184; packages/review/src/internal/ReviewQueue.tsx:137; packages/review/src/ReviewRegion.component.tsx:953 | focus listener, hover delay, frame callbacks | DOM timing, not `Clock` |
| D-16 | packages/review/test/ReviewRegion.atoms.test.ts:68, :646 | hand stand-ins for `requestAnimationFrame` and a view's timers | DOM stand-ins; nothing timed |
| D-17 | packages/review/test/SavedProgress.test.ts:60 | `settle` after a storage write | no timer; waits for a write (drain) |
| D-18 | packages/catalog/web/src/UploadStep.screen.tsx:383 | compares the browser's `savedAt` with the server's `createdAt` | two machines' clocks; skew is the risk |
| D-19 | apps/model/src/BackfillWait.data.ts:19; apps/model/src/Retention.data.ts:14 | deploy wait and dedupe retention | Durable Objects platform, deploy-time only |
| D-20 | apps/inventory/src/web/lib/Otlp.layer.ts:39-41 | browser exporters every 2 s and 10 s | library cadence; nothing to assert |
| D-21 | apps/inventory/scripts/telemetry.mjs:44; two-reviewers.mjs:197; grid-keys.mjs:161 | polling and timers in scripts | real stack; commands-only ledger first |
| D-22 | packages/foundation/modeling/utils/src/DateTime.ts:65 | vendored `DateTimes` service with `Fixed` | vendored, unused, already on `Clock` |
| D-23 | packages/kernel/src/SessionLookup.port.ts:63; packages/usage/domain/src/Allowance/AllowanceLeft.rules.ts:17 | `SessionVerdict.judged` and `dayOf` | pure: take the time; tested |
| D-24 | packages/catalog/domain/test/StaleDecisions.test.ts:434 | a `now:` option | means "columns now", not time |
| D-25 | packages/tooling/tool/cli/test/Startup.test.ts; packages/tooling/tool/cli/test/Retries.slow.test.ts:38 | processor-time budget; a real vitest run that times out | real time is what they test |
| TC-8 | packages/client/test/Freshness.atoms.test.ts:48 | leaves for 1,200 real ms so that `Atom.swr`'s `freshEnough` (1 s, `src/Api.atoms.ts:130`, `:535`) has passed and the 50 ms idle sweep has run | `Atom.swr` reads `Date.now()` (`Atom.ts:2532`) against `AsyncResult`'s `Date.now()` stamp: library time, like the sweep. A short real wait or vi's fake timers. |

## Already on TestClock

These are not opportunities; they are the patterns to copy.

- `packages/client/test/Connection.atoms.test.ts:189`, `:279`, `:307`: the test clock handed to the api runtime.
- `packages/drivers/openrouter/test/OpenRouter.test.ts:357`, `:388`, `:791`: backoff, deadline, in-flight interrupt.
- `apps/inventory/test/server/AbandonedUploads.slow.test.ts:59`: `setTime`, then `adjust(gap)` in a property.
- `apps/inventory/test/server/Assistant.slow.test.ts:229`: the next UTC day, through
  `apps/inventory/test/server/support/app.ts:154-158` (the memory host stamped from the test clock).
- `packages/tooling/tool/cli/test/DatabaseDump.test.ts:346`, `packages/tooling/tool/cli/test/Scratch.test.ts:70`.
- `packages/tooling/tool/cli/test/PrSession.test.ts:48-53`: a short live wait so a real process can start, then an
  adjust.
- `packages/access/host/test/SessionLookup.test.ts:90`, `:167`: "trusted for one minute", read from the frozen clock at 0.

## Open questions for Benjamin

1. **The registry's idle sweep cannot follow TestClock. What do tests that cross it use?** The standard says
   "never with a real wait", and the 2026-11-22 decision removes `realTime`'s retries "after TestClock". The sweep
   (`AtomRegistry.ts:681`, `:688`) runs on `setTimeout` and `Date.now`, so some waits stay real or move to vi's
   fake timers whatever TestClock covers.
   - (Recommended) TestClock wherever the code reads `Clock` (TC-10, TC-25 to TC-28 first). vi's fake timers only
     for the sweep, scoped to the tests that cross it, as `SessionAsked` does. `realTime` retries go once no test
     sleeps for real. Reason: each wait then rests on the page's own steps, and the retries, which hide faults, can
     end.
   - vi's fake timers for every atom-world test, as `SessionAsked` does. It covers everything, `setTimeout` and
     `Date` included, without code changes, but leaves the client's own `nowUnsafe` reads where they are.
   - TestClock only. Tests that cross the sweep keep a short real wait, and `realTime` stays for those packages.
2. **Should a check hold "no real wait in a test" and "no `DateTime.nowUnsafe` in source"?** Today no law refuses
   either (`engineering.md:67`: "Not held today"), and the type-check's `globalDate` and `globalTimers` miss both.
   - (Recommended) A law with a ledger that only shrinks, as commands-only has: `Effect.sleep`, `vi.useFakeTimers`
     and `setTimeout` in tests, and `DateTime.nowUnsafe` in source, each file listed today. Reason: the 28 the
     standard counted are now 31, so the number grows without a check.
   - The same law, added only once the moves are done, with no ledger.
   - No law. Review holds the standard.
3. **`OutcomeRows.property.test.ts:421` asserts wall time ("under 1,000 ms"). The standard says a budget is held in
   processor time.**
   - (Recommended) Move it to processor time, as `Startup.test.ts` does. Reason: the rule it guards (linear, not
     quadratic) survives, and a busy runner no longer bears on it.
   - Keep it on wall time, as a recorded exception to `engineering.md:76`.
   - Drop the time bound and assert linearity some other way (for example, the count of comparisons).

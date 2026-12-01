---
type: History
title: "Step 9, the client: the first eight parts of the plan, file by file, and every ledger line that fell"
description: Where each file of packages/client went, how many importers each move rewrote, each client ledger line before and after, what was proven by breaking the code, and what was not checked. Started by the builder of parts 1 to 8; the next builder finishes it.
from: goals/ui-grammar
---

# The client, 2026-12-01 (started; the next builder finishes it)

Step 9's status cell in [PLAN.md](../PLAN.md) is left to the orchestrator. This file records parts 1 to 8 of the
step's plan, on `ui-grammar/step-9-client`, cut from `main` at `e11164a9`. `origin/main` was merged in after part 8,
once pull request 494 (which mends the known `defaults` and `literal-aliases` lines of
`packages/foundation/ui-system` and `CreatePackage.slow.test.ts`) had merged.

## What was built

One commit for each part, in the plan's order.

1. **The registry opens the client's kinds** (`71b1b55e`). `Kinds.schema.ts` adds the layer `client` to `exportedBy`
   of atoms, runtime, rules and browser, and schema is opened by the client alone. The client's `package.json` gains
   `./*.atoms`, `./*.runtime`, `./*.rules` and `./*.browser`; `./*.schema` came in part 2, once nothing read the
   internal schemas by a relative path. `docs/laws.md` says the client opens five kinds and the review region none
   yet.
2. **`internal/` goes flat** (`026cc4fc`). Six schema files moved to the package's root under their own names:
   `ConsistencyTimeout`, `Out`, `Owed`, `ReadFrame`, `Receipt` and `SavedPress`, each `.schema.ts`. The write retry
   moved into `ApiRuntime.runtime.ts` (`writeRetry`). Tests read them as `@inventory/client/<Name>.schema`.
3. **The four browser files** (`8866dbef`): `Chunk`, `Early`, `File` and `Locks`, read by `./*.browser`. 31 files
   rewritten, docs and one dynamic import in `SayError.test.ts` included. Their exact keys and pattern-keys lines went.
4. **Http and Connection** (`b76104d9`). `Http.runtime.ts` became `Http.browser.ts`. The window event moved to a new
   `Connection.browser.ts` (`serverAnswered`, `heardWhenBack`); its name, `inventory:server-answered`, is unchanged and
   private. `askAgainEvery` is no longer exported (nothing outside its file read it). One change of order inside the
   same synchronous turn: the two window listeners are added before the read and the timer are mounted.
5. **Tab and Optimistic** (`3f01fb35`). `Tab.rules.ts` holds `lockOf` and `takingOf`; `Optimistic.rules.ts` holds
   `optimisticChange` and its type. The lock names `inventory-tab:<id>` and `inventory-taking:<id>` are unchanged.
6. **Member in three** (`d1ccea61`). `Member.atoms.ts` keeps the atoms (`memberSource`, `member`,
   `whoIsSignedInAsked*`, `memberKey`, `ofMember`, `keptOfMember`, `beforeOwnSwitch`); `Member.runtime.ts` takes the
   provide functions, the asks, `NotSentElsewhere` and the page-member helpers; `Member.rules.ts` takes `keyOfMember`,
   `memberOfAnswer`, `askedOfAnswer` and `answeredFor`. 40 importer files rewritten.
7. **Api in three, and Keeping** (`42754da1`). `Api.atoms.ts` keeps `registryOf` and `answerOf`; `Api.runtime.ts`
   takes the runtime, reads, writes and holds; `Api.rules.ts` takes `keepWhenEqual`, `nextMicrotask` and `onceEnded`.
   `Keeping` is a `LiteralKit` in `Keeping.schema.ts` (the client now depends on `@beep/schema`, one line of
   `bun.lock`). The `defaults` exemption for the Reactivity's `Effect.runSync` follows it to `Api.runtime.ts` with the
   same why. 38 importer files outside the client and three inside it rewritten; the `./Api` key went. The catalog's
   `askAssistant` moved from `TableAssistant.screen.tsx` to `Items.atoms.ts` (see "Differs from the plan").
8. **Model in four** (`c999cac1`). `Model.runtime.ts`: `makeModelAtoms` and its types, with `Frame` and `Watched`
   handed on as types. `Model.schema.ts`: `Sent` and `PredictAt`, identifiers `@inventory/client/Model/Sent` and
   `@inventory/client/Model/PredictAt` unchanged. `Model.atoms.ts`: `watchOne` (now exported) and `Watched`.
   `Model.rules.ts`: `liveReadMayPass`. The `Commit` hand-on went: its four readers import it from `Receipt.schema`.
   8 importer files rewritten; the `./Model` key went. Every line of the old file's code is in one of the four, but
   the `export` added to `watchOne` (checked by counting lines).

Keys left: `./package.json`, the five pattern keys, `./ApiRuntime`, `./SayError` and `./TestWorld`.

## Differs from the plan

- **askAssistant.** The plan carried one `unchecked` place from `TableAssistant.screen.tsx` into `Items.atoms.ts`. The
  law refuses the carry: `main`'s ledger already lists `Items.atoms.ts`, so a `from` has nothing to do. The request is
  now built with its checks off where the person presses Send, in the screen, as before, and `askAssistant` in
  `Items.atoms.ts` takes the built `ViewRequest`. The `unchecked` ledger is unchanged (screen 5, `Items.atoms.ts` 3).
- **A new test** pins the identifiers of `Sent` and `PredictAt` (`Model.property.test.ts`): before, changing either
  failed no test.

## Ledger lines, before and after

| Ledger | Before (`e11164a9`) | After part 8 |
| --- | --- | --- |
| `packages/client/ledgers/block-files.json` | `Model.atoms.ts` 3, seven `internal/` files at 1 | file gone |
| `packages/client/ledgers/pattern-keys.json` | 13 lines | `ApiRuntime.runtime.ts` 1, `SayError.rules.ts` 1 |
| `packages/client/ledgers/literal-aliases.json` | `Api.atoms.ts` 1 | file gone |
| `packages/client/ledgers/words.json` | `SayError.rules.ts` 1 | unchanged (not split yet) |
| `test-asserts`, `test-bodies` (client) | as on main | unchanged, same files and numbers |
| `packages/catalog/web/ledgers/unchecked.json` | screen 5, `Items.atoms.ts` 3 | unchanged |
| `atom-builds` (catalog-web) | screen 9 | unchanged |
| `defaults-baseline.json` (client paths) | `Member.atoms` 1, `Model.atoms` 1, `SayError.rules` 2, `Tab.atoms` 1 | unchanged, on the same paths |
| `Defaults.check.ts` exemption | `packages/client/src/Api.atoms.ts` | `packages/client/src/Api.runtime.ts` |

## Proven by breaking the code once

- `vi.mock` of `Locks.browser`: pointed elsewhere, 6 app tests and 1 client test failed.
- `vi.mock` of `Http.browser`: `UploadOwner` 1 test, `Session.storedKeys` 25 failed.
- `heardWhenBack`'s remover taken out: 1 test failed; the answered listener taken out: 3 failed.
- Tab: a lock name changed, 2 failed; `takeOff` broken, 6 failed; `TabRows.test` pointed at `Tab.rules`, 21 failed.
- Member: the app's `session` and `workspace` tests pointed at the wrong file, 17 failed; `root` and
  `uploadProgress`, 3 failed.
- Api: `session.test.ts`'s dynamic import pointed at `Api.atoms`, 16 failed; `keepWhenEqual` always taking the new
  answer, 1 client test failed; `nextMicrotask` resuming at once, 1 client test failed and the catalog-web suite hung.
- Model: `liveReadMayPass` made stricter, 3 failed; `watchOne`'s forget left out, 5 failed; each identifier changed,
  1 failed (the new test).
- After each part: type-check of every workspace, the client, catalog-web, access-web, review and app suites, the
  laws the moved files are in, and `fallow architecture` (0 circular dependencies, 0 re-export cycles).

## Not checked

- Nothing was seen on screen: no dev server was started.
- No full `bun run check` was run; `bun.lock` changed in part 7, so CI's full check is the first.
- `Keeping` as a schema is checked by the type-check and the drift test only; nothing at run time reads its schema.
- Goal records and research that name the old keys (`@inventory/client/Api`, `MemberAtoms`, `Model`) were left as
  written; two tooling test fixtures name `@inventory/client/Api` as made-up input and were left too.

## Left for the next builder

- Part 9: the `SayError.rules.ts` split and the key of `ApiRuntime.runtime.ts`, both waiting on Benjamin (the toast
  file's name; whether `ApiRuntime.runtime.ts` becomes `Call.runtime.ts`).
- Part 10: docs, the PLAN's status cell, and the rest of this file.

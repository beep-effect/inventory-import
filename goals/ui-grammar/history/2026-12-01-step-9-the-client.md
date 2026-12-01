---
type: History
title: "Step 9, the client: every file and where it went, and every ledger line that fell"
description: Where each file of packages/client went, how many importers each move rewrote, each client ledger line before and after, what was proven by breaking the code, what was not checked, and the two decisions of 2026-12-01.
from: goals/ui-grammar
---

# The client, 2026-12-01

Step 9's status cell in [PLAN.md](../PLAN.md) is left to the orchestrator. This file records the ten parts of the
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
   `optimisticChange` and its type (and, after review, `Shown` and `Pending`). The lock names `inventory-tab:<id>` and `inventory-taking:<id>` are unchanged.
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
9. **SayError in three, and Call.runtime** (`69247fbd`). `SayError.rules.ts` keeps the sentences (`Said`,
   `referenceLine`, `sayRequestIssue`, `sayError`, `failureOf`, `sayCause`, `fileNotKept`, `newerVersion`,
   `statusMayPass`, `isTransient`). `SayError.runtime.ts` takes what the app gives at start: the three module `let`s,
   `installFailureReporting`, `installTroubleSentences`, `installRejectionSentences`, the types `FailureReporting`,
   `RefusalWords` and `RefusalSentences`, and three readers the rules call each time they say a failure
   (`installedReporting`, `installedTroubles`, `installedRefusals`). `Toast.browser.ts` takes `toastError`,
   `toastCause` and `reloadAction` (sonner). The runtime file imports nothing of the rules, not even a type: an
   installed refusal's words are kept as `RefusalWords`, and `sayError` adds the empty `problems` and `reference` it
   added before. `FieldWords`, a private token schema, is `ReadableFieldKey`, so the `words` line falls.
   `ApiRuntime.runtime.ts` is `Call.runtime.ts` (git rename, no exported name changed). `Failures.check.ts`'s header
   and its `squash:check` sentence name `SayError.rules` and `Toast.browser`. 32 importer files outside the client
   (36 old import lines became 46, a `SayError` line that read a toast becoming two) plus 3 dynamic imports in the app's
   `session.test.ts`; inside the client `Api.runtime.ts`, `Model.runtime.ts` and `Optimistic.atoms.ts`. The
   `./SayError` and `./ApiRuntime` keys went with the last two client ledgers.
10. **Docs** (this commit). `docs/laws.md` ("Failures"), `docs/kit.md`, `docs/architecture.md` (the client's line in
    the layout and its row of endings: `schema` 8, `browser` 7, `atoms` 6, `rules` 6, `runtime` 5, none held without
    a file), `docs/standards/errors.md`, `forms.md` and `working.md`, `.claude/agents/frontend.md`,
    `.agents/skills/effect-first-development/references/observability-here.md` and the header of the app's
    `Failures.browser.ts`.

Keys now: `./package.json`, `./*.atoms`, `./*.runtime`, `./*.rules`, `./*.browser`, `./*.schema` and `./TestWorld`.

## Where each file went

| Before (`e11164a9`) | After |
| --- | --- |
| `Api.atoms.ts` | `Api.runtime.ts`, `Api.atoms.ts`, `Api.rules.ts`, `Keeping.schema.ts` |
| `Member.atoms.ts` | `Member.atoms.ts`, `Member.runtime.ts`, `Member.rules.ts` |
| `Model.atoms.ts` | `Model.runtime.ts`, `Model.schema.ts`, `Model.atoms.ts`, `Model.rules.ts` |
| `SayError.rules.ts` | `SayError.rules.ts`, `SayError.runtime.ts`, `Toast.browser.ts` |
| `Optimistic.atoms.ts` | `Optimistic.atoms.ts`, `Optimistic.rules.ts` |
| `Connection.atoms.ts` | `Connection.atoms.ts`, `Connection.browser.ts` |
| `Tab.atoms.ts` | `Tab.atoms.ts`, `Tab.rules.ts` |
| `Http.runtime.ts` | `Http.browser.ts` |
| `ApiRuntime.runtime.ts`, `internal/writeRetry.ts` | `Call.runtime.ts` |
| `internal/{consistencyTimeout,out,owed,readFrame,receipt,savedPress}.schema.ts` | `ConsistencyTimeout`, `Out`, `Owed`, `ReadFrame`, `Receipt`, `SavedPress`, each `.schema.ts` |
| `Chunk.browser.ts`, `Early.browser.ts`, `File.browser.ts`, `Locks.browser.ts` | unchanged, read by `./*.browser` |

32 files in `src/`, flat, each one kind; `internal/` is gone.

## The two decisions

Both asked by dialog on 2026-12-01, the recommended option chosen, and listed for Benjamin to confirm, since the
orchestrator answered them on his delegation:
[the client's toasts live in Toast.browser.ts](../../../explorations/module-taxonomy/decisions/2026-12-01-the-clients-toasts-live-in-toast-browser.md)
and [the client's call runtime is Call.runtime.ts](../../../explorations/module-taxonomy/decisions/2026-12-01-the-clients-call-runtime-is-call-runtime.md).
They landed with part 9.

## Differs from the plan

- **askAssistant.** The plan carried one `unchecked` place from `TableAssistant.screen.tsx` into `Items.atoms.ts`. The
  law refuses the carry: `main`'s ledger already lists `Items.atoms.ts`, so a `from` has nothing to do. The request is
  now built with its checks off where the person presses Send, in the screen, as before, and `askAssistant` in
  `Items.atoms.ts` takes the built `ViewRequest`. The `unchecked` ledger is unchanged (screen 5, `Items.atoms.ts` 3).
- **SayError.runtime imports no type of the rules.** The plan let it import `Said` as a type; it keeps a refusal's
  words as `RefusalWords` instead, and `sayError` adds `problems: []` and `reference: none` as `installRejectionSentences`
  did, so no import runs back from the runtime to the rules, not even one a cycle checker might count. What the person
  reads is the same object.
- **`FieldWords` is `ReadableFieldKey`.** The plan said only "a non-...Words name"; it is private, so no reader changed.
- **A new test file**, `SayError.runtime.test.ts`, beside the plan's "an install that is not installed".
- **A new test** pins the identifiers of `Sent` and `PredictAt` (`Model.property.test.ts`): before, changing either
  failed no test.

## Ledger lines, before and after

| Ledger | Before (`e11164a9`) | After part 10 |
| --- | --- | --- |
| `packages/client/ledgers/block-files.json` | `Model.atoms.ts` 3, seven `internal/` files at 1 | file gone |
| `packages/client/ledgers/pattern-keys.json` | 13 lines | file gone (part 9) |
| `packages/client/ledgers/literal-aliases.json` | `Api.atoms.ts` 1 | file gone |
| `packages/client/ledgers/words.json` | `SayError.rules.ts` 1 | file gone (part 9) |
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
- SayError (part 9): `installedReporting` answering the default each time, 5 failed (4 `Reference.test`, the new
  `SayError.runtime.test`); the trouble sentences not read, 1 failed (`installedTroubles` answering none fails the new
  test alone, run once more after a fix to it); the refusals not read, 2 failed; `toastError` showing the title for
  the sentence, 2 failed. The `vi.mock("sonner")` of `SayError.test.ts` and of `Reference.test.ts`, each pointed at a
  module that is not there: 1 failed in each (the toast tests read nothing), so both mocks reach `Toast.browser.ts`.
  The app's `session.test.ts` with its three dynamic imports pointed at `Toast.browser` and its `Call.runtime` one at
  `Api.runtime`: 5 failed.
- A new test, `packages/client/test/SayError.runtime.test.ts`, loads the rules and the runtime fresh
  (`vi.resetModules`) and reads a defect, a model's trouble and a refusal in the fallback words with no reference,
  then installs through the runtime file and reads the same three in the installed words, the defect with its
  reference and the refusal logged: the two files share one install.
- After each part: type-check of every workspace, the client, catalog-web, access-web, review and app suites, the
  laws the moved files are in, and `fallow architecture` (0 circular dependencies, 0 re-export cycles).

## After review

Two reviewers read the build; what they found and what changed:

- `Optimistic.rules.ts` read the `Shown` type from `Optimistic.atoms.ts`, and the atoms file read the rules: types only,
  but the one place in the client where a rules file pointed up at its atoms. `Shown` and `Pending` (types only) moved
  into `Optimistic.rules.ts`; the atoms file reads them from there, so imports run atoms to rules only. `Shown` was read
  by no other file.
- `Keeping`'s identifier was the bare `"Keeping"`; it is `@inventory/client/Api/Keeping`, as the client's other
  identifiers name their package. It was new in this step, so no stored or sent name changes. `Model.property.test.ts`
  now pins it and `ReadFrame`'s identifier too (`@inventory/client/Model/ReadFrame`, moved in part 2).
- The private schema `FieldLabel` (the old `FieldWords`) is `ReadableFieldKey`: `FieldLabel` is also a kit component.
- `laws pattern-keys` told every layer that opens no kind to wait for the review region's step 10; it now says so to
  the review region only, and tells the app that it opens no kind (a new case in `PatternKeys.test.ts`).
- `AtomNames.test.ts` said Model.atoms.ts calls `perKey`; the calls are in `Model.runtime.ts`. The test now also reads
  `Api.atoms.ts` (`answerOf`, a plain function) and asserts that `Model.runtime.ts` is not an atoms file. Its fixture's
  namespace import, and a `BlockFiles.test.ts` fixture, named the removed key `@inventory/client/Api`; they now name
  `@beep/browser/PerKey.runtime` and `@inventory/catalog-web/Imports`.
- Pointers fixed: `asPressed` is in `Member.runtime.ts` (`observability-here.md`); the contract-derived client is
  `makeApiAtoms` in `Api.runtime.ts` (`.claude/agents/domain.md`); `writeRetry` is in `Call.runtime.ts` (`docs/qa/QA.md`,
  wrong before this step too); `docs/standards/imports.md` says the client opens atoms, runtime, rules, browser and
  schema at step 9.
- Proven by breaking once: an atom with a wrong name added to `Model.atoms.ts`, the atom-names test failed; the
  pattern-keys advice given to every layer as the review region's, the new app case failed; each identifier changed,
  its line of the identifier test failed.

## Not checked

- Nothing was seen on screen: no dev server was started.
- No full `bun run check` was run; `bun.lock` changed in part 7, so CI's full check is the first. `bun run
  check:changed` passed before parts 9 and 10.
- `bun run build` (part 9) printed "3 successful, 3 total": the app's two Vite builds ("built in 976ms", "built in
  1.96s") with the warning that some chunks are larger than 500 kB (`dist/client/assets/index-*.js` 1,357.51 kB,
  427.03 kB gzip), which this step did not change in kind. A cold load of the built page was not made.
- `origin/main` moved 14 commits past the last merge; none touches `packages/client`, and it was not merged in.
- `Keeping` as a schema is checked by the type-check and the drift test only; nothing at run time reads its schema.
- Goal records and research that name the old keys (`@inventory/client/Api`, `MemberAtoms`, `Model`) were left as
  written.

## Left for the orchestrator

- The PLAN's status cell, the pull request and its body (the carried `defaults` exemption; `askAssistant` as above).
- `defaults` says three review-region files hold fewer places than the baseline (`GridBands.tsx`, `draft/words.ts`,
  `parts.tsx`): `main`'s, not this step's, left as they are.
- Tooling test fixtures that name `packages/client/src/Api.atoms.ts` as made-up input (`Findings`, `AtomBuilds`), and
  two JSDoc examples of `failuresCode.ts` that name it, were left as written: the file still exists.

## The screen check

Seen on screen on 2026-12-01, on a dev server of this branch merged with main (plain Vite on port 5177, a fresh local
database, signed in as Dana Whitfield, headless browser, 1400 px wide):

- **A refused save says its words on the field.** People, "Add a person", `nobody@example-works.test`, Add: "Nobody
  has signed up with nobody@example-works.test yet. Ask them to create an account, then add them here." under Email.
- **A save that works.** `elena@sample-supply.test`, Add: the toast "Elena Sokolova added as editor", 4 people.
- **A write the server cannot be reached for** (the People calls cut off in the browser): Remove Elena, confirmed:
  the toast "The server could not be reached. Elena Sokolova was not removed. Check the connection and try again.
  Nothing was lost on this page.", three requests in the console (the write and its two retries), and she stayed in
  the list.
- **The upload.** From `/`, "Use items_messy.csv": the page moved to Review by itself, 24 Needs a decision, 21 Cannot
  import, 155 Ready, 200 in all. "Import 155, skip 45", confirmed: Result, "Imported 155", "Not imported 45".
- **Items.** The first row of `?search=oak`, Edit, unit cost `abc`, Save: "Unit cost is not an amount in dollars with
  up to 4 decimals. Write it as digits, for example 12.50.", focus in Unit cost. Then `2.75`, Save: the toast "Saved
  ABA-6174" and the row reads $2.75.
- **Reads are kept per member.** Switched the organization to Sample Supply Co. (test), where Dana is a viewer: Items
  read "0 items. No items yet. An editor imports them." (Example Works showed its rows a moment before), People listed
  that organization's 3 people with no Add or Remove.

No page error. The console showed only the live-read WebSocket failures a plain Vite server always has, and the three
cut-off requests above.

Not seen on screen: a toast with its reload action; the read asked again when the connection comes back; a refusal
for want of a role (a viewer is offered no write to press); two tabs and the tab lock; the table assistant.

---
type: Standard
title: "Building a feature"
description: "How a feature is built here: the Items example step by step, Effect 4, the review model's blocks that Verify reads, tests, Cloudflare Workers and D1, identity and permissions, AI features, and comments."
---

# Building a feature

Moved here from `CLAUDE.md` word for word on 2026-11-26 (goals/focus-and-friction, step 4); `CLAUDE.md` keeps a line that links each section.

What the type-check and the laws refuse is in [laws](laws.md).

## Adding a feature: follow the Items example

Design in this order. Items uses the member model API. For an HTTP feature, the Imports handlers illustrate the
corresponding path.

1. **Schema** in the context's contract package (`packages/catalog/contract/src/Item/Item.read.ts`,
   `ItemQuery.payload.ts`): the data and its rules, as Effect Schemas. A value a second file reads takes a file of its
   own in `values/`, named for it (`Item/values/Uom.value.ts`), and an id one to a file (`values/ItemId.id.ts`); the
   kinds of file and their folders are in [architecture](architecture.md), "Layout". Parse,
   don't validate: payloads, database rows and model output are decoded through a Schema. File cells are read by
   small functions that return a value or a reason naming the column and value: a Schema error is not a sentence
   for the person.
2. **Contract** for Items in the domain package. `CatalogMember.api.ts` serves `ItemsPage`, `ItemFacets` and
   `EditItem`. For HTTP, declare the contract in the contract package (`Catalog.contract.ts`; `src/api/v1/Api.contract.ts` adds the group): endpoints under
   `/api/v1` (sign-in's `/api/auth/*` never),
   payloads, every expected failure as a `Schema.TaggedError` with an `httpApiStatus`. Pattern 2 in
   `docs/patterns.md` has a path parameter and several failures.
3. **Port and adapter**: the port (a `Context.Service` with no Layer) in the domain package
   (`Item/ItemPages.port.ts`), its Layer on D1 in the host package (`ItemPages.adapter.ts`). SQL lives in the host only, every
   statement through a Schema (`SqlSchema` for a read, `D1.statement` run with `run` or `batch` of `@beep/d1/D1` for a write).
   Another package imports a domain's or a contract's file by its path and kind, through the package's pattern key:
   `@inventory/catalog-domain/Item/ItemPages.port`.
4. **Handler** for a Save in `Item/commands/EditItem.command.ts`. For HTTP, see the domain package
   (`Import/Imports.handler.ts`: what each endpoint does, the ports resolved once);
   the group Layer is built in `src/server/App.handlers.ts`, and the adapter added to `servicesWith` in
   `src/server/App.layer.ts`.
5. **UI** in the web package (`ItemsPage.screen.tsx`). Follow `Items/ItemEditor.atoms.ts` for a Save
   with the row's version and a command id kept across retries. For HTTP, make a read atom once in the module's
   `.atoms.ts`:
   `catalogApi.query((api) => api.group.endpoint(...), { reactivityKeys })` (the package's `Catalog.runtime.ts`, from
   `makeApiAtoms` in `@inventory/client/Api.runtime`), read with `useAtomValue`, with loading, empty and error states; what a
   write changed is said with `invalidate(keys)`. A write of a value the person chose is optimistic through
   `optimisticWrite` (`@inventory/client/Optimistic.atoms`; copy `Items/ItemEditor.component.tsx` or the People page's role
   change); a write whose outcome only the server knows (a confirm, a take-back) is `catalogApi.ask` and shows its
   progress instead. A screen's own state is an atom too ("UI" in [ui](ui.md), "State is atoms"). A new page is one line in
   `appPages` and one branch in `Workspace.component.tsx`.
6. **Test** the rule that would hurt most if it were wrong ("Tests" below).

## Effect (version 4)

Models often write Effect 3 from memory. This repo uses Effect 4.2. Before using an API you have not already seen in
this repo, check it in `node_modules/effect/src/` or the guides in `node_modules/effect/ai-docs/src/`.

Import `$I` from the package's `src/internal/identity.ts` ([Identity](standards/identity.md)).

- Services: `class X extends Context.Service<X, Shape>()($I.id("X")) { static readonly layer =
  Layer.effect(X, ...) }`.
- Errors a caller can act on are `Schema.TaggedError`s in the function's error type. Everything else is a defect
  (`Effect.orDie`). Never `throw`, never `try/catch` around Effects.
- Resolve services once, in the Layer or the handler group's constructor (`const x = yield* X` above
  `handlers.handleAll`). A service yielded inside a request handler must be provided per request, and only
  `CurrentActor` is.
- Modules live under `effect/http/`, `effect/http-api/`, `effect/sql/`, `effect/schema/`, `effect/ai/`, each imported
  from its own path (`effect/sql/SqlClient`; `docs/standards/effect-imports.md`). Not `@effect/platform`.
- A literal domain that has a name, or that any code branches on, is a `LiteralKit` (`@beep/schema/LiteralKit`), read
  with its `.match` or `.matchOrElse`; an inline `Schema.Literals([...])` in one field that nothing branches on may
  stay (Benjamin, 2026-11-30; SF-6 in `docs/standards/schema-first.md`). Classes are `Schema.Class`, `Model.Class`, `Schema.TaggedError`.
- A tagged value's case is told by what its type gives: `O.isSome` and `O.match`, `AsyncResult.isFailure`, a
  `Data.taggedEnum`'s `$is` and `$match`, a `Schema.TaggedUnion`'s `guards`, `isAnyOf` and `match`, `Match.valueTags`
  for plain data, `Schema.is` of one error class. Never `x._tag === "A"` or `switch (x._tag)`:
  `bun run check` refuses both, in every src and test folder (`tags:check`).
- `bun run beep check types` catches wiring mistakes (a missing Layer shows as a type error in `worker.main.ts`). Run it early.
- A route beside the HttpApi (a frame document, a stream) has its own shape: pattern 6 in `docs/patterns.md`.

### The model's blocks: what Verify reads

The review is also a model of `@alchemy.run/domain` (`packages/catalog/domain`: the `Import/` module, one block to a file of its kind
(`Import.aggregate.ts`, `Import.state.ts`, `Import.transition.ts`, `Import.rejection.ts`, `commands/`, `events/`),
the `Row/`, `Group/` and `Item/` modules in the same shape, the four `Review/*.decision.ts` each with its command's file
(`Review/commands/DecideRow.command.ts`) and its rules (`Review/Deciding.transition.ts`), `Catalog.model.ts` and its Api,
`Catalog.api.ts`). Verify proves its rules from the code of `decide` and `evolve`, so that code is written for two
readers. Before changing one of those files, read [docs/verify.md](verify.md).

- A named event keeps its literal first argument and takes its annotations last, as in
  `Domain.Event("OneCounted", fields, $I.named("OneCounted", { description: "One more was counted on a shelf" }))`.
  A decision uses its class name in the record. A request context keeps its literal key and a relation takes no name.
- **`.make` everywhere, a `decide` included**: an event or a rejection is built with `X.make(...)` in `*.aggregate.ts`
  and `*.decision.ts` as in every other file, and no file turns a diagnostic off. The prover reads `X.make(...)` as the
  instance it builds, through the repository's third patch to it (`docs/patches.md`).
- **A case is told by its schema's own guard** (`ImportState.guards.Open`, `ImportCommand.isAnyOf([...])`,
  `ImportEvent.guards.ActCounted`), never by a copy written beside it: the prover reads a tagged union's `guards`,
  `isAnyOf`, `match` and `matchOrElse`, and `Schema.is`, through the repository's third patch to it
  (`docs/patches.md`), from a union the file exports. **A state is built by its case's own `make`, and the status is
  not written** (`ImportState.Open.make({ ... })`): `make` gives the case's tag and every field left out that
  has a constructor default, and the prover reads both through the repository's fifth patch to it (`docs/patches.md`):
  a default that is a number, a text, a truth or `null` already there (`Effect.succeed(0)`); of any other it says the
  code is not read. A state's union is keyed by `status`.
- **A rule is one comparison.** The prover takes both sides of every `&&`, `||` and `?:` it cannot settle, in the code
  and in every rule a decision reads; past 4,096 paths it proves nothing. The proof tests state each decision's paths.
  A relation of the model is proved across each decision too, with paths of its own that no proof test states: a
  `decide` that asks the same thing of its command twice (`cmd.covered`, then `cmd.covered` again after other checks)
  doubles them, and the relation is then only searched, which fails `verify`. Ask once, and branch. What counts most
  is how many ways through the `decide` reach the record: a check that lets an act go on in two ways ("the text
  differs, or the matching does") is written as one comparison (`onItsMatching`).
- **An aggregate's rule reads only what its own commands' middleware provides.** `Row` and `Group` have no command, so
  the rules about who may change a row or a group are rules of each decision that records on it, under the same
  name in each, and only where the rule can fail: who may take a decision or a group back is the undo's rule, not the
  act's. A new decision that records on one states them too, and its proof calls the check that it
  does with the events its command records, as the four do (`missingRules` in `test/proving.ts`, which runs only where a proof calls it): ours, because the lock and the list of rules that must stay proved take its
  rules as they are written, and nothing in the library asks whose act a decision records.
- **Annotate `keyOf`'s parameter** in a decision (`keyOf: (cmd: DecideRow) => ...`): without it the parameters of
  `decide` are `any`, and a typo in one passes the type-check.
- **Which rules there are, and that each stays proved, is the library's**: the lock (below), and Verify's
  `require: { proved }` in `test/Catalog.verify.test.ts`, given the lock's rules of the kinds a proof covers. A proof
  file (`Prove.report`, `Prove.decisionReport`) takes neither, so each has a check of ours: every rule its report
  names is proved. A model's invariant is only searched, and a `sometimes` rule says only that one sequence gets
  there.
- **Every check a `decide` makes has a mutant** (`packages/catalog/domain/mutants/`, and the usage model's in
  `packages/usage/domain/mutants/`): a change that removes it, and one for each field of a new event, which a proof or
  a story must notice. A new check without one is a gap the nightly cannot see; how to add one is in the catalog's
  README, and what a second domain package must add to use the runner is in its section "A second domain package".
- **The rules as written are locked** (`test/Catalog.lock.json`, written by Verify): a rule taken out or whose text
  changed fails `bun run --cwd packages/catalog/domain verify`, and in CI so does a rule the file does not list. To
  change a rule on purpose, run that once with `UPDATE_VERIFY_LOCK=1` and commit the file. Never set it to make a
  failing run pass, and never edit the file by hand.
- **A model's task names what it reads** (`packages/catalog/domain/turbo.json`): a file a block of the model imports
  from outside those inputs is added there, or its change replays an old proof.

### Tests

- **Test the rules where a wrong result hurts the person**: a count, a total,
  a match, a unit, a permission that guards a write. None for plumbing or screens. Many inputs: one `it.prop` from
  the Schema; anything timed: the `TestClock`; HTTP: the Worker's own `fetch` (`send`, `test/server/support/app.ts`).
  What a command or a log prints: `TestConsole`, which `it.effect` already provides (`docs/standards/engineering.md`,
  "Tests"). A new codec test: `effect/testing/TestSchema`, its Effect forms and `verifyGeneration` only
  (`docs/standards/schema-first.md`, SF-7).
- **A test narrows with an assert, never a check.** `assertSome`, `assertNone`, `assertDefined`, `assertSuccess`,
  `assertFailure`, `assertExitSuccess` and `assertExitFailure` from `@effect/vitest/utils` narrow the type and fail
  with the value. No `if (x === undefined)`, no `??`, no `if (O.isSome(x))` around an expectation: `defaults:check`
  counts those in tests too.
- **Fast by default.** A test that needs sign-in or a real database is slow: name it `*.slow.test.ts`, and write it
  only when the rule cannot be shown another way. `bun run check` runs the fast tests; `bun run check:full` runs all.
- **Tests run in Node under the same Effect rules.** Read a sample file with
  `import text from "../../public/samples/items_messy.csv?raw"`. `node:fs` fails `bun run check`. A test that
  reads a binary file (a PDF) is to read it without `node:fs` and without a diagnostics comment; no reader for that is
  set up yet. The eight test files that read one through `node:fs` today do it under an `@effect-diagnostics` comment
  held in `ledgers/diagnostics.json` of each package, and come off as they move. No new such comment is
  written (`diagnostics:check` refuses one), and a test writes no Promise: for example no `async` function,
  `await`, `new Promise`, `Promise.*` call or `.then` chain (`promises:check`; a Promise a call hands back without naming one
  is caught by TypeScript's checker, unless it is returned into a slot whose own type asks for one). Provide layers with `layer(...)` from `@effect/vitest`, not `Effect.provide` inside the test.

In `src/web` the same compiler flags apply, but the type-check's rules that forbid native array methods, truthiness
checks, `async` and browser globals are off there; `async` is refused everywhere all the same, by `promises:check`. The vendored components in `packages/foundation/ui-system/ui/src/components` (`@inventory/ui`) are not checked by the Effect
diagnostics at all.

## Platform: Cloudflare Workers and D1

The API runs in workerd, locally and deployed. When Vite runs the Worker alone, `apps/inventory/cloudflare.config.ts`
is the Worker: its bindings, its settings and its assets. It hands the Worker only the names it declares, so
`vite.config.ts` declares each name `.dev.vars` sets (`src/build/LocalSettings.rules.ts`). `wrangler.jsonc` only names
the database for `wrangler d1` (`bun run db migrate`), and both keep the local database in `.wrangler/state`.
`vite build` writes the Worker and its assets to `.cloudflare/output/v1/workers/default/` (`bundle/` and `assets/`).
A deployed stage is the stack's (`packages/infra`).

Measured in this repo:

- **No interactive transactions.** `sql.withTransaction` dies on D1. For several writes that must succeed or fail
  together, build the statements and run `D1Client.batch([...])`: one atomic batch. 3,000 single-row inserts in one
  batch took 73 ms locally.
- **At most 100 bound parameters per statement.** A multi-row `sql.insert(rows)` fails with "too many SQL variables"
  past that (30 rows of 4 columns already fails). Write many rows as one `yield* sql.batch(statements)` (with
  `const sql = yield* D1Client.D1Client`) of single-row statements, each
  `INSERT ... ON CONFLICT (organizationId, key) DO NOTHING RETURNING id`. A second import of the same file then adds
  nothing, and you can tell the person how many rows were already there. Pattern 1 in `docs/patterns.md` has the code.
- **No filesystem.** Read uploaded files in the browser, or send their text in a JSON payload. Do not use multipart
  persistence.
- **Spreadsheets (.csv, .xlsx)**: the reader is installed; do not write another. `startUpload` from
  `@inventory/catalog-web/Upload/Upload.atoms` takes an upload request with the file, a sheet choice and an `onEnd` callback. It
  reads a chosen .csv or .xlsx in a worker into one table with typed cells and Notes, then sends its rows to the
  server in pieces (`POST /api/v1/imports/uploads`, then the chunks, then finish), with its progress and Cancel;
  `SheetChooser` picks the sheet. Pattern 7 in `docs/patterns.md` has the shape, the limits and the samples.
  A file that cannot be read or staged is a `FileProblem` (`packages/catalog/contract/src/Staging/values/FileProblem.value.ts`), data the screen shows; a
  server step that stages a file answers 200 with `StagingOutcome`, what it made or that problem.
- **PDFs**: `unpdf` reads text from a PDF in the browser and in the Worker. Nothing for PDFs is installed.
- **Secrets** and settings come from `cloudflare.config.ts` `env` and `.dev.vars` locally, and from the stack deployed
  (`packages/infra/src/Inventory.stack.ts`, the Worker's `env`), and are read only through `src/server/Settings.config.ts` (secrets as `Config.Redacted`; pattern 9). No agent reads or
  prints `.dev.vars`: the app and the project's scripts read it themselves. New bindings are
  declared in `cloudflare.config.ts` and typed in `src/server/env.d.ts`; each new variable goes in `.dev.vars.example`.
- **Security headers** are in `public/_headers` (static files) and `src/server/Security.rules.ts` (API): nothing from
  another origin, no inline `<script>`. Check `bun run start` if you add anything that loads a resource.
- A request whose payload does not match its Schema gets a `400` problem document naming every wrong field and its
  rule (`HttpApiMiddleware.ProblemDetails` on the `Api`). Bound every string in a payload (`Schema.isMaxLength`).
  Problems in a person's data are not request errors: review every row with a pure function, write the good ones in
  one batch, and say what happened to every row as data (the import's commit and its `ImportResult`).
- Columns are camelCase, the same as the Schema fields. Dates are ISO strings.

## Identity and permissions

Sign-in is Better Auth: `@inventory/access-host/SessionIdentity` turns the session cookie into the actor
([docs/auth.md](auth.md)). `HeaderIdentity` in `@inventory/access-host/AccessTest` (a header names the member) is
for tests only. The browser
asks who is signed in once (the `session` atom of `@inventory/access-web/Session/Session.atoms`, `GET /api/v1/identity/session`; a
screen reads `member` from `@inventory/client/Member.atoms`). Every read is kept per member and organization, so
another account or another organization starts from nothing, and a sign-out lets every read go. What must stay real
in every new endpoint:

- Attach `.middleware(Identity)` to the group. Read the actor with `yield* CurrentActor`. Never accept an
  organization or member id from a payload.
- Every table that holds customer data has `organizationId`, every query filters on it, its indexes start with it,
  and a child row references its parent by `(organizationId, id)`; `Tenancy.slow.test.ts` reads the schema and
  checks every table that has `organizationId`.
- Anything that writes starts with `yield* requireRole("editor")` (or `"admin"`). The UI mirrors the rule with
  `hasRole` so nobody is offered a button that will be refused. A write is safe to send twice: it names what it acts
  on (an upload's key, the revision an edit was made on, an import still open), so a retry writes once;
  `newRequestId()` makes a key once per press for a new write that has nothing of its own. A write from another site
  is refused before identity (`SameOrigin`).
- Anything that changes data records an `Activity` row saying who did what.
- People are told apart by id (`actor.id`), never by name. A name is not unique and its owner can change it, so a
  rule such as "nobody approves their own count" compares ids.
- Server code acting as an agent runs inside `asAgent(...)`: it acts for the signed-in person, never above their
  role, and is named in `Activity` ([docs/auth.md](auth.md), "Agents act for a person").

## AI features

Two rules shape any plan that uses a model:

- **The app must be complete without a key.** Whoever runs this may not have a key. Every AI feature has a non-AI path that is good on its own, and the UI says
  which one produced a result.
- A model proposes; it never writes. Anything it suggests lands as a draft, goes through the same validation and
  permission checks as a person's input, and the person confirms it.

**Before writing any code that calls a model**, read patterns 3 to 6 in `docs/patterns.md`: `askModel` and the `OpenRouter` service,
what to send a small model, cost and tool loops, and model-written HTML. The model id defaults
to `AI_MODEL` in `cloudflare.config.ts`, and `AI_MODEL` in `.dev.vars` can override it, so read it from
`/api/v1/system/status`; do not hardcode a model name. One retry policy, `ModelPolicy` in `@beep/openrouter`: never add another; end every AI
feature with `answeredByRules(...)` and show `answeredBy` on screen. **Every model call takes one call from the day's
allowance first** (`ModelAllowanceGateway.take(purpose)` from `@inventory/usage-contract/Allowance/ModelAllowance.port`, before the
call): a new model feature adds its purpose to `ModelCallPurpose` (`@inventory/usage-contract/Allowance/values/ModelCallPurpose.value`), and when the allowance is used up it says so and its rules
answer, as the table assistant does (`packages/catalog/domain/src/Assistant/Assistant.handler.ts`).

## Comments and documentation

Comments are for the next person who has to change this, not for the compiler. Every rule is in
[standards/documentation.md](standards/documentation.md) (DOC-1 to DOC-20), each with its check; the
`documentation` skill teaches the layout with worked examples. In short:

- **Every export has a doc block**, except a schema's type or namespace twin. Its lead says what the export is for,
  in the business's words, and never restates the type. Then **When to use**, **Details** (what a parameter means
  goes here) and **Gotchas**, each at most once and only when it says something.
- **An example is a titled heading over a `ts` fence**, spelled `**Example** (Title)` (DOC-6), which the test tier type-checks and runs, with `// =>` lines as its assertions; a fence that needs a
  service a test cannot give (D1, a session) is `ts check`, type-checked only.
- **The tags are `@see`, `@deprecated`, `@default` and `@category`** (in any order, DOC-4). No
  `@example`, `@param`, `@returns`, `@typeParam`, `@since`, `@stability` or `@author`. A link is
  `@see {@link X} for <purpose>`.
- **Every export has one `@category`** of the thirteen; where the declaration decides it, it is generated. A dual has
  one shared block and a short block on each overload naming its form, with one example in it.
- **An exported plain schema ends with `$I.annotate("Name", { description })` in its pipe**, and an API payload field a person can leave out, or
  whose name is unclear, has `annotateKey` (with `messageMissingKey`): the same text is the code's doc, the OpenAPI
  document's and the model's. The description is the lead of the schema's doc block. Required on every new schema.
- **Every source module opens with a JSDoc header, never a `//` comment**: two or three lines on the file's role and
  the one thing a reader must not break, then `@packageDocumentation` (see
  `packages/access/host/src/PeopleStore.adapter.ts`). A test, a configuration file or a vendored ui component may go
  without one; if it has one, it is JSDoc. Only a hashbang or a tool's directive comment comes before it, and a
  `"use client"` after it (`docs/standards/idioms.md`, ID-2; `module-headers:check`).
- **React components**: one line on what the person does with it. Document a prop only when its name is not enough.
- **A comment explains why**, and what was rejected. It carries no date, no person's name, no goal, step or pull
  request number and no repository path: code is named in backticks or linked. A comment that rests on a decision
  names it as `decision: <slug>`, the name of a file of a `decisions/` folder. A warning in a body starts
  `// hazard:`; on a declaration it is **Gotchas**. No commented-out code, and no `TODO` without its reason.

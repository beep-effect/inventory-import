---
type: History
title: "Step 4: the driver, designed and probed"
description: The design of step 4 of goals/drizzle (the Drizzle service in @beep/d1, the bridge into D1.batch, the date and bigint column types, the refused check as a named defect, the D1Test Drizzle layer, the tests), what four throwaway probes outside the tree showed on 2026-12-03 before any code was written, and what was then built, and the die built after Benjamin's answer.
from: goals/drizzle
---

# Step 4, 2026-12-03: design and probes

Nothing of the product is built yet. The probes ran in a scratch folder outside the tree, never committed:
`drizzle-orm@1.0.0-rc.6` from npm (it has no dependencies of its own) beside symlinks to this worktree's installed
`effect` 4.2.0, `@effect/sql-d1` 4.2.0, `wrangler` 4.170.0, `@alchemy.run/cloudflare`, `@alchemy.run/sql` and
`typescript` 7.0.2, under Node 22.23.4 (the repository's pin), with vitest 5.1.2 and `@effect/vitest`. They imported
`packages/drivers/d1/src/D1.service.ts` and `D1.test-layer.ts` from this branch by path, so the D1 under test is
local workerd through wrangler's platform proxy, as the repository's slow tests use it.

## What the probes showed

### (a) drizzle rc.6 against effect 4.2.0: it type-checks and runs

- **Type-check, the repository's profile.** `tsrs` with `tsconfig.base.json` (skipLibCheck on, every Effect
  language-service rule an error) over a `Drizzle` service, its layer and two column types: **0 diagnostics**, once two
  things were written as the profile wants. An exported `customType(...)` result is refused
  (`missingPipeableSignature`: its signature is `(name, config?)`), so each column type is exported as a one-argument
  function over it. `Effect.provide(DefaultServices)` inside the layer is refused (`strictEffectProvide`), so the layer
  is `Layer.effect(...).pipe(Layer.provide(EffectLogger.Default))`. Plain `tsc` 7.0.2 with the same options: 0 errors.
- **With skipLibCheck off**, drizzle's own declarations fail, none of it about Effect: `SQLiteDatabaseBuilders`,
  `PgDatabaseBuilders` and `MySqlDatabaseBuilders` are named in `*-core/db.d.ts` and declared nowhere (an emit fault of
  rc.6); `effect-d1/session.d.ts` names the global `D1Result`, which only `@cloudflare/workers-types` as an ambient
  type declares (`@beep/d1`'s `types: ["node"]` does not load it, so `EffectSQLiteD1RunResult` is `any` there; it types
  only `db.run()`'s answer); and with the Workers types alone, `Buffer` as a type in the mssql and mysql codecs.
- **At run time** every effect-core and effect-d1 path used ran on 4.2.0: `make` (`Context.Service` with `make`,
  `Effectable.Prototype`, `Schema.TaggedError`), a select yielded as an Effect, an insert run directly, and
  `db.transaction`, which fails with "transactions are not supported in D1", as the decision read it.

### (b) a builder's `.toSQL()` in `D1.statement`, and a mixed batch: commits together, fails together

- `db.insert(note).values({ id: "x1", body: "hello" }).toSQL()` gave
  `insert into "note" ("id", "body", "count", "at", "last") values (?, ?, ?, null, null)` with params
  `["x1", "hello", 0]`; `client.unsafe(sql, params)` inside `D1.statement`'s `execute`, run by `D1.run`, wrote it, and an
  effect-d1 select read it back (`{"id":"x1","body":"hello","count":0,"at":null,"last":null}`).
- Worth knowing for the tables: an insert binds a column's declared `.default(...)` and writes a literal `null` for a
  column it has no value or default for. A `NOT NULL` column whose default lives only in a migration would fail, so a
  table must declare every default its migration has (the drift check of step 8 holds that).
- A batch of a Drizzle-built insert and a hand-written one committed both rows. A batch of a Drizzle-built insert
  then a hand-written one that broke the primary key wrote neither; a batch of a hand-written insert then a
  Drizzle-built one refused by a check wrote neither.
- A builder can throw before any SQL exists: `db.update(note).set({}).toSQL()` throws "No values to set".

### (c) how a refused check reaches us

Through `D1.batch` and `D1.run` alike, on the platform proxy:

```
D1Error { stage: "execute", statement: 0 }
  .cause   SqlError "Failed to execute batch" (D1.run: "Failed to execute statement")
  .reason  UnknownError { operation: "execute" }
  .cause   Error "D1_ERROR: CHECK constraint failed: note_body_nonempty: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_CHECK)"
  .cause   Error "CHECK constraint failed: note_body_nonempty: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_CHECK)"
```

- A type-guard check (`typeof(count) = 'integer' AND count >= 0`, given 2.5) reads the same with its name,
  `note_count_count`. An unnamed check gives its expression instead of a name:
  `CHECK constraint failed: length("id") < 40`. A primary key: `UNIQUE constraint failed: note.id`. None of these
  messages holds a bound value.
- `@effect/sql-d1` reports every D1 failure as one `UnknownError`; the only place the check's name is, is the message
  of the error D1 threw.
- The same insert run directly on effect-d1 fails with `EffectDrizzleQueryError`, whose message is
  `Failed query: insert into "note" (...) values (?, ?, ?, null, null)`: no params, since `paramsInErrors` is off. Its
  `cause` is an Effect `Cause`, not the `SqlError`; `Cause.squash` of it is the `SqlError` above.
- Not checked: the text on a deployed D1. It was read from workerd's local D1 only.

### (d) the model Worker's lazy client

- `modelD1` (`D1.layerFromClient` over Alchemy's `SQL.D1Layer`, given a bare Effect of the test binding, as
  `apps/model/test/Database.slow.test.ts` does) with effect-d1's `make` over its `D1Client`: in one execution scope a
  mixed batch committed, a Drizzle select read both rows, and a batch refused by `note_body_nonempty` wrote nothing and
  reached us exactly as in (c). So effect-d1 sits on the deferred client as it is; nothing is added to `@beep/d1` for
  it, and `@beep/d1` still imports nothing of Alchemy.
- **Building the layer runs nothing.** `Layer.build` of the Drizzle layer over a `D1Client` that records every
  property read, then building a select's SQL on it: zero reads of the client. `make` keeps the client and touches it
  only when a query runs.
- Not shown: that a read outside an execution is a defect. `it.effect` provides a scope, so the "outside" read in the
  probe succeeded; the rule is the deferred client's, unchanged by Drizzle.

### The date and bigint column types, on the same binding

- A `customType<{ data: string; driverData: string }>` declared `date`, whose `toDriver` writes a `Date` as its ISO
  text and passes a string through, and one declared `bigint` (`data: number`): a plain `drizzle-orm/d1` instance
  (Better Auth's, by decision) inserted a `Date` and the number `1764756000123`; the stored values were text
  `2026-12-03T10:00:00.000Z` (`typeof` text) and integer. effect-d1 read back the same text and number. The plain
  instance's `gt(at, new Date(...))` bound `"2026-12-03T12:00:00.000Z"` and compared as text, answering the right row.
- Both columns report `dataType` `custom` and SQL types `date` and `bigint`.
- Not run: Better Auth's adapter itself. Read from `@better-auth/drizzle-adapter` 1.7.29: it converts a `Date` only
  for a column whose `dataType` starts `string` (`toDriverDate`), so for these columns it passes the `Date` to our
  `toDriver`, and it turns what it reads from a `date` field into a `Date` (`fromDriverDate`, a string or a Date). Step
  6's `diffSchema` and step 9's sign-in prove it.

## The design

### Schemas first

- **`CheckName`** (`src/D1Check.schema.ts`, exported `./D1Check`): the name of a check as TB-10 writes it,
  `<table>_<column>_<rule>`, three segments of letters and digits, the first a letter, joined by `_`; decoded into
  `{ table, column, rule }`. Step 5's naming function writes it, and this schema is what it writes.
- **`D1CheckRefused`** (`src/D1.errors.ts`, beside `D1BatchMismatch`): a tagged error, `{ table, check }`, `check` a
  `CheckName`. Its message: "D1 refused a write by the check <check> on <table>". It goes to `Effect.die`, never to a
  caller's failure channel. With its `Encoded` namespace and its encoded drift line.
- **`D1Error`** is unchanged. A builder that throws is its stage `encode`: the request's encoded value could not be
  made into SQL.

### The service, `@beep/d1/Drizzle` (`src/Drizzle.service.ts`)

```ts
import type * as D1Client from "@effect/sql-d1/D1Client"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1"

/** What `Drizzle` holds: effect-d1's database, no relations, and the D1Client it runs on. */
export interface DrizzleShape extends SQLiteD1Drizzle.EffectSQLiteD1Database {
  readonly $client: D1Client.D1Client
}

export class Drizzle extends Context.Service<Drizzle, DrizzleShape>()($I`Drizzle`) {
  /** Over the D1Client in context; runs no query while built. */
  static readonly layer: Layer.Layer<Drizzle, never, D1Client.D1Client>

  /**
   * A write built with Drizzle, as the pending statement `D1.run` and `D1.batch` take. Resolved once (an adapter
   * yields it while its Layer is built); each call encodes its request, builds the query inside Effect.try, and hands
   * `.toSQL()` to `$client.unsafe`.
   */
  static readonly statement: <Req extends S.Constraint, Res extends S.Constraint>(options: {
    readonly Request: Req
    readonly Result: Res
    readonly build: (
      request: Req["Encoded"],
      db: DrizzleShape
    ) => { readonly toSQL: () => { readonly sql: string; readonly params: ReadonlyArray<unknown> } }
  }) => Effect.Effect<
    (request: Req["Type"]) => Pending<Res["Type"], D1Error, Req["EncodingServices"] | Res["DecodingServices"]>,
    never,
    Drizzle
  >

  /**
   * A read run on effect-d1: built inside Effect.try, its failure a D1Error at `execute` (EffectDrizzleQueryError
   * kept as its cause). For `SqlSchema.findAll` and `findOneOption`'s `execute`, so rows decode through the row schema.
   */
  static readonly query: <A>(
    build: (db: DrizzleShape) => Effect.Effect<A, EffectDrizzleQueryError>
  ) => Effect.Effect<A, D1Error, Drizzle>
}
```

- The layer is `Layer.effect(Drizzle, SQLiteD1Drizzle.make({ paramsInErrors: false }))` with
  `Layer.provide(SQLiteD1Drizzle.EffectLogger.Default)` (the no-op logger: the D1 client already opens a span a
  statement). No relations (core builders only), no codecs of our own: effect-d1's are the defaults, and the tables
  declare each column in its stored form (plain `integer` and `text`, no `mode: "boolean"` or timestamp modes), so a
  selected row is the row schema's encoded side and decodes as today's rows do.
- `statement` and `query` are `Effect.fn` / `Effect.fnUntraced` inside, as `D1.statement` is. `$client` is the
  `D1Client` effect-d1 already keeps on the database (`make` sets it), so the bridge needs no second service.
- **The bridge statement passes `D1.batch` as it is**: `D1Query.statement` is the `Statement` `unsafe` returns.
- `D1.layer({ db })`, `D1.layerFromClient` and `modelD1` stay as they are. A store that moves to Drizzle (steps 13
  and 14) provides `Drizzle.layer` beside `D1` where its Layer is built; the model Worker's `modelD1` gains it then.

### The refused check, driver-wide

- In `D1.layerFromClient`'s `run` and in `runBatch`, the execute-stage failure is read before it becomes a
  `D1Error`: if the message of the error D1 threw (`SqlError` → `reason.cause.message`) says
  `CHECK constraint failed: <name>:` and `<name>` decodes as a `CheckName`, the statement dies with
  `D1CheckRefused({ table, check })`. Anything else stays the `D1Error` it is today, an unnamed check included (all 52
  of today's checks are unnamed; they keep their current failure until step 12 names them). `Drizzle.query` reads its
  `Cause` the same way (squashed), though our reads refuse nothing.
- The reader is one pure function, `refusedCheck(cause: unknown): Option<D1CheckRefused>`, in `src/internal/`.
  No bound value is read, logged or kept; the message's own text is not kept either, only the name.
- The person sees the "on our side" sentence with a reference: a defect already reaches them that way.

### The column types, `@beep/d1/DrizzleColumn` (`src/DrizzleColumn.rules.ts`)

```ts
/** Better Auth's `date` column, stored as D1Instant's text. A `Date` (Better Auth's) is written as its ISO text. */
export const date = (name: string) => dateColumn(name)    // customType<{ data: string; driverData: string }>, SQL type "date"
/** Better Auth's `bigint` column, stored and read as a number. */
export const bigint = (name: string) => bigintColumn(name) // customType<{ data: number; driverData: number }>, SQL type "bigint"
```

- `data` is the stored text, not a `Date`, so the column equals its row schema's encoded side (`D1Instant.Encoded`)
  and step 8's parity test needs no exception. `toDriver` takes `string | Date` (`P.isDate`, then `toISOString`), so
  the `Date` Better Auth's adapter passes in a write or a `where` is written as the same text; `fromDriver` is the
  identity, and the adapter makes its `Date` from the text.
- A file of its own so a table file imports only `drizzle-orm/sqlite-core` through it, never effect-d1: the site
  Worker's Better Auth reads the same tables (decision: a plain `drizzle-orm/d1` instance).

### D1Test

`D1Test.layer(options)` gives `Drizzle` too, `Drizzle.layer` provided over its `D1Client`: its type grows by one
service, and no caller changes. That is the "D1Test Drizzle layer" of the plan's row; it is test-only, like the rest
of the subpath.

### package.json, exports and boundaries

- `@beep/d1` depends on `"drizzle-orm": "catalog:"` (the root catalog pins `1.0.0-rc.6`; `bun.lock` changes, so the
  full check runs locally once before the push). Its description names Drizzle.
- Exact export keys: `"./Drizzle": "./src/Drizzle.service.ts"`, `"./DrizzleColumn": "./src/DrizzleColumn.rules.ts"`,
  `"./D1Check": "./src/D1Check.schema.ts"`.
- Boundaries: nothing to add. Step 3's law already lets `@beep/d1` declare and import `drizzle-orm`; the app's browser
  code imports no part of `@beep/d1`.
- `apps/model` needs nothing in `src` for this step; its slow test composes `Drizzle.layer` over `modelD1`.

### Tests

In `packages/drivers/d1`:

- `test/Drizzle.slow.test.ts`, on `D1Test` with a new fixture migration that makes a table with named checks
  (`0003_checked.sql` in `note migrations`, a type guard among them) and its Drizzle table in a fixture file:
  1. a Drizzle-built insert through `D1.run`, read back by `Drizzle.query` and decoded by its row schema;
  2. a mixed batch commits together, a Drizzle-built statement first and then last;
  3. it fails together: the hand-written statement fails (primary key), then the Drizzle-built one; neither lands;
  4. a named check refused in a batch dies with `D1CheckRefused` naming the table and the check, nothing lands, and
     the bound value is in neither the defect nor `Cause.pretty`; the same through `D1.run`; the type guard's refusal;
  5. an unnamed check still fails as `D1Error` at `execute`;
  6. a builder that throws (`set({})`) fails as `D1Error` at `encode` and sends nothing;
  7. the column types: a `Date` written through a plain `drizzle-orm/d1` instance on the binding is stored as text
     that `D1Instant` decodes, read back the same by effect-d1, compared as text in a `where`; `bigint` stores an
     integer and reads a number.
- `test/Drizzle.test.ts` (fast): building `Drizzle.layer` reads nothing of its client; `refusedCheck` against D1's
  message forms: a named check, a type guard, an unnamed expression, a `UNIQUE` and a `FOREIGN KEY` failure, a name
  of two segments; `CheckName` property tests (every decoded name re-encodes to itself).
- `D1CheckRefused`'s encoded drift line (`encoded:write`).

In `apps/model`: `test/Database.slow.test.ts` gains a Drizzle read and a mixed batch on the lazy client, in one
execution scope. Its "writes neither row of a batch whose second statement fails" test changes: it fails today by
`note_body_nonempty`, a named check, which now dies as `D1CheckRefused`; it keeps its rollback proof with a primary
key and asserts the defect beside it.

Then the documents: TB-15 and TB-16 say "Check: built" with these tests, SPEC acceptance "`@beep/d1/Drizzle`
exists ..." is ticked, and, since the step touches the driver, the messy sample goes through Confirm on a fresh
database (155 items) and is seen on screen before the pull request.

## Left for the builder, with a recommendation

- **D1 binds at most 100 values.** A Drizzle insert of many rows can pass that. Workerd's local D1 does refuse a 101st
  value ("too many SQL variables"; see the review below), which this line had left unchecked. Recommended: `Drizzle.statement` dies with a tagged error when `params.length > 100`, so a local
  test fails as production would.
- **Unused exports until step 6 and 13.** `DrizzleColumn` and most of `Drizzle` have only tests as users at first;
  whether the repository's unused-export check counts a test is to be seen when it runs.

## Built, 2026-12-03

Everything of the design but the die, which waits on Benjamin's answer below.

- **`@beep/d1/D1Check`** (`src/D1Check.schema.ts`): `CheckParts` and `CheckName`, a `TemplateLiteralParser` of three
  camelCase segments joined by `_`, decoded into `{ table, column, rule }` and written back; and `refusedCheck`, the
  reader, as a pure function beside the schema it decodes with (SF-8) rather than in `src/internal/`, since until the
  die is wired it is the entry a host or a test reads a refused check with. It follows `cause`, a `SqlError`'s
  `reason` and a `Cause`'s failures and defects, eight links at most, and keeps only the name.
- **`@beep/d1/Drizzle`** (`src/Drizzle.service.ts`): as designed, with one change of shape: `build` takes one value,
  `{ request, db }`, since the dual law refuses a named function of two. `Drizzle.query` turns a builder that throws
  into a `D1Error` at `encode`, and a failed query into one at `execute`.
- **`@beep/d1/DrizzleColumn`** (`src/DrizzleColumn.rules.ts`): `date` and `bigint` as designed.
- **`D1Test.layer`** gives `Drizzle` too; no caller changed.
- **Not built, on purpose:** `D1CheckRefused`, and the die in `D1.run` and `D1.batch`. The 100-value guard was left
  out here and built after the review below. The fixture table lives in its own folder, `test/fixtures/checked migrations/`, so the
  boundary test that counts the files of `note migrations` is unchanged.

### What the research left unchecked, now proved

- **A Drizzle-built statement in a real D1 batch: proved** on local workerd by
  `packages/drivers/d1/test/Drizzle.slow.test.ts`: a Drizzle-built and a hand-written insert commit in one `D1.batch`
  in either order, and a batch writes neither row when the hand-written one breaks the primary key or the
  Drizzle-built one breaks a named check. Not on a deployed D1.
- **drizzle rc.6 against effect 4.2.0: proved** for what we use: `tsrs` over `@beep/d1` with the repository's
  profile (skipLibCheck on) reports nothing, and every effect-d1 path the tests take runs (`make`, a select, a raw
  `db.all`, `$client.unsafe`). With skipLibCheck off drizzle's own declarations fail, as the probes found; nothing
  here turns it off.
- **effect-d1 on the model Worker's lazy client: in part** (as of the review below). `apps/model/test/Database.slow.test.ts`
  builds `Drizzle.layer` over `modelD1` in one execution beside a hand-written write; until the review it also ran
  effect-d1's raw `db.all` there, which a read no longer has. A Drizzle select and a Drizzle-built write in a batch on
  that client were shown by probe (d) only. Building the layer reads nothing of its client
  (`packages/drivers/d1/test/Drizzle.test.ts`, a client that counts every read).
- **Better Auth's adapter with a custom date column: in part.** The column writes a `Date` as its ISO text
  (`Drizzle.test.ts`) and a plain `drizzle-orm/d1` instance stores and compares the text (`Drizzle.slow.test.ts`);
  the adapter itself is still step 6's and step 9's.

### Review, 2026-12-03

Six findings from reviewers, each checked by reading or running:

- **The service handed out the whole database: fixed.** `DrizzleShape` was effect-d1's database, so a write built in
  `Drizzle.query` or yielded directly committed on its own, and `db.transaction` died unnamed. The shape is now
  `{ reads, prepare }`: `reads` is the select builders only (`DrizzleReads`), and the write builders
  (`DrizzleBuilders`) are given only inside `Drizzle.statement`'s `build`, through `prepare`. A type test holds it
  (`test/Drizzle.test.ts`). The model Worker's test used effect-d1's raw `db.all`, which a read no longer has; that
  folder may import neither `drizzle-orm` nor a table, so it now builds `Drizzle` on the deferred client without a
  query, and an effect-d1 select on that client rests on probe (d) until the model Worker's first table (step 13).
- **RETURNING handed `Result` D1's raw rows: fixed by refusing, not mapping.** Mapping by position (effect-d1's way)
  would need the rows as arrays, and `D1.batch` answers objects keyed by column name, where two fields of one column
  already collapse. So the bridge reads the builder's answered fields (`config.returning`, or a select's
  `config.fields`, internal to drizzle but pinned exactly) and refuses at `encode`, as `DrizzleAnswerRefused`, any
  field that is not a column under its own stored name. The doc of `Drizzle.statement` and TB-15 say `Result` decodes
  stored names and stored values. Slow test: a RETURNING by name and a whole `.returning()` decode, an alias is
  refused alone and in a batch, and nothing of either is written.
- **Local workerd does refuse a 101st value: confirmed and corrected.** A hand-written statement of 101 values is
  refused at `execute` with "too many SQL variables". The guard is now built: `Drizzle.statement` and `Drizzle.query`
  refuse more than 100 bound values at `encode` as `D1TooManyValues`, before anything is sent. Slow test of 100 and
  101 on all three paths.
- **Step 4's status cell said `done` (two findings): fixed.** It reads `doing` (the plan's status words are todo,
  doing, done and dropped) until the die is wired; the SPEC line "A refused check dies as a named Invariant (test)"
  stays unticked.
- **A refused check is still a failure, not a die: confirmed, not built.** `refusedCheck` is not called by `D1.run` or
  `D1.batch`. What it dies with is the question below; building it before the answer would choose for Benjamin.

### Checks run

Recorded in the commit's hand-back; the step 2 and step 3 conflict in `boundaries:check`
(`apps/inventory/test/stack/MigrationsRehoused.slow.test.ts` imports `@beep/d1` outside the server side) is still
there, unchanged by this step. The messy sample was not taken through Confirm: no code the app runs changed (the app
imports none of the new entries, and `D1.run` and `D1.batch` are as they were).

### Needs Benjamin

**What a refused check dies with.** The decision says it "dies with an Invariant naming the table and the check".
`@beep/d1` is a driver and may import only drivers and the foundation, not `@inventory/kernel`, where `Invariant`
lives; the die law allows "an `Invariant` or another tagged error".

1. **(Recommended)** `D1CheckRefused { table, check }`, the driver's own tagged defect beside `D1BatchMismatch`. It
   names the table and the check and reaches the person as the same "on our side" sentence. Nothing in the
   dependency rules changes.
2. Move `Invariant` to a foundation package both may import. A wider change outside this goal.
3. Let `@beep/d1` fail with a typed error and have each host turn it into `Invariant`. Every store then repeats the
   same mapping.

## The die, built after Benjamin's answer, 2026-12-03

Benjamin answered by dialog: "D1CheckRefused in the driver (Recommended)"
([decision](../../../explorations/ideal-architecture/decisions/2026-12-03-a-refused-check-dies-as-the-drivers-d1checkrefused.md),
linked from [a refused check is a named defect](../../../explorations/ideal-architecture/decisions/2026-12-03-a-refused-check-is-a-named-defect.md)).
Before it was built, `origin/main` (steps 2 and 3, #807 and #808) was merged into this branch: `bun.lock` taken from
main and `bun install` run, the three documents keeping main's words for steps 2 and 3 and this branch's for step 4.

- **`D1CheckRefused`** (`src/D1.errors.ts`, beside `D1BatchMismatch`): `{ table, check }`, `check` a `CheckName`, its
  message "D1 refused a write by the check <check> on <table>", its `Encoded` namespace and its drift line. Its static
  `orExecution` is what an SQL failure becomes: a die when `refusedCheck` reads one of our names, otherwise the
  `D1Error` at `execute` it always was.
- **`D1.run` and `D1.batch`** catch the SQL failure with it instead of mapping it to `D1Error.atExecution`. A batch
  refused by a named check wrote nothing before and writes nothing now; only what reaches the caller changed.
  `Drizzle.query` is unchanged: a read refuses no check.
- **Tests.** Fast (`test/Drizzle.test.ts`): a named check dies with the defect and fails with nothing, its message
  and encoded form; an unnamed check, a name of another form, `UNIQUE`, `NOT NULL`, `FOREIGN KEY` and an outage each
  stay a `D1Error` at `execute`. Slow on local workerd (`test/Drizzle.slow.test.ts`): a Drizzle-built and a
  hand-written statement each refused in a batch by `checked_body_nonempty`, and each refused alone through `D1.run`
  by the type guard `checked_count_count`, die with `D1CheckRefused` (the Exit's Cause holds that defect and no
  failure), none of their rows lands, and neither bound value is in `Cause.pretty`; an unnamed check, a primary key
  and a `NOT NULL` column stay a `D1Error`. `apps/model/test/Database.slow.test.ts` keeps its rollback proof with a
  primary key (a `D1Error`) and sees a batch refused by `note_body_nonempty` die with the defect, writing neither row.
- **Who relied on the old failure.** Only tests: the two named checks in the repository are the fixtures
  `checked_*` (`packages/drivers/d1`) and `note_body_nonempty` (`apps/model`), and both tests now expect the die. No
  product migration names a check: every check of 0001 to 0014 (0008's item checks among them) is unnamed, and none
  begins with a text of the `<table>_<column>_<rule>` form, so D1's message for each still reads as no name and each
  stays a `D1Error`. `apps/inventory/test/server/ItemChecks.slow.test.ts` writes through the raw `SqlClient`, not
  `D1.run`, and is unchanged. No product code catches a refused check.
- **Not checked:** the message's text on a deployed D1; the messy sample through Confirm (no code the app runs
  reaches a named check).
- **Checks run:** the full `bun run check` (`bun.lock` changed), 214 of 214 tasks; a first run under load timed out
  five hook tests of `@beep/repo-cli` at 30 s, which passed alone (2142 of 2142) and in the second full run, and
  flagged three test lines that narrowed an `Exit` by hand, rewritten with `Effect.sandbox`. `@beep/d1` fast (75) and
  slow (22), `apps/model` fast (108) and slow (18), the app's `ItemChecks`, `ItemRowStore` and `HeldItems` slow tests
  (13), and `bun run docs:check`: all pass.

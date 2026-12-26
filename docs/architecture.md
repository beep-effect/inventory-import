---
type: Guide
title: Architecture in four diagrams
description: The stored data model, one row through the import, one import through its steps, and how the layers depend on each other, as Mermaid diagrams read from the code.
tags: [architecture, data-model, import]
generated: { by: claude-code/claude-fable-5-2, at: 2026-11-18T18:30:00Z }
---

# Architecture in four diagrams

Each diagram was drawn from the files named under it, as they stood when this page was written. Every name in a
diagram is a name in that code. Where the code and this page disagree, the code is right.

## 1. What is stored

From the hosts' `*.table.ts` (`packages/catalog/host/src/ImportBatchRow.table.ts`, `ItemRow.table.ts` and the others
beside them) and `packages/catalog/contract/src/Item/Item.read.ts`.

```mermaid
erDiagram
  organization ||--o{ member : "organizationId"
  member ||--o{ activity : "organizationId, actorId"
  member ||--o{ importDraft : "organizationId, actorId"
  importDraft ||--o{ importChunk : "organizationId, importId"
  importDraft ||--o{ importDecision : "organizationId, importId"
  importDraft ||--o{ importBatchRow : "importId, by value"
  importBatchRow ||--o{ importOutcomeRow : "importId, by value"
  importBatchRow ||--o{ importChangeRow : "batch, by value"
  importBatchRow ||--o{ itemRow : "confirm, by value"
  itemRow ||--o{ Vendor : "fields.vendors, up to 3"
  itemRow ||--o| Dimensions : "fields.dimensions"
  organization {
    TEXT id PK
    TEXT name
  }
  member {
    TEXT id PK
    TEXT organizationId FK
    TEXT userId FK "the sign-in account"
    TEXT name
    TEXT role "admin, editor, viewer"
  }
  activity {
    TEXT organizationId PK
    TEXT id PK
    TEXT actorId FK
    TEXT action
  }
  importDraft {
    TEXT organizationId PK
    TEXT id PK
    TEXT fileName
    TEXT headJson "name, sheet, columns, notes"
    TEXT draftStanding "Open, Imported, TakenBack, Removed"
    TEXT choicesJson "column given to a field"
  }
  importChunk {
    TEXT organizationId PK
    TEXT importId PK
    INTEGER seq PK
    TEXT rowsJson "the staged rows, 500 to a chunk"
  }
  importDecision {
    TEXT organizationId PK
    TEXT importId PK
    TEXT rowId PK
    TEXT decisionJson "a RowDecision"
    TEXT decidedById FK
  }
  importBatchRow {
    TEXT organizationId PK
    TEXT id PK "the confirm's press"
    TEXT importId
    TEXT confirmedById
    INTEGER created "null until the items are written"
    TEXT takeBackId "null while in force"
    INTEGER removed "null until the take-back's walk ends"
  }
  importOutcomeRow {
    TEXT organizationId PK
    TEXT importId PK
    INTEGER rowNumber PK
    INTEGER part PK
    TEXT outcome "Created, Updated, Already, NotImported, TakenBack"
  }
  importChangeRow {
    TEXT organizationId PK
    TEXT batch PK
    INTEGER rowNumber PK
    INTEGER part PK
    TEXT field PK
    TEXT change "JSON text"
  }
  itemRow {
    TEXT organizationId PK
    TEXT item PK
    TEXT importId
    TEXT confirm "the press that created it"
    INTEGER sourceRow
    INTEGER sourcePart
    TEXT fields "the item's fields, JSON text"
    TEXT aisle "set by an edit, never an import"
    TEXT version "moves with every change"
  }
  Vendor {
    string vendorName
    string vendorSku
    string unitCost
    int leadTimeDays
    boolean isPreferred
  }
  Dimensions {
    number length
    number width
    number height
    string unit "cm, in"
  }
```

An item has the fifteen fields of `ItemFields`, from `sku` to `vendors`, stored together as JSON text in `itemRow` and
decoded through their Schema; `Vendor` and `Dimensions` are not tables but values inside them. The draft's own tables
(`importChunk`, `importDecision`) name their parent by `(organizationId, id)`, so a row of one organization cannot
point at a row of another. The four tables ending in `Row` are written from the model's events and name an import or a
confirm by its id alone, without a foreign key; every read of them names the organization. The tables they replaced
(`item`, `importBatch`, `importOutcome`, `importChange`, `importReplaced`) are still stored. The app
no longer reads or writes them; removing an import or an organization still clears its rows there. A file on its way
in sits in `importUpload` and `importUploadChunk` (not drawn) until it is whole, and then becomes an `importDraft`
with the same id.

**Tables and migrations.** The original fourteen migrations are SQL in
`migrations/`, one folder each (`<time>_<name>/migration.sql`, re-housed byte for byte for drizzle-kit), and the hosts query it with hand-written `sql` templates through `@beep/d1`.
[goals/drizzle](../goals/drizzle/PLAN.md) (Benjamin, 2026-12-03) declares each stored table once, as a Drizzle
`*.table.ts` in its context's host (catalog's in `catalog-host`, access's and Better Auth's in `access-host`) beside
the row schema that stays its source, with every invariant a check can hold. drizzle-kit then generates the
migrations after those fourteen, Alchemy still applies them, and the
stores move to Drizzle's builders through a `@beep/d1/Drizzle` service, every atomic write still one D1 batch. No
stored name or row changes. The rules, each with the step that builds its check, are in
[the tables standard](standards/tables.md). So far the versions are pinned in the root catalog (`config-sync:check`
holds them exact and paired), the migrations are re-housed, and the laws check the kinds `table` and `relations`, a host's
alone; a host reading another context's `.table.ts` files and nothing else of that host; Drizzle refused outside its
two drivers, the hosts, the app's `src/server/`, `cli/` and `drizzle.config.ts`, `apps/inventory/test/server/` and
`apps/model/src/`; and the app's browser code, everything outside its server side (those places and the rest of
`apps/model/`), importing no host and only `@beep/better-auth/Client` and `/ClientSchema` of the two drivers
(`bun run beep laws boundaries`). The driver is there too (step 4): `@beep/d1/Drizzle` over the `D1Client` both Workers
provide, its bridge that runs a write Drizzle built as a statement of `D1.batch`, `@beep/d1/D1Check`'s reader of a
refused check's name with `D1.run` and `D1.batch` dying by it as `D1CheckRefused`, and `@beep/d1/DrizzleColumn`'s
`date` and `bigint` column types. The access and catalog hosts declare 34 tables. Both Workers use the access tables for Better Auth through the
Promise-based D1 driver. The app's other stores still use the batch and query interfaces of `@beep/d1`.

## 2. One row through the import

From `packages/catalog/domain/src/Review/Review.rules.ts` (`RowOutcome`, `Proposal.confidence`, `RowDecision`), `packages/catalog/domain/src/Draft/ImportBatches.rules.ts` (what a confirm stores of each row) and the
words in `packages/review/src/Region/ReviewWords.data.ts` and `packages/catalog/web/src/Import/ImportWords.data.ts`.

```mermaid
stateDiagram-v2
  state "A row of the file" as Row
  state "Needs a decision" as Decision
  state "Cannot import" as Cannot
  state "Left out" as Out
  state "Already there" as Already
  state "Imported" as Created
  state "Updated" as Updated
  state "Not imported" as NotImported
  state "Taken back" as TakenBack
  [*] --> Row
  Row --> Ready: every value reads as written
  Row --> Ready: high confidence, a form-only fix applied by a rule
  Row --> Decision: medium, a proposal to accept or reject
  Row --> Decision: low, a question with alternatives
  Row --> Decision: stored item differs, keep or replace
  Row --> Cannot: a blocker, only a typed value settles it
  Row --> Already: the SKU is stored with the same values
  Decision --> Ready: accepted, chosen, or replace
  Decision --> Already: keep the stored item
  Cannot --> Ready: a value typed or chosen
  Ready --> Out: the person leaves the row out
  Decision --> Out: the person leaves the row out
  Cannot --> Out: the person leaves the row out
  Ready --> Created: confirm, a new item
  Ready --> Updated: confirm, replaces the stored item
  Already --> Already: confirm writes nothing
  Decision --> NotImported: confirm, with the reason
  Cannot --> NotImported: confirm, with the reason
  Out --> NotImported: confirm, with the reason
  Created --> TakenBack: take-back, nobody changed the item since
```

The review puts every row in exactly one of `ready`, `decision`, `cannot`, `out` and `already`, and the counts add up
to the rows of the file. A proposal's confidence says how it arrives: high is a change of form with one reading, in
force and listed as Auto-fixed unless undone; medium waits for an accept; low is a question with nothing preselected.
Once the confirm's items are written each row has one stored outcome (`Created`, `Updated`, `Already`,
`NotImported`), and a take-back turns `Created` into `TakenBack` only where nobody has changed the item since.

## 3. One import through its steps

From `packages/catalog/domain/src/Import/Import.aggregate.ts` and its `commands/` (`ConfirmImport`, `TakeBackImport`,
`ReopenImport`, `RemoveImport`), `packages/catalog/host/src/DraftStore.adapter.ts` (`importDraft.draftStanding`) and
`packages/catalog/web/src/Import/ImportPage.screen.tsx` (the steps Upload, Match, Review, Result).

```mermaid
stateDiagram-v2
  state "Upload, the file sent in pieces" as Uploading
  state "open" as Open {
    [*] --> Match: a required field found no column
    [*] --> Review
    Match --> Review: every required field has a column
    Review --> Match: change a column
  }
  state "imported, the Result step" as Imported
  state "takenBack, the Result step" as TakenBack
  [*] --> Uploading: beginUpload
  Uploading --> Uploading: putChunk
  Uploading --> Open: finishUpload
  Uploading --> [*]: discardUpload
  Open --> Imported: confirm
  Imported --> TakenBack: takeBack, no confirm left in force
  Imported --> Open: reopen
  TakenBack --> Open: reopen
  Open --> [*]: remove, no item in force
```

An import is `open` while its rows are being matched and reviewed. The confirm is recorded once, as one command on the
import, and flips it to `imported`; the page then shows the Result step whatever step the address asks for. The items
are written after it, 64 at a time, and the page says so until the last is in and the confirm's counts, outcomes and
changed values are stored. A take-back is recorded once too and marks the import `takenBack`; then its items go one by
one, one somebody changed is kept, and the page says the import is being taken back until the last has answered.
Reopening puts it back in Review, where rows an earlier confirm created count as already there.

## 4. How the parts depend on each other

From the imports in `src/`, `src/server/Models.service.ts`, `packages/catalog/domain/src/Assistant/Assistant.handler.ts` and the two callers of `review`
(`packages/catalog/web/src/Review/ReviewStep.atoms.ts`, `packages/catalog/domain/src/Import/Imports.handler.ts`).

```mermaid
flowchart LR
  web["catalog-web, access-web and src/web<br/>React screens, in the browser"]
  subgraph Worker["Cloudflare Worker"]
    server["catalog-host, access-host and src/server<br/>adapters, group Layers, composition"]
    assistant["TableAssistant"]
    calls["ModelCalls<br/>40 calls a day per organization"]
    ai["Ai<br/>the one model service"]
  end
  api["catalog-contract, access-contract and src/api/v1<br/>the HTTP contract"]
  domain["catalog-domain<br/>pure rules, ports and what each endpoint does<br/>review"]
  d1[("D1 (SQLite)")]
  web -->|imports| api
  server -->|imports| api
  domain -->|imports| api
  web -. "calls /api/v1" .-> server
  web -->|"ReviewStep runs review"| domain
  server -->|"the imports endpoints run review"| domain
  server --> d1
  assistant --> calls
  calls -->|"take, before each call"| d1
  assistant --> ai
```

The Website Worker loads the app, its auth and storage bindings, and its model client on the first
request that reaches the Worker. The entry in `worker.main.ts` shares one build promise per isolate,
including while the router and tracing layers are starting. If initialization fails, waiting requests
get the API's empty 500 with its security headers, and the next request can retry. Cloudflare serves
static files and the SPA directly. Each API request still finishes its tracing through `waitUntil`.

CI records the local Wrangler startup profile's active CPU time in the job summary after the build.
Run `bun run beep app build startup` to reproduce that measurement. The local number depends on the runner
and carries no pass threshold.

Dependencies point one way: the browser, the Worker and the domain all import the contract; the domain never imports a
driver, a host or the server; and the browser never imports the server. The review screen and the confirm run the same
pure `review` on the same staged rows and decisions, so the server refuses what the preview refused. Every model call
first takes one from the organization's daily allowance, a `TakeCall` sent to the usage model (`src/server/Models.service.ts`:
over the service binding to the model's Worker, or in memory under plain Vite); when it is used up, or there is no
key, the feature's rules answer.

<!-- The two sections below moved here from CLAUDE.md word for word on 2026-11-26 (goals/focus-and-friction, step 4). -->

## What is there

After the one-time workstation setup, `bun install && bun run dev` starts Inventory. The dev command writes the
sign-in secret into `.dev.vars` the first time. [Local development in a worktree](local-development.md)

- **The frame**: a sidebar with the organization (a picker when there are two), the pages and the signed-in person's
  menu (theme, sign-out, the test accounts), a breadcrumb in the bar beside it, and `PageHeader` for each page's
  title row (`src/web/Shell/AppShell.component.tsx`, `AppSidebar.component.tsx`, `packages/foundation/ui-system/ui/src/PageHeader.component.tsx`, `src/web/Shell/Workspace.component.tsx`).
  **The sidebar lists only screens that exist**, and only those offered to the member's role: each is one line in
  `appPages` (`Shell.data.ts`, with the lowest role it is offered to) and one branch in `Workspace.component.tsx`. A screen with no use is deleted, not hidden: its page file, its branch, its line, its endpoints
  and service if nothing else uses them, and its tests. Ask Benjamin before deleting one.
- **Sign-in** (Better Auth: accounts, organizations, roles, sessions; [docs/auth.md](auth.md)). In development
  the app opens already signed in as the first test account, Dana Whitfield, admin of Example Works (test),
  through a real session (the `developmentSignIn` atom in `src/web/Shell/Shell.atoms.ts`). The other test accounts are
  one click away in the user menu ("Sign in as a test account"). After a sign-out that tab shows the sign-in page. A
  production build always shows the sign-in page, and offers no test accounts.
- **The import of a file of items**, in four steps, each its own file in `@inventory/catalog-web` (`packages/catalog/web/src/`), on the page
  `packages/catalog/web/src/Import/ImportPage.screen.tsx` (the import and its step are in the address, so a refresh lands on the same step):

  | Step | File | What it does |
  | --- | --- | --- |
  | Upload | `Upload/UploadStep.screen.tsx` | A .csv or .xlsx read in a worker and sent up in pieces, with progress and Cancel (the upload's atoms, `@inventory/catalog-web/Upload/Upload.atoms`); "Use items_messy.csv" (each sample its own button) and a download link; the open imports with Continue and Remove |
  | Match | `Match/MatchStep.screen.tsx` | Which file column fills which field, by heading, changed by hand; shown when a required field found no column. Review waits until every required field has a column and names the ones left |
  | Review | `Review/ReviewStep.screen.tsx`, `Review/ImportReview.rules.ts` | The review region (`@inventory/review`, `packages/review`) on the rows: accept a proposal for a row or a group, pick one of two readings, type a value, keep one of two rows, leave a row out, undo and redo; the confirm button says what it will import |
  | Result | `Result/ResultStep.screen.tsx` | What the confirm did, counted from what is stored, the rows not imported downloadable with their reasons, and the take-back (a changed record is kept and named) |

  The server stages the file and runs the same pure `review` (`packages/catalog/domain/src/Review/Review.rules.ts`) at the confirm
  (`packages/catalog/domain/src/Import/Imports.handler.ts`). Loading the same file again creates nothing: its rows are "Already
  there", counted from the stored SKU keys.
- **The Items page** (`packages/catalog/web/src/Items/ItemsPage.screen.tsx`): the data table paged, sorted and filtered by the server
  (`packages/catalog/host/src/ItemPages.adapter.ts`), one search box that finds every word in any order and forgives one wrong letter (a
  full-text index in the migration, `packages/catalog/domain/src/Item/ItemSearch.rules.ts`), the table assistant (a request in words becomes a
  checked change to the view: `packages/catalog/web/src/Assistant/TableAssistant.component.tsx`, `packages/catalog/domain/src/Assistant/Assistant.handler.ts`), and an
  editor for one item (`Items/ItemEditor.component.tsx`, editors and admins). With no key the assistant's fixed rules answer and
  it says so.
- **Activity** (`src/web/Activity/ActivityPage.screen.tsx`): every value an import wrote that differs from its file, who decided
  it, and the audit trail of uploads, imports, take-backs and changes of role. Its Imports view lists every confirmed file in the organization, newest confirmation first. Upload shows the newest 50. A confirm or a take-back
  that failed before the app accepted it is there too, as "Import failed, nothing was written" or "Take-back failed, nothing was changed", with the file's
  name, who tried and the reference (`ImportStore.failed`, written after the press failed: `docs/standards/errors.md`).
- **People** (`@inventory/access-web/People/PeoplePage.screen`): who is in the organization; an admin adds a person by the email they
  signed up with, changes a role or removes someone, and the organization always keeps an admin: the only admin's
  Remove is held, and says why beside it.
- **Model calls today** (`src/web/Usage/ModelCallsPage.screen.tsx`), offered to an admin only (`offeredPages` in
  `src/web/Shell/Shell.rules.ts`, each page's `role` in `appPages`): the day's model calls used and left, followed live
  from the usage model's `AllowanceToday` and worked out against today's UTC day. The read itself is open to every
  member of the organization. Below them, the past days: the last 90 closed days of model calls, newest first, from
  `AllowanceDays`, which only an admin of the organization may read.
- **Each day's model calls closed into a history**: the usage model's `CloseDay`, sent at 00:05 UTC by the model
  Worker's daily cron (`apps/model/src/DayClose.host.ts`, `closeEndedDays`), records `DayClosed` with the finished day's
  count; the first call of a later day records it first when no cron has. `AllowanceDays` holds the last 90 closed days and
  is on the usage member Api for the organization's admins.
- **One model service** (`@beep/openrouter`, set up by the app in `src/server/Model.layer.ts` and asked through `@inventory/catalog-host/Model`) with **one daily allowance** (the usage context's `ModelAllowanceGateway`, 40 calls a
  day per organization, taken before each call): every model feature draws on it, and when it is used up the feature
  says so in plain words and its rules answer. `GET /api/v1/system/status` says whether a model is on.

The sample files are in `public/samples/` (`items_messy.csv`, 200 rows, and `items_clean.csv`, 25). The messy sample
is the standing end-to-end proof: imported through Confirm it stores 155 items, and the result screen, the Items
table and the stored rows agree.

## Layout

```
apps/inventory/         The app: the Worker and the SPA, one Vite build. Its own package.json, tsconfigs, cloudflare.config.ts.
  src/api/v1/           The assembled HTTP contract (Effect HttpApi), served at /api/v1: the contexts' groups, the
                        system group, the OpenAPI document. Shared by server and browser.
  src/server/           Cloudflare Worker: the composition (App.layer.ts), the group Layers (App.handlers.ts), settings, the model
                        service's setup, telemetry, security headers, worker.main.ts entry.
  src/web/              React app: the shell, the Activity page, the composition of the contexts' screens. Calls the
                        API through a client derived from src/api. Never imports src/server.
  migrations/           D1 (SQLite) migrations, one folder each (<time>_<name>/migration.sql), applied in name order.
  test/                 Unit tests (`*.slow.test.ts` need workerd, D1 or sign-in).
  public/samples/       The sample files the Upload step offers.
  cli/                  The app's own commands (`bun cli/src/bin.main.ts <group> <command>`, run by the package.json
                        lines): the local database, sign-in's schema, the dev server over HTTPS, the telemetry
                        stack, the build's checks, the readers' snapshots, Lighthouse and the two browser journeys
                        (`journey grid-keys`, `journey two-reviewers`).
  src/build/            What the build reads: the production identity check's markers.
apps/taxonomy/          The standalone Effect UI reference app. Its build runs the ontology's browser-index command,
                        which emits public labels, definitions and relationships from the kernel vocabulary. Vite
                        embeds that snapshot. Hash links open a selected term without an API or an ERP session.
apps/model/             @inventory/model-app: the model's Worker (Benjamin, 2026-11-26), a second Worker that hosts the
                        Usage and Catalog models on Durable Objects. `src/ModelWorker.main.ts` is the Worker, its one
                        export to the stack (`@inventory/model-app/Worker`). It holds only the class and its bindings:
                        its first event loads `src/ModelRuntime.host.ts`, the models, the sweep and the sign-in code, so
                        Cloudflare's one second of startup CPU never evaluates them. `src/Model.route.ts` sends a path under
                        `/<model>/member` to that model's member Api and one under `/<model>/server` to its server's,
                        for each model of `src/HostedModel.schema.ts`, and any other to a 404. The
                        site's Worker forwards a page's `/api/model/<model>/member` there.
                        `src/Models.host.ts` puts it together on the platform it is given (Durable Objects in the Worker,
                        the memory platform in its test). Each model has its own context and shares the platform and
                        session lookup. Catalog's projections use the site's D1 database. The model Worker has
                        no public address (`src/Address.data.ts`): the stack binds it
                        to the site's Worker as `MODEL`. Its own spans, logs and metrics go to the stage's collector,
                        by the site's rule (`src/Telemetry.ts`, host-05); its platform states how long receipts are
                        kept (`src/Retention.data.ts`) and how long a deploy waits for a new view (`src/BackfillWait.data.ts`).
                        Its tests call it through its own `fetch` in process; `*.slow.test.ts` needs D1.
packages/foundation/ui-system/ui/             @inventory/ui: the kit's components and hooks, wrappers on ui-sdk (`@ui-sdk/react`) with
                        tablecn's data table and data grid (one exact export each), the theme (`theme.css`, the Tailwind entry) and the shared screen pieces,
                        flat, each file named for its kind and read by its kind's pattern key
                        (`@inventory/ui/TableSkeleton.component`, `@inventory/ui/Route.browser`).
packages/foundation/ui-system/form/  @inventory/form: the layer between TanStack Form and Effect (a form declared once from
                        the schema of its boxes, its submit an atom, a refusal put back on its boxes) and TanStack's
                        form hook bound to the kit's fields, flat and read by kind: `Form.runtime.ts` (the one
                        `makeForms`), `Form.rules.ts`, `Form.atoms.ts` (`formStateOf`), `FormFocus.browser.ts`, the
                        shapes in `values/`, the bound fields in `Form.component.tsx` (the one module that reads
                        TanStack's store, the atoms lint's named exception), and TanStack's contexts and form hook in
                        `Form.hook.ts` and `FormApp.hook.ts`.
packages/review/         @inventory/review: the review region and its saved progress, in module folders (`Draft/`,
                        `Grid/`, `Kept/`, `Queue/`, `Region/`, `Row/`, `SavedProgress/`, each with its `values/`),
                        read by pattern keys (`@inventory/review/Region/ReviewRegion.component`,
                        `@inventory/review/Draft/Act.rules`); `src/internal/` holds `identity.ts` alone.
packages/client/         @inventory/client: the browser's seam to the API with no contract in it (the API's atoms: reads,
                        writes and optimistic writes bound to a client; who is signed in, as an atom; `sayError`; the
                        early requests). Flat: each file one kind, read by pattern keys (`@inventory/client/Api.runtime`,
                        `@inventory/client/SayError.rules`, `@inventory/client/Toast.browser`).
packages/access/         The access context (who may do what), as four packages: contract/ (the session, people and
                        audit-trail schemas and their API groups), domain/ (rules, ports,
                        in-memory twins, handlers: no SQL, no HTTP), host/ (the D1 adapters, sign-in, the session
                        identity, the endpoints) and web/ (the session controller, sign-in, People, the audit events).
                        `bun run beep laws boundaries` holds which of them may import which.
packages/catalog/        The catalog context (items and the imports that write them), as four packages: contract/ (the
                        schemas of items, staged files, decisions, changes, suggestions and results, and the imports,
                        items and assistant groups), domain/ (the pure rules the screen and the server both run: the
                        review, suggestions, the table view's checks, sheet layout, upload pieces; the seven ports, their
                        in-memory twins and what each endpoint does: no SQL, no HTTP; and the review as a model of
                        `@alchemy.run/domain`, in memory only: the `Import`, `Row` and `Group` aggregates, the four
                        decisions that record an act on two of them, their stories and their proofs, docs/verify.md;
                        a folder for each module, `Import/`, `Row/`, `Review/` and the rest, with its `commands/`,
                        `events/` and `values/`, and `src/values/` for a value two modules read), host/ (the D1 adapters, the
                        model and the allowance as the catalog asks them) and web/ (the import's steps, the Items page,
                        the editor, the assistant, the upload).
packages/usage/          The usage context (the day's model calls), as two packages: contract/ (what the rest of the app
                        may know: an organization's calls in a UTC day, what a call is for and the allowance's gateway)
                        and domain/ (the
                        allowance as a model of `@alchemy.run/domain`: its aggregate, view, Apis, proof, stories and
                        mutants, hosted by apps/model).
packages/knowledge/      The knowledge context. contract/ defines goal step claims and review vocabulary. domain/
                        tracks evidence and corrections in memory.
packages/agent-briefings/host/  @inventory/agent-briefings-host, the local stdio MCP process for enrolled Witness readers.
packages/kernel/, packages/drivers/   @inventory/kernel and the @beep drivers (cloudflare-analytics, d1, better-auth, openrouter, duckdb, agent-record-ingest, quickbooks-online, commands, exiftool, github, github-actions, libpff, n3, wink, nlp-mcp). The kernel
                        also holds the ERP vocabulary (`Terms.vocab.ts`: the one place a term's facts are written) and
                        the typed helpers a record is marked with (`Terms.rules.ts`, `@inventory/kernel/TermsPointer`).
packages/ontology/       @inventory/ontology: what is made from the vocabulary and what checks it. The projector and the
                        writer (generated/ holds the OWL and SKOS Turtle, never edited by hand: `bun run beep ontology write`), the lift of a record to triples, the competency questions and their fixtures,
                        and seven of the vocabulary's nine gates as tests, the last a reasoner (`src/bin.main.ts reason`,
                        pinned in `robot.lock.json`); the other two are the type-check and the `ontology-terms` law. Nothing imports it. Its goals are goals/erp-vocabulary and goals/party-slice.
packages/infra/          @beep/infra: what is deployed, per stage. The stage plan as a schema and a pure function
                        (`StagePlan.rules.ts`: what each stage gets, decided from its name), the app's Alchemy stack
                        (`Inventory.stack.ts`: one D1 database and two Workers, the site's and the model's, the second
                        bound to the first as `MODEL`) and the repository's (`GitHub.stack.ts`: the deploy environments, their secrets,
                        the rule on main). Nothing in the app imports it, but for one test: `apps/inventory/test/stack/`
                        deploys `InventoryDev` on Alchemy's local providers (the boundaries law's exception,
                        `localStackEntry`). It imports one file of one app, the model's Worker (`workerEntry` of
                        `modelApp`, the boundaries law's one row for it, Benjamin's answer of 2026-11-26).
alchemy.run.ts          The app's stack, re-exported for `bunx alchemy deploy --stage <name>`. No deployment
                        is made until further notice (AGENTS.md, Standing rules). See docs/operations.md.
vendor/alchemy/         The Alchemy packages as files, one commit of the library's main, with every sibling address
                        inside them rewritten so an install needs the library's registry for nothing. Its README says
                        why, and how the pin moves. Never edit a file there: `bun run beep vendor alchemy check`, part of `bun run check`, fails on a change.
packages/patches/        @inventory/patches: the repository's patches to its dependencies, applied by bun at every
                        install. One file a defect (alchemy-domain/06-a-found-sequence-keeps-its-time.patch) with a header that
                        says what it applies to, where the defect is reported, why we need it and when it goes; the
                        file bun reads beside each folder, built from it (`bun run beep patches build`), never edited;
                        and under test/ the test of each patch, which fails without it. Before making, changing or
                        dropping one, read docs/patches.md. Nothing imports it.
packages/foundation/     Product-neutral packages: this repository's own @beep/csv and @beep/xlsx (modeling/), which read
                        and write a CSV and an Excel workbook as Effect Schema codecs, and beep-effect's kit, vendored:
                        @beep/types (primitive/), @beep/schema and @beep/utils (modeling/). Ported from beep-effect as
                        this repository's own (modeling/), with no caller yet: @beep/semver, @beep/npm-spec,
                        @beep/lockfiles, @beep/sbom, @beep/yaml, @beep/toml, @beep/jsonc, @beep/jsonl, @beep/tsconfig,
                        @beep/glob, @beep/rdf, @beep/github-commands, @beep/github-references and
                        @beep/github-reporting, and the files they reach of @beep/spdx, @beep/text, @beep/package-json,
                        @beep/managed-section and @beep/markdown, with @beep/iri, the RFC 3987 IRI schemas jsonc, text
                        and rdf share, and the knowledge substrate's standoff annotations and claims, @beep/annotation
                        and @beep/epistemics.
                        @beep/kit-description (modeling/kit-description) holds the shared kit contract for renderers.
                        @beep/vocabulary (modeling/vocabulary) holds the model a vocabulary is written in, its coherence
                        rules and the makers of the typed helpers; it knows no term of the ERP. And
                        @beep/agent-record-model (modeling/agent-record-model): the coding-agent record's five layers
                        (Evidence, Witness, Claim, Outcome, Link) as schemas and its ports, with no Node code, so
                        the ingest Worker and the CLI share it. And @beep/workflow (modeling/workflow): the schemas of a customer's workflow, a transition table with no code in it. And @beep/observability
                        (primitive/observability): the registry of span attribute keys and metric labels, the three
                        span helpers, and the logging and reporting layer both Workers install. And @beep/cli-help
                        (primitive/cli-help): the help of a CLI as data (`HelpTree`), read from an effect/cli command
                        through effect's `CommandSpec`, the unlisted `help-tree` command that prints it, and the
                        examples bound to a CLI's door; `beep docs check` reads the app's and the ontology's help
                        through it. And @beep/locale (primitive/locale): the language tags, the Formatters a reader's
                        full tag builds, typed MessageFormat 2 catalogs, the ReaderLocale, FileLocale and Words
                        services and the en-XA pseudo-locale. `@beep/unsafe-assert` (typing/) holds
                        the sole explicit compiler claim for approved library typing gaps; `@beep/test-throw`
                        (testing/) the sole `throw`, for a test double that fails as the platform does, and
                        `@beep/import-graph` (testing/) the import graph a package's boundary test reads. And
                        `@beep/memory-file-system` (testing/) the in-memory FileSystem tests seed and fault,
                        `@beep/schema-tests` (testing/) the schema round-trip property (`roundTrips`) and a
                        deliberately ill-typed value (`deliberatelyInvalid`), `@beep/span-tests` (testing/) the
                        recording tracer a span test reads each written attribute from, and `@beep/layer-tests`
                        (testing/) `providedBy`, which runs a test program over one fresh build of a layer. And
                        @beep/identity (modeling/identity) supplies each package’s composer (docs/standards/identity.md). And
                        `@beep/browser` (browser/browser): the browser's APIs as calls that answer an Option or an
                        Effect, the page's one runtime and `perKey` (goals/ui-grammar, step 7); every family may
                        import it, and it imports only `@beep/identity` and `effect`. capability/ holds technical
                        capabilities with behaviour at run time, made with `create-package --kind capability`: the
                        knowledge substrate's @beep/file-processing, @beep/mcp-kit, @beep/walker, @beep/semantic-web,
                        @beep/nlp-processing, @beep/config-file, @beep/xdg and @beep/langextract, with no caller yet. One may run in any
                        runtime, and one whose code uses Node is never imported by
                        Worker or browser code. Each vendored package's vendor.json
                        records its beep-effect commit, file hashes and local patches. Apply those patches through
                        `bun run beep vendor sync` and check them with `bun run beep vendor check`.
docs/                   Standards, the kit, patterns, the glossary and sign-in (`docs/index.md` lists them); qa/ is evidence.
explorations/           Questions being shaped: research, decisions, briefs.
goals/                  Work with a definition of done: SPEC.md and PLAN.md.
packages/foundation/primitive/system-chrome/  @beep/system-chrome: the system browser lookup for the app's journeys and map capture.
packages/foundation/primitive/redaction/  @beep/redaction: secret detection and replacement for captured bytes.
packages/tooling/tool/app-map/       @beep/app-map: target policies, request authorization and capture scrubbing.
packages/tooling/tool/agent-record/  @beep/agent-record: the coding-agent record on the machine, behind `bun run beep
                        agents`: capture of each enrolled repository's Claude Code sessions, sub-agent and workflow
                        files included, into a local outbox, with a receipt for each source on each run.
packages/tooling/tool/doc-model/  @beep/doc-model: the shared schema for extracted module and export documentation.
packages/tooling/tool/cli/  @beep/repo-cli: the repository's own rules as commands (`bun run beep <group> <command>`):
                        `laws` (boundaries: which package may import which, which kind of file of a context's package
                        a layer may load, and that a domain and a contract export by one pattern key for each kind they
                        open, `"./*.event": "./src/*.event.ts"`, never a key for one file; screens: every package with
                        screens in both stylesheet lists; block-files: every file of every package outside
                        `internal/` (in a UI package, outside `src/internal/identity.ts`) ending in a kind its layer
                        holds, from the registry of kinds
                        (`commands/Laws/Kinds.schema.ts`, "The kind of a file" below), every block of a model in the
                        file its ending names (an event beside its view or stream, a rejection beside its saga or the
                        aggregate or decision that returns it, never a command or an event in an aggregate's or a
                        decision's file), `.command.ts` and `.external.ts` only for their block, a contract declaring
                        no block of the library outside those two, an event's and a command's file named for its tag
                        and exporting `Event` with `evolve` or `Command` with `decide`, never imported by name (in a
                        model's tests neither, nor `decide` and `evolve`), a module's commands and events in
                        `commands/` and `events/` whatever their count, and a value or an id one to a file in
                        `values/`; model-inputs: every file a model, an Api, an aggregate or a decision imports an input of
                        each of its package's tasks that reads it (verify, the mutants, prove), the mutants' tasks also walking from each `mutants/mutants.json` and every file it names; ref-callbacks: no ref callback made on each draw; tags: no `_tag` compared or built by hand in any src or test folder; defaults: absence, starting values and clean-ups are a schema's, counted per file against a baseline that only falls; exports; keys; private-paths: no home path or private folder in the scratchpad; ontology-terms: a record is pointed at the vocabulary through the typed helpers only, and only the ontology package loads the vocabulary as a value; deprecated-apis: no deprecated API used, in any code file git would commit outside `.agents` and `scratchpad`; effect-imports: every Effect import from its own path
                        under its one name; and the six bans, each with a ledger in `ledgers/` of today's files whose
                        numbers only fall against the branch's base (where it left main; on a push, the last push whose
                        run passed): assertions, promises, diagnostics, dual,
                        readonly and fast-refresh), `quality` (strict, ceilings), `docs check` and `vendor` (check; sync,
                        which copies the kit from a beep-effect checkout); `deps update`, `version-sync` and
                        `config-sync`, which move dependencies and keep repeated versions and derived configuration in
                        step (`docs/sync-commands.md`); `patches` (check, installed, prove, build, and carry, which a
                        re-pin runs: `docs/patches.md`); `mutants <package>` (a domain package's mutants, from its
                        `mutants/mutants.json`: `--all`, `--sample`, `--list`, `--only`;
                        `packages/catalog/domain/mutants/README.md`); and `scratch` (new, list, check, graduate, drop). Nothing
                        imports it.
scratchpad/             A folder beside the workspaces, not one of them, where an idea is tried in a folder of its own
                        (experiments/<name>/: a NOTE.md, code and a test), importing every package from the root's
                        install. Its package.json and its own bun.lock hold only libraries experiments added; its
                        configuration is the CLI's. The root's install, the build and a deploy never read it; `bun run
                        check` reads it only for an import of it (`laws boundaries`), a key and a home path. The laws on
                        how code is written apply when an experiment's code graduates into a package. LOG.md keeps one line for each experiment that ended
                        (`docs/scratchpad.md`).
tsconfig.json           References every package's tsconfig.test.json and tsconfig.config.json, so a linter that reads
                        types and an editor find a test's project. Nothing compiles it. `bun run config-sync` writes
                        its list from the packages' projects.
turbo.json              The task graph: twelve package tasks; the laws (the repository's own rules, one each) are tasks of
                        `packages/tooling/tool/cli/turbo.json`, each beside its script there.
.agents/                Skills (see [agents](agents.md)). Not application code; the check ignores it.
```

Paths in this file and in `docs/` that start `src/`, `test/`, `migrations/`, `public/` or `scripts/` are inside
`apps/inventory/`.

**What the kernel holds.** `@inventory/kernel` is a shared kernel, as domain-driven design uses the term. It is not
a place for utilities, helpers or generic modules (Benjamin, 2026-12-01,
[the kernel holds shared language only](../explorations/ideal-architecture/decisions/2026-12-01-the-kernel-holds-shared-language-only.md)). A file is in the kernel only
if it passes this test:

- It names a thing of the business, or it names who acts.
- Two or more contexts use that name.

The kernel also holds the record's own terms that two or more contexts' projections write by: where an event is in its
stream (`WritePlace`) and how a write to storage runs (`storageInBackground`)
([the projections' shared code splits by the kernel test](../explorations/alchemy-domain/decisions/2026-12-16-the-projections-shared-code-splits-by-the-kernel-test.md)).

A technique that reads the same in another product fails the test. It goes to a foundation package:

| Where | What it holds | Example |
| --- | --- | --- |
| `packages/knowledge/` | Claims about numbered goal steps and the evidence for them. | `contract/`, `domain/` |
| `packages/kernel/` | Language that the contexts share. | `MemberId`, `Role`, `CurrentActor`, the ERP terms |
| `packages/foundation/modeling/` | Schemas and helpers that have no behavior at run time. | `@beep/schema`, `@beep/csv`, `@beep/identity`, `@beep/kit-description` |
| `packages/foundation/browser/` | The browser's APIs, read once and answered as an Option or an Effect, and what every package that runs in the browser shares. | `@beep/browser` |
| `packages/foundation/capability/` | A technical capability that has behavior at run time. It has no product semantics, it wraps no external engine, and two or more named packages import it. It may run in any runtime; one that uses Node is never imported by Worker or browser code ([decision](../explorations/ideal-architecture/decisions/2026-12-09-a-capability-package-may-run-anywhere-node-ones-stay-out-of-the-worker.md)). | `@beep/same-origin` |
| `packages/foundation/testing/` | What the tests and test doubles of several packages share. | `@beep/import-graph`, `@beep/layer-tests`, `@beep/memory-file-system`, `@beep/schema-tests`, `@beep/span-tests` |
| `packages/tooling/tool/doc-model/` | Documentation records consumed by the extractor and the reference site. | `DocModel.schema.ts` |
| `packages/agent-briefings/host/` | A local MCP host process launched by the agent-record CLI. | `Witness.mcp.ts` |
| `packages/drivers/` | An external engine, SDK or service. | `@beep/cloudflare-analytics`, `@beep/d1`, `@beep/duckdb` (the Witness tables), `@beep/agent-record-ingest` (the R2 ingest Worker), `@beep/quickbooks-online` (Intuit QuickBooks Online Accounting API v3 driver) |

The agent record keeps shared capture evidence under `evidence/` in its private R2 bucket.
`bun run beep agents rebuild --worker <origin>` reads it through the Worker with the independently revocable
`AGENT_RECORD_REBUILD` credential. The command stages files in a private temporary directory and publishes the
generation identifier to `witness/current` after all Parquet partitions have been written. A reader uses
`witness/<generation>/<table>/date=*/*.parquet` for that generation. Concurrent rebuilds compare the previous
generation before publishing. The same rebuild publishes repository-scoped Witness partitions under
`witness/<generation>/reader/<hex repository>/<table>/`. The read routes check that the separate machine read
credential still refers to an active writer enrollment for the requested repository. The local
`bun run beep agents mcp --repository <owner/name>` command opens that generation in a private DuckDB snapshot.
Each tool call checks the enrollment and generation again. To rebuild a local capture directory, pass `--data <folder>` and read its
`tables/<table>/date=*/*.parquet` files.

`bun run beep agents restore <session> --to <folder>` writes one stored Claude Code session back as files and compares what
this machine captured with the originals it still has. It reads through the same Worker and
credential as the rebuild, or a local capture directory with `--data <folder>`, and it writes nothing to the store. From the
Worker, a session on the store's list of erased ones is refused, and the command stops when that list cannot be read now.
With `--data`, a session on any list that this machine holds is refused. A machine without a list checks nothing there.

`bun run beep agents erase` uses `AGENT_RECORD_ERASE` to edit evidence and the rebuild credential to publish the
result. The Worker records the erasing operator from its `ERASE_PERSON` and `ERASE_MACHINE` bindings. If a session
belongs to several senders, pass both `--person` and `--machine` to select one. For fingerprint erasure pass the
SHA-256 digest, the original UTF-8 byte length and the rolling checksum that `bun run beep agents fingerprint`
prints. The erase hashes only where the checksum agrees, and the hash alone decides a match. Supply a reason suitable for the permanent tombstone.
After an interrupted operation, rerun the identical command to resume its journal and finish rebuilding Witness.
A private list in 1Password names the sessions a store refuses. `bun run beep agents refused` sets a machine up to read
it. Then a capture and a sending on that machine leave those sessions out, and so does a rebuild from the Worker. The
erase writes the list before it removes anything, and asks machines with the list to wait while it works.
The same erase, with the same credential, deletes the agent loop's replay candidates under `loop/candidates/`: for a
session erase, every candidate of that harness and session id in any repository; for a fingerprint erase, every
candidate cut from a segment it deleted. The tombstone counts them in `candidates`. The erase leaves a mark under
`erase/sessions/` or `erase/segments/`, and the loop's door answers `Erased` to a later candidate of that session or
segment, which `agents replay-candidates` counts as not cut with its reason.

Each rebuilt generation also publishes `claim/date=*/*.parquet`. A claim endpoint identifies a stamped writer,
repository, source root, file and harness session ID. Successive chunks of the file extend that observation.
The Claude Code rules link copies with the same session ID and a shared segment that records it (`SameRun`),
a companion transcript to the parent named by its path (`PartOf`), and a child to the parent whose tool call
recorded its identifier (`SpawnedBy`). The rows carry their evidence digests, rule version and trust level.
The rebuild reports how many captured sub-agent or workflow files have a missing or conflicting parent.

The files that say who acts pass the test: `Identity.middleware.ts`, `Actor.context.ts`, `Agent.context.ts` and
`SessionLookup.port.ts`. They are not an exception ([who acts is kernel language](../explorations/ideal-architecture/decisions/2026-12-01-who-acts-is-kernel-language.md)).

Four things in the kernel fail the test today. Each has a decision that says where it goes:

| In the kernel today | Goes to | Decision |
| --- | --- | --- |
| `Text.schema.ts` (`DisplayName`, `Sentence`, `Instant`) | `@beep/schema`, one file each | [Text](../explorations/ideal-architecture/decisions/2026-12-01-displayname-sentence-and-instant-move-to-beep-schema.md) |
| `Invariant.errors.ts` | `@beep/schema`, as a local file | [Invariant](../explorations/ideal-architecture/decisions/2026-12-01-invariant-moves-to-beep-schema.md) |
| `SameOrigin.middleware.ts`, with `CrossSiteRequest` | `@beep/same-origin`, the first capability package | [SameOrigin](../explorations/ideal-architecture/decisions/2026-12-01-sameorigin-moves-whole-to-a-foundation-capability-package.md), [its name](../explorations/ideal-architecture/decisions/2026-12-01-the-first-capability-package-is-beep-same-origin.md) |
| `RequestId`, `TraceId` and `referenceHeader` of `Ids.id.ts` | `@beep/observability` | [request ids](../explorations/ideal-architecture/decisions/2026-12-01-requestid-and-traceid-move-to-beep-observability.md) |

`Wire.schema.ts` (`nullAsNone`, `absentAsNone`, `emptyWhenLeftOut`, and since then `emptyAsNone`) was the fifth. It moved to `@beep/schema` as a
local file, imported from `@beep/schema/Wire` and listed under `local` in that package's `vendor.json`
([Wire](../explorations/ideal-architecture/decisions/2026-12-01-wire-moves-to-beep-schema-as-a-local-file.md)).

No law checks this test. A review holds it until a law does.

**The kind of a file.** A file's ending names its kind: `Import.aggregate.ts` is an aggregate, `Uom.value.ts` a
value. The registry of kinds (`packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`) holds 65 kinds, says
which layers may hold each, and names no file by its path. Every package has a layer: a context's four by the
`beep.layer` of its `package.json`, an app by its folder, and the rest by that field or their family (the kernel, a
driver, the client, the review kit, the infrastructure, the ontology, a tool, a library). `bun run beep laws block-files` refuses
a file whose ending its layer does not hold, an ending that is no kind, and a file with no ending outside a library
that is not the kit or the form package.
Three kinds of file are not asked: one under `internal/`, which is its package's own, but in a UI package (a slice's web
package, the client, the review kit, the kit, the form package, an app's `src/web/`), where `src/internal/` holds
`identity.ts` and nothing else and every other file under an `internal/` folder in it is refused against `ledgers/block-files.json`; a library's file
named for its module, as Effect's are (`Csv.ts`), outside the kit and the form package; and one vendored from beep-effect. The endings in use, counted from `git ls-files` under
each package's `src`, tests, `internal/` and vendored files left out:

| Layer | Packages | Endings its files have today, with their count | Held, no file yet |
| --- | --- | --- | --- |
| contract | 3 | `value` 43, `read` 11, `id` 6, `payload` 6, `rejection` 3, `contract` 2, `port` 1, `rules` 1 | `command`, `external`, `schema` |
| domain | 3 | `value` 41, `rules` 24, `event` 14, `command` 12, `port` 9, `transition` 8, `handler` 7, `api` 5, `aggregate` 4, `decision` 4, `state` 4, `union` 4, `rejection` 3, `context` 2, `handlers` 2, `id` 2, `memory` 2, `middleware` 2, `model` 2, `ports` 2, `view` 2, `metrics` 1, `reference` 1 | `compaction`, `external`, `policy`, `projection`, `query`, `rewrite`, `saga`, `schema`, `sealed`, `stream` |
| host | 3 | `adapter` 12, `host` 2, `http` 2, `test-layer` 2, `config` 1, `main` 1 (only `src/bin.main.ts`), `mcp` 1, `metrics` 1, `route` 1 | `cli`, `cron`, `relations`, `singleton`, `table`, `toolkit` |
| web | 2 | `screen` 15, `atoms` 8, `state` 4, `form` 3, `runtime` 3, `data` 2, `rules` 2 | `browser`, `component`, `hook`, `main`, `value` |
| kernel | 1 | `schema` 6, `context` 2, `middleware` 2, `errors` 1, `id` 1, `port` 1, `rules` 1, `vocab` 1 | `service` |
| driver | 3 | `schema` 4, `service` 4, `errors` 3, `test-layer` 3, `config` 2, `hook` 1, `metrics` 1 | `rules` |
| client | 1 | `schema` 8, `browser` 7, `atoms` 6, `rules` 6, `runtime` 5 | none |
| review kit | 1 | `value` 74, `rules` 22, `component` 21, `atoms` 12, `data` 6, `runtime` 5, `browser` 3, `hook` 1 | none (it holds no `schema` since step 10 of goals/ui-grammar) |
| infrastructure | 1 | `stack` 4, `rules` 3, `schema` 1, `service` 1 | none |
| ontology | 1 | `rules` 9, `command` 3, `data` 2, `service` 2, `main` 1, `schema` 1 | none |
| tool | 2 | `check` 26, `task` 18, `command` 16, `schema` 13, `data` 4, `rules` 3, `service` 3, `errors` 2, `main` 2 | none |
| app | 2 | `layer` 13, `component` 8, `rules` 5, `data` 4, `screen` 4, `main` 3, `runtime` 3, `service` 3, `atoms` 2, `config` 2, `host` 2, `metrics` 2, `route` 2, `browser` 1, `contract` 1, `handlers` 1 | `hook`, `schema`, `value` |
| library | 10 | `schema` 13, `component` 10, `atoms` 3, `errors` 2, `rules` 2, `metrics` 1, `vocab` 1; named for their module 127 | `browser`, `data`, `hook`, `runtime`, `value` |

What each kind's files declare is its row's `declares`. A word can mean another thing in another layer, and the row
says so (`elsewhere`): a tool's `.command.ts` is a command of the terminal, the kernel's `.context.ts` a service a
request carries. Three endings are refused with the one to write: `.store.ts` and `.gateway.ts` are `.port.ts`, and
`.hooks.ts` is `.hook.ts`. The kinds `machine`, `controller` and `keys` are gone (decision 34 of
explorations/module-taxonomy): a screen's state machine is `.state.ts` (`Upload/Upload.state.ts`), a controller's atoms
`.atoms.ts` (`Upload/Upload.atoms.ts`) and its functions `.rules.ts` (`Review/ImportReview.rules.ts`), a table of keys `.data.ts`
(`Catalog.data.ts`).

**What a UI file holds.** In a UI layer (a slice's web package, the review kit, the client, the kit, the form package
and an app's `src/web/`) each kind's file exports only what its row says it holds, the row's `uiHolds`, and
`bun run beep laws block-files`, its rule `holds`, refuses every other export with the file of the kind it is:

| Kind | Its file exports |
| --- | --- |
| `.screen.tsx`, `.component.tsx` | React components and types (a `Words` or `Sentence` name is `laws words`') |
| `.atoms.ts` | atoms and what answers one; no literal constant, schema, hook, component or JSX |
| `.runtime.ts` | the atom runtime and what works through the registry; no component, hook, literal constant or schema |
| `.state.ts` | one machine (rule `state`) |
| `.rules.ts` | functions; no literal constant, schema, hook or component |
| `.value.ts` | the one shape it is named for, with its helpers; no component or hook |
| `.data.ts` | tables of constants, which may name a component but draw no JSX |
| `.browser.ts` | functions that reach the browser; no constant, schema, hook or component |
| `.hook.ts` | `use<X>` functions, and beside them the React contexts they read (a `createContext` call, or names taken apart from one call beside a `use<X>` name) |
| `.form.ts` | one form; no component or hook |
| `.main.ts` | nothing: an entry |

In every kind a tagged error and a type pass, and a name ending `Words` or `Sentence` is `laws words`'. A file hands
on (`export … from`) only what its own kind holds. An export its layer holds no kind for (a literal constant in a
client `.atoms.ts`) is refused too, and moves to the package that uses it. A slice's root runtime (`src/<Context>.runtime.ts`) exports
`<Context>Client` and `<context>Api`. A file of the kit or the form package takes a kind's ending as every UI file
does: a ui-system library's file named for its module is refused. What the parser cannot tell is left to the type
check and to review: whether a call answers an atom, whether runtime work goes through the registry, and whether a
browser function returns an `Option` or an `Effect`.

**Folders, and one to a file.** In a domain and a contract a module is a folder (`Import/`, `Row/`, `Item/`). A
module's commands sit in its `commands/` and its events in its `events/`, whatever their count, with the union that
joins them (`Row/events/RowEvent.union.ts`). A value and an id sit in `values/`: the module's, when one module reads
it, or the package's `src/values/`, when two do. Each is one to a file named for it, with what is worked out of it
beside it (`Item/values/Uom.value.ts` exports `Uom` and `uoms`), and an id's file holds one id. A value only one file
reads stays in that file. A command's file is read as a namespace named for its stem: it exports `Command` and, in a
model, `decide`; an event's exports `Event` and `evolve`. So a reader writes `DecideRow.Command`, never
`import { Command }`.

A slice's web package, the review region and the app's `src/web/` have module folders too, each named for one thing
the person sees (`Notices/`, `Upload/`, `Items/`), and list them in their `package.json`, `"beep": { "modules":
["Notices"] }`, `[]` while they have none (explorations/module-taxonomy, decisions of 2026-11-29 and 2026-11-30). A
module is laid out as the domain's: `<Module>/<Stem>.<kind>.ts` and `<Module>/values/<Name>.value.ts`, nothing
deeper; the package keeps no `src/values/` of its own. Only the context's own files sit at the root (a stem that
is the package's `beep.context`: `Catalog.runtime.ts`, `Catalog.data.ts`), and the app's entry (`web.main.tsx`,
`index.css`); everything else goes into a module, and the review region, with no context, keeps nothing there. Every test sits in
`test/<Module>/` (the app's `test/web/<Module>/`) of the module whose screen it drives, a test of a root file with
the module that reads it; a file under `test/` that is no `*.test.ts(x)` (support, fixtures, a helper) is no test,
nor is the drift test `encoded:write` writes at `test/Encoded.types.test.ts`. The client, the kit's house files and
the form package are flat, `src/<Stem>.<kind>.ts` and `src/values/`, their tests flat in `test/`. Checked by
`bun run beep laws module-folders`. The app declares Activity, Gallery, Runtime, Shell, Telemetry and Usage as modules.

**How an import names a file.** A domain and a contract export by one pattern key for each kind another package
reads, `"./*.command": "./src/*.command.ts"`, beside `./package.json`. An import names the file by its path under
`src` and its kind, with no extension: `@inventory/catalog-domain/Review/commands/DecideRow.command`,
`@inventory/catalog-contract/Item/values/Uom.value`. Which kinds a layer may open is the registry's (`exportedBy`):
a model aggregate, api, command, context, event, handler, handlers, memory, middleware, model, port, ports,
reference, rejection, rules, state, value and view; a contract contract, id, payload, port, read, rejection, rules
and value. A package opens only the kinds another package reads, so the catalog's model has 14 pattern keys, its
contract 7, access's model 7 and contract 5, usage's model 9 and contract 3. `bun run beep laws boundaries` refuses
in a domain or a contract a key that names one file (`"./ItemPages": "./src/Item/ItemPages.port.ts"`) and a pattern
of a kind the registry does not open to that layer. It resolves each import of a context's package, by the key as
written or by the pattern, to its file, and the file's ending is its kind: a port, a handler, an in-memory twin, a
policy or a saga is never loaded by a screen. A slice's web package may open screen, component, atoms, runtime,
rules, data and state the same way (`exportedBy`), and value and browser since step 11 of goals/ui-grammar, each only
once the app reads a file of it. The eight kinds open in `packages/catalog/web` are screen, component, atoms,
runtime, rules, data, state and value. For example, `"./*.component": "./src/*.component.tsx"` lets readers
import `@inventory/catalog-web/Notices/KeptNotices.component`. Activity reads data for its imports table.
The value key lets the preload and workspace read `@inventory/catalog-web/Import/values/ImportStep.value`. Catalog’s two shared test fixtures retain their exact keys, `./CsvCorpus` and `./XlsxParityCases`.
`packages/access/web` opens seven, screen, component, atoms, runtime, data, value and browser, and since step 11 names
no file by an exact key and holds no ledger of the law.
`bun run beep laws pattern-keys` reads every UI package's keys against the registry as `laws boundaries` reads a
domain's. The catalog web package’s pattern-keys ledger is empty. A host, a
driver and a foundation package keep a key for each file they export.

The optional `local` layer sits between a context’s web code and its browser database.
Catalog web and the app’s browser code can read `@inventory/catalog-local/Draft` and
`@inventory/catalog-local/Workspace`. The worker in catalog-local uses catalog domain and contract code,
owns the private tables and calls `@beep/pglite/Database`. The driver owns the engine, connection and bundled
migration runner. [TB-4](standards/tables.md#tb-4-drizzle-stays-out-of-contract-domain-kernel-and-web) lists
the exact database imports. The D1 host stays on the server. The inventory CLI’s offline journey probe
can decode replies through the Draft schema. It cannot import the worker or the database driver.

A package with screens is named in two lists, or its classes are missing from the stylesheet and only the look is
wrong: an `@source` line in `src/web/index.css` (development) and `screenPackages` in `vite.config.ts` (the build).
`bun run check` holds both (`bun run beep laws screens`).

Dependencies point one way: a context's `web -> domain -> contract` and `host -> domain -> contract`, and the app composes
them (`src/web -> src/api`, `src/server -> src/api`). `bun run check` holds it (`bun run beep laws boundaries`).

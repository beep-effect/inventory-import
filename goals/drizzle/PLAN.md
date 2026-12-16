---
type: Plan
title: "Drizzle, plan"
description: "The steps that bring Drizzle v1 rc in: the pins and the standard, the re-housing of the fourteen migrations, the driver service and its batch bridge, the tables with their checks, the baseline and the three commands, Better Auth on its Drizzle adapter, the stores moved one by one, and the laws that hold it."
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. The packet was written on 2026-12-03 from three research runs
([history](history/2026-12-03-scout.md)) and thirty answers. No step is built yet.

| # | Step | Built on | Needs first | Status |
| --- | --- | --- | --- | --- |
| 1 | The pins and the standard: `drizzle-orm`, `drizzle-kit` and `@better-auth/drizzle-adapter` exact in the root catalog with a syncpack group; `docs/standards/tables.md` drafted from the decisions, each rule with the check that will hold it; the Drizzle skill re-added from its source; `docs/auth.md` and `docs/architecture.md` say what is coming, not what is built | the decisions | none | done [step 1](history/2026-12-03-step-1-pins.md) |
| 2 | The re-housing, one commit: the 14 files moved byte for byte into `<timestamp>_<old name>/migration.sql`; `D1Test`, the `auth schema` command and `wrangler.jsonc` (`migrations_pattern`) read folders; `db migrate` renames the 14 local ledger rows first; the slow test that applies flat then folders with `@alchemy.run/sql` from `v0.7.0` and from the commit before; the database dump's ledger filter learns `__alchemy_migrations` | `apps/inventory/migrations`, `packages/drivers/d1`, `apps/inventory/cli` | step 1 | done [step 2](history/2026-12-03-step-2-rehousing.md) |
| 3 | The kind and the boundary: `table` (and `relations`) in the kinds registry, hosts may hold them; the boundaries exception for another context's `.table.ts`; the law that keeps `drizzle-orm` out of contract, domain, kernel and web; a test for each refusal | `packages/tooling/tool/cli` laws | step 1 | done [step 3](history/2026-12-03-step-3-kind.md) |
| 4 | The driver: `Drizzle.service.ts` in `@beep/d1` (schema, then the service, then the code) over the `D1Client` in context, with `Drizzle.statement` turning a builder into the pending statement `D1.run` and `D1.batch` take; the `date` and `bigint` column types; the refused check read from D1's message into a named Invariant; a `D1Test` Drizzle layer; the slow test of a mixed batch committing and failing together, and of a Drizzle read on the model Worker's lazy client | `packages/drivers/d1` | steps 1, 3 | done [step 4](history/2026-12-03-step-4-driver.md) |
| 5 | The check helper: literals to an `IN` check, a range or length to a check, the type guard, the naming function, each with tests; a note for beep-effect's `@beep/effect-drizzle` in `docs/`. Sending it is **Benjamin's** | `packages/drivers/d1` or a foundation package, as step 3's boundaries allow | step 4 | done [step 5](history/2026-12-03-step-5-checks.md) |
| 6 | Access's tables, as stored today: `organization`, `member` and Better Auth's six, one file each in `access-host`, with the checks and indexes the migrations already have and no new one; `Auth.relations.ts`; the `diffSchema` test against Better Auth's expected schema | `packages/access/host` | steps 3 to 5 | done [step 6](history/2026-12-03-step-6-access.md) |
| 7 | Catalog's tables, as stored today: every table of 0001 to 0014 but the FTS one, one file each in `catalog-host`, existing checks named in the declaration only as far as the snapshot allows without a rebuild | `packages/catalog/host`; alchemy-domain-uptake's open moves read first | step 6 | done [step 7](history/2026-12-03-step-7-catalog.md) |
| 8 | The baseline and the commands: `drizzle.config.ts` in the app; `db make-migrations --name [--custom] [--check]` calling drizzle-kit in process; the baseline `snapshot.json` in the fourteenth folder; `--check` in CI (tables against snapshot, and against a database built from the folders, the FTS table and the ledgers filtered); `db studio [--target dev\|vite]` on 127.0.0.1; the root and app `db:` lines and their rows in the commands page; the parity test of tables against row schemas | `apps/inventory/cli`, `apps/inventory/test` | steps 2, 6, 7 | done [step 8](history/2026-12-03-step-8-baseline.md) |
| 9 | Better Auth on Drizzle: the site Worker on `drizzleAdapter` (relations-v2) over `drizzle-orm/d1` with `better-auth/minimal`; the model Worker on `@alchemy.run/better-auth/Drizzle`; joins on; sign-in, sign-up by invitation and sign-out seen on screen on a fresh database, and the model Worker's slow test | `packages/drivers/better-auth`, `packages/access/host`, both apps | steps 6, 8 | done [step 9](history/2026-12-03-step-9-auth.md) |
| 10 | The violations command and the first count: for every check the tables would gain (type guards, derived rules, the auth structural ones), the rows that break it, on a local database and on staging's dump; a research report with each rule's count and one example | `apps/inventory/cli` | step 8 | done [local and staging counts](history/2026-12-03-step-10-violations.md) |
| 11 | Production's count: a delegate runs wrangler's read-only `d1 export` once Benjamin approves that one export (his answer of 2026-12-04, "Agent exports, I approve"), and records counts and rowids only; then one question for Benjamin for each rule with rows against it | step 10's report | step 10 | done [no rule has a row](history/2026-12-04-step-11-production.md) |
| 12 | The checks ship, one hand-written rebuild migration a family of tables (auth, items, imports, the rest), each on 0008's pattern with the twin property tests; the `member(userId, createdAt)` index and the query-plan test; the law refusing `PRAGMA foreign_keys`; the search-triggers test | the tables, `apps/inventory/migrations` | steps 9, 11 | done [family by family](history/2026-12-04-step-12-checks.md) |
| 13 | Access's stores on Drizzle: `PeopleStore`, `MemberDirectory`, `AuditTrailStore`; reads direct, writes through the bridge in their batches | `packages/access/host` | step 4, 6 | done [step 13](history/2026-12-03-step-13-access-stores.md) |
| 14 | Catalog's stores on Drizzle, one pull request a store, the read-only ones first and `ImportStore`'s confirm and take-back last; what stays raw is listed with its reason | `packages/catalog/host` | steps 7, 13 | done [store by store](history/2026-12-04-step-14-catalog-stores.md) |
| 15 | The checks law: every constrained column has a named check or a ledgered reason; the ledger falls to empty and is deleted | `packages/tooling/tool/cli` laws | step 12 | done [the law](history/2026-12-05-step-15-checks-law.md) |
| 16 | Close: the standard finished and every acceptance line re-run by a reader who did not build it; the messy sample through Confirm, take-back and a second import on a fresh database, seen on screen; the closing note | everything above | steps 14, 15 | done [final independent pass](history/2026-12-05-step-16-final-pass.md) |
| 17 | Apply the [standing deploy decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md) to step 12. The migration owner deploys to staging. Benjamin still approves a production release and any further production export. | stage rollout | the existing migration checks | done |

Steps 2 and 3 touch no file in common and can run side by side. Steps 13 and 14 need only steps 4, 6 and 7, and can
run beside steps 8 to 12. Step 12 is the one that changes deployed tables: its migrations reach production only in
a release Benjamin cuts, after his count in step 11.

## Benjamin's steps

- Step 11: approve the one read-only export of production's database, and answer each rule that has rows against it.
- Step 5: send the upstream note to beep-effect, if he wants it sent.
- Every release that carries a migration of step 12.

## What the research left unchecked

- **A Drizzle-built statement in a real D1 batch.** The bridge was read from the code (effect-d1 runs every query
  as `client.unsafe(sql, params)`); one explorer probed it, and the critic did not re-run the probe. Step 4's slow
  test is the proof.
- **drizzle rc.6 compiled against effect 4.2.0.** Upstream tests run on 4.1.4. Every API it uses exists in 4.2.0.
- **The baseline snapshot in the fourteenth folder**, and `push --explain` as the database-against-tables check.
  Read from drizzle-kit's code, not run. Step 8 runs both.
- **effect-d1 on the model Worker's lazy client.** Plausible from both sources. Step 4 runs it.
- **Better Auth's adapter with a custom date column.** The adapter converts a Date only for a string column; the
  custom type must convert itself. Step 6 and step 9's sign-in prove it.
- **`@alchemy.run/better-auth/Drizzle` on rc.6.** It is tested on rc.5. Step 9's slow test.
- **Where `bun run dev` keeps its D1 file** in this clone. The rule is known
  (`.alchemy/local/d1/cloudflare-runtime-D1DatabaseObject/<id>.sqlite`); the only such file seen came from the stack
  test. Whether studio can open it while the dev server holds it is not known. Step 8.
- **The bundle sizes** for `better-auth/minimal` were measured by one explorer and not re-measured.
- **That `PRAGMA foreign_keys=OFF` does nothing inside D1's migration batch** was reproduced on SQLite inside a
  transaction, not on D1.
- **Production's rows.** Staging was counted on 2026-12-04 (step 10: no rule has a row against it); production is
  step 11's.

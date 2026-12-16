---
type: History
title: "Staging's authentication store moves to PostgreSQL: the code, the apply and the rollback"
description: "Step 20's build: staging declares a protected Neon branch and Hyperdrive by a deploy phase, two commands copy Better Auth's tables from D1 and compare the two stores by ids, counts and digests, and the PostgreSQL sign-in keeps staging's test-account password rule. Nothing was applied."
---

# Staging's authentication store moves to PostgreSQL

Built on 2026-12-09 for [PLAN](../PLAN.md) step 20, on the branch `better-auth-plugins/staging-postgres`. Nothing
was applied: no Alchemy deploy, no Neon or Cloudflare resource and no staging data was touched. The orchestrating
session applies it once steps 5–19 have merged, by the commands below.

## What step 20 must show

- The [decision](../../../explorations/better-auth/decisions/2026-12-05-postgresql-serves-integration-then-staging.md):
  staging moves to PostgreSQL before the goal's reconciliation, as the rehearsal of a cutover, on Neon's free plan
  through Hyperdrive. Previews and production keep D1. A production cutover is a decision of its own (SPEC,
  Non-goals).
- The SPEC's settled constraint: stable identifiers, invitations, drafts and attribution are preserved, and
  membership has one authority (D1).
- Staging (`staging`, `StagingPlan`) runs on workers.dev, seeded with the two test organizations and their accounts,
  with Better Auth on D1 (`signIn` over the `DB` binding). The integration stage runs Better Auth on PostgreSQL:
  `packages/infra/src/internal/authIntegration.ts` declares a Neon project, a child branch migrated from
  `packages/infra/auth-integration/postgres` (`20261204000000_trial` to `20261209110500_organization_subscription`)
  and an uncached Hyperdrive; when a Worker has the `AUTH_DATABASE` binding, the site runs `trialSite`
  (`apps/inventory/src/server/AuthTrial.layer.ts`) and the model Worker's session lookup reads PostgreSQL.
- "Stable identifiers read before and after": every Better Auth table both stores hold, read from D1 and from
  PostgreSQL, with its count, each row's id and the ids it points at (user, organization, member, account, session,
  invitation, team, API key, OAuth client and the rest), compared, refusing on any difference.

## What was built

| Piece | Where | What it does |
| --- | --- | --- |
| The phase | `StagingAuthStore` and `StagingPlan.authStore` in `packages/infra/src/Stage.schema.ts` | `STAGING_AUTH_STORE` at deploy: unset or `D1` (today), `Standby`, `Postgres` |
| The store | `packages/infra/src/internal/stagingAuthStore.ts` | From `Standby`: a Neon project `StagingAuthProject` in `STAGING_AUTH_NEON_ORG`, a branch `StagingAuthBranch` carrying the integration branch's migrations, and the uncached Hyperdrive `StagingAuthDatabase`, all `RemovalPolicy.protect()` |
| The switch | `packages/infra/src/Inventory.stack.ts` | On `Postgres`: both Workers bind the Hyperdrive as `AUTH_DATABASE`; the site also gets a minted `AUTH_SCIM_TOKEN` (nobody is given it) and `AUTH_TRIAL_ACCESS_ONLY=true` (no sender, so sign-in codes stay off, as on D1). Neon's provider loads for staging only when the phase is not `D1`. The outputs carry the ids the commands read |
| Deploy settings | `.github/workflows/deploy.yml`, `packages/infra/env/op.env` | The staging job passes `STAGING_AUTH_STORE`, `STAGING_AUTH_NEON_ORG` and `NEON_API_KEY`; a workstation asks 1Password for the last two |
| The copy | `bun run beep app auth store copy` (`apps/inventory/cli/src/commands/Auth/AuthStore.command.ts`) | Checks that both Workers bind the stage's D1 roster and neither binds PostgreSQL, and that Hyperdrive points at the stage's Neon branch with caching off. Then reads the 23 tables D1 and PostgreSQL share and writes them into the empty PostgreSQL store in one transaction, then compares as `readback` does |
| The readback | `bun run beep app auth store readback [--bound]` | The same provider checks (`--bound`: both Workers bind PostgreSQL), then prints per table and store its row count, a digest of its identifiers and a digest of every shared value, and each row's ids; refuses on any difference except differing values in transient `rateLimit` (its count and ids are still compared) |
| Staging's password rule on PostgreSQL | `packages/access/host/src/TrialSignIn.route.ts` | The PostgreSQL sign-in now applies `passwordToVerify` as the D1 one does. Without it, staging's seeded accounts would have taken the repository's public password after the switch. The integration stage has no test-account password, so it verifies what was typed, as before |

The copy's rules (`AuthStoreCopy.rules.ts`): a D1 column PostgreSQL has no column for refuses the copy, except
`member.removedAt`, which stays in D1 because membership reads stay there; a PostgreSQL column a row must give that D1
lacks refuses it. Booleans stored as 0 or 1 become booleans, JSON stored as text becomes `jsonb`, ISO text becomes
`timestamp`; a value that reads otherwise refuses the copy naming the table, the column and the row's id, never the
value. A second copy is refused before any write when PostgreSQL holds a row. The values of `rateLimit` change on
every request, so only its ids and count are compared.

What the commands print is generated ids, counts and digests. No email, name, token, password hash, address or key
is printed; the slow test asserts that on its output.

## Checked

- `apps/inventory/cli/test/AuthStoreCopy.slow.test.ts`: the app's D1 migrations and staging's two seeds, plus a
  session, OAuth clients (covering SQL `NULL`, JSON `null` and JSON string `'"123"'`) and a refresh token, a rate-limit
  row, an API key and a verification row, copied into a temporary PostgreSQL migrated with every integration migration.
  The readback reports 23 tables and 28 rows the same in both stores. PostgreSQL holds `false`, `SQL NULL`, JSON `null`,
  a JSON string, a JSON array and the bigint as its own types. A second copy is refused. A session written to D1 after
  the copy makes the readback refuse with `session: D1 holds 3 rows, PostgreSQL 2.`
- `apps/inventory/cli/test/AuthStoreCopy.test.ts`: the column rules, the value conversions and their refusals, and
  the readback's differences.

Both tests pass on this branch, with the type-checks of `@inventory/infra`, `@inventory/access-host` and the app's
CLI, the infra tests and the repository laws for imports, schemas, arrays, services and workflow fingerprints. Not
checked: any apply,
any provider read, `alchemy plan` for staging (it needs the staging credentials), and sign-in on staging over
PostgreSQL in a browser.

## The apply, for the orchestrating session

Prerequisites: steps 5–19 merged; staging's account cutover done and `STAGING_DEPLOY_ENABLED=true`
([releasing](../../../docs/releasing.md#staging)); the staging settings loaded
([operations](../../../docs/operations.md#which-account-a-command-reaches)); `NEON_API_KEY` and
`STAGING_AUTH_NEON_ORG` in `packages/infra/env/op.env.local`. Keep staging quiet from the copy until both Workers bind
PostgreSQL: D1's HTTP query API reads table by table with no write lock, so the pre-switch readback is only a
quiet-window observation; the authoritative gate is `readback --bound` after both Workers switch to PostgreSQL and
stop writing to D1, paired with step 5's sign-in check before step 6 persists `Postgres`.

1. Declare the store, Workers still on D1. Review the plan at the prompt: it creates the three `StagingAuth*`
   resources and changes nothing else.

   ```bash
   STAGING_AUTH_STORE=Standby bunx alchemy deploy --stage staging \
     --retain-protected-resource Database=Cloudflare.D1Database \
     --retain-protected-resource ModelWorker=Cloudflare.Worker
   ```

2. Take the ids from the deploy's outputs into the commands' variables, on the staging account:

   ```bash
   export CLOUDFLARE_ACCOUNT_ID="$STAGING_CLOUDFLARE_ACCOUNT_ID" CLOUDFLARE_API_TOKEN="$STAGING_CLOUDFLARE_API_TOKEN"
   export AUTH_STORE_ROSTER_ID=<authRosterId> AUTH_STORE_HYPERDRIVE_ID=<authHyperdriveId> \
     AUTH_STORE_PROJECT_ID=<authProjectId> AUTH_STORE_BRANCH_ID=<authBranchId> \
     AUTH_STORE_SITE_WORKER=<authSiteWorker> AUTH_STORE_MODEL_WORKER=<authModelWorker>
   ```

3. Copy and run the quiet-window readback before the switch (loads `NEON_API_KEY` from `packages/infra/env/op.env.local`). It ends `Same in both stores: 23 tables, …` or refuses. If the copy commits and only the readback step fails, keep the stage on `D1` and retry `readback` rather than rerunning `copy`.

   ```bash
   op run --env-file packages/infra/env/op.env.local -- bun run beep app auth store copy
   ```

4. Switch both Workers to PostgreSQL, wait briefly for any in-flight D1 requests to finish, then run the authoritative post-switch readback:

   ```bash
   STAGING_AUTH_STORE=Postgres bunx alchemy deploy --stage staging \
     --retain-protected-resource Database=Cloudflare.D1Database \
     --retain-protected-resource ModelWorker=Cloudflare.Worker
   op run --env-file packages/infra/env/op.env.local -- bun run beep app auth store readback --bound
   ```

5. Sign in on staging as a seeded account using staging's test-account password, and see the repository's public test password refused. Record only the account identifier, the credential type tested (staging test-account password vs. repository public password) and the sign-in outcome in a receipt in this folder; never record or store any password value.

6. Only after both `readback --bound` and the sign-in check pass: set the staging environment's variable `STAGING_AUTH_STORE=Postgres` and `STAGING_AUTH_NEON_ORG`, and its secret `NEON_API_KEY`, so the next deploy from `main` keeps the phase. Until then a deploy from `main` defaults to `D1`, and the protected store makes its plan stop before applying anything.

## Rollback

If the readback after the switch refuses, or sign-in fails: first set GitHub staging's `STAGING_AUTH_STORE` variable back to `Standby` (if it had been set to `Postgres`) and coordinate with (cancel or let drain) any deploy workflow already running so CI cannot rebind Workers to PostgreSQL. Then deploy `Standby` again so both Workers drop `AUTH_DATABASE` and Better Auth returns to D1, which the copy only read, and read back without `--bound` to confirm the Workers are back on D1:

```bash
STAGING_AUTH_STORE=Standby bunx alchemy deploy --stage staging \
  --retain-protected-resource Database=Cloudflare.D1Database \
  --retain-protected-resource ModelWorker=Cloudflare.Worker
op run --env-file packages/infra/env/op.env.local -- bun run beep app auth store readback
```

What PostgreSQL took after the switch is not carried back: sessions started there end (people sign in again), and a
password, passkey or authenticator set there is lost on D1. The Neon store stays, protected, holding the copy; a new
attempt needs it emptied first, since a copy writes only into an empty store. Removing the store is a deploy
without `protect()`, a decision of its own.

## Decided by Benjamin

On PostgreSQL, Better Auth writes users and its organization rows to PostgreSQL while Inventory's roster, the People
page and D1's foreign keys read D1. The integration stage avoids this with a fixed roster and a list of routes. With
step 20 as built, staging on PostgreSQL serves that same list: existing accounts sign in and keep their sessions,
sign-up stays closed and the routes outside the list answer 404. Benjamin chose to keep it so until a sync is designed:
[staging on PostgreSQL serves the integration routes](../decisions/2026-12-09-staging-on-postgres-serves-the-integration-routes.md).

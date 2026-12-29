---
type: Guide
title: Looking at a deployed stage
description: How to select a Cloudflare account, inspect a deployed stage, check a deploy plan and export a database.
tags: [tooling, deploy, operations]
---

# Looking at a deployed stage

A stage is one deployed copy of the app: `pr-<number>`, `staging`, `prod` or `test_<user>`
([Releasing and deploying](releasing.md) says which event deploys which). This page is how to look at one without
changing it. No stage is deployed now, and none is until further notice ([standing rules](../AGENTS.md#standing-rules)).

The Alchemy commands below use the selected Cloudflare account. Check the profile before running them. The plan checker reads a local file.

Run these commands from the repository root. Use `--profile inventory-preview` for previews and test stages and
`--profile inventory-production` for `prod`. Isolated staging needs the credentials described below.
Verify the account before any live operation.

| To see | Command | Changes anything |
| --- | --- | --- |
| What a deploy would do | `bunx alchemy plan --stage <name> --profile <profile>` | No |
| The same, with every declared property | `bunx alchemy plan --stage <name> --profile <profile> --detailed` | No |
| Whether the account still matches what was deployed | `bunx alchemy drift --stage <name> --profile <profile>` | Only on a yes to its question |
| The Worker's last 100 log lines | `bunx alchemy logs --stage <name> --profile <profile>` | No |
| The Worker's log as it happens | `bunx alchemy logs --stage <name> --profile <profile> --tail` | No |
| Which resources a stage's state holds | `bunx alchemy state list inventory/<name> --read-only --profile <profile>` or the isolated command below | No |

Not verified: none of these was run against an account when this page was written (2026-11-26). The flags, the
exit codes and what each prints are read from the CLI's source at the commit `vendor/alchemy` holds, and the plan's
lines from a run of its own formatter.

## Which account a command reaches

Production holds the zone `beep-effect.com`. Previews and test stages share a second account. Staging requires its own account under the [staging isolation decision](../explorations/ideal-architecture/decisions/2026-12-04-isolate-staging-from-pull-request-previews.md). Before cutover, the legacy staging resources still reside in the previews' account. Check the migration status in the [security audit plan](../goals/security-audit/PLAN.md) before operating on staging.

| Tool | What decides the account, first match wins | For the previews' account | For production's |
| --- | --- | --- | --- |
| Alchemy (`bunx alchemy …`) | Cloudflare credentials from the process environment or Alchemy's dotenv file at a workstation or in CI. Outside CI, the fallback is `--profile <name>`, then `ALCHEMY_PROFILE`, then `default`. | `--profile inventory-preview` | `--profile inventory-production` |
| Cloudflare's CLI (`cf …`) | `CLOUDFLARE_API_TOKEN` in the environment or in a `.env` file it reads, else `--profile <name>`, else the profile bound to the folder (`cf auth activate`), else `default` | `cf --profile preview …`, once the profile exists | `cf …` (the `default` login) |
| The dashboard | The browser's login | A login of that account's owner, in a browser profile of its own | Benjamin's login |

For staging plan, drift and logs commands, load `STAGING_CLOUDFLARE_API_TOKEN`, `STAGING_CLOUDFLARE_ACCOUNT_ID`
and the distinct `PREVIEW_CLOUDFLARE_ACCOUNT_ID` and `PRODUCTION_CLOUDFLARE_ACCOUNT_ID`. Staging plans and logs
also require `STAGING_TEST_ACCOUNT_PASSWORD`. Put the 1Password references for those values in the ignored
`packages/infra/env/op.env.local`. Run these commands with `STAGING_DEPLOY_ENABLED=true` only after the cutover
is approved. [State inspection](#state) can use the isolated account before activation.

One `cf` is enough; a second account is a second profile, made once and signed in as the previews' account's owner:

```bash
cf auth create preview
```

Then check which account a command will reach before running it:

```bash
cf --profile preview auth whoami
```

`cf auth list` names the profiles. A `CLOUDFLARE_API_TOKEN` exported in the shell, or written in a `.env` file `cf`
reads, wins over every profile: unset it before using one. An error that the account "does not belong to the
authenticated user" means a login of the other account.

Nobody deploys staging, previews, production or the GitHub stack until further notice. Agents change Cloudflare and
GitHub settings through the API and record the change in the goal plan. For a browser-only step, follow [Asking Benjamin](../AGENTS.md#sign-ins-and-credentials)
and verify the dashboard shows the intended account before making changes. A production data export and the hard
stops still require Benjamin.

Seen on 2026-11-26: `cf` 1.0.0-rc.4 held one profile, `default`; Alchemy held `default`, `inventory-preview` and
`inventory-production`; the dashboard under Benjamin's login answered for the previews' account that it "does not
belong to the authenticated user". `cf`'s order is from its documentation ("Credential order"), Alchemy's from its
source at the commit `vendor/alchemy` holds; neither was run against an account.

### Cloudflare CLI consent for isolated staging

Reuse a verified staging profile first. When Cloudflare needs browser consent, use the ChatGPT Chrome
extension by default for this step. Start the CLI request yourself and claim its new Cloudflare tab in
the signed-in browser. Never save or share the consent URL or device code.

1. Leave **Grant access to all accounts** off. Select only **Inventory Import Staging** and check the
   account again on **Review permissions**. Stop if the account or requested permissions differ.
2. For a staging deploy token update, check that **Account API Token Provisioning** is selected.
   Cloudflare can show this sensitive permission with its switch off. For the PostgreSQL cutover also
   verify **Hyperdrive Write** (`query-cache.write`). Keep token provisioning out of the deploy token.
3. Wait for CLI success. Run `cf auth whoami --profile inventory-staging-hyperdrive` and compare the
   sole account ID with `STAGING_CLOUDFLARE_ACCOUNT_ID`. Check the scopes, then read back the deploy
   token's policy and verify access to the staging resource before deploying.

## Rotating the production deploy token

Check the expiry before a release. The production deploy uses the
[dedicated user-owned token](releasing.md#production-deploy-credential) to manage the site's HTTPS redirect.
Keep the replacement scoped to the production account and just the `beep-effect.com` zone. Verify the owner,
expiry, account and zone in Cloudflare, then verify that the token can read the site's Page Rule. A successful
account check alone did not establish that access on v0.8.0.

Keep the value in 1Password. Update the reference in the ignored local settings if the item changes. Review
the repository stack plan against the protected environment before applying any credential change. Leave
preview and staging credentials alone. Check the approved deployment and the site's HTTP redirect before
retiring the previous token. Record the next expiry without recording any secret value.

## The plan

One line for each resource and what a deploy would do to it:

```
Plan: 1 to update
[Database] noop
[SignInSecret] noop
[Website] update
```

The words are `create`, `update`, `adopted`, `replace`, `delete`, `orphaned` and `noop`. A resource bound to another
has a line of its own under it (`[Website/DB] update`).

The three to stop at:

- **`[Database] replace` or `[Database] delete`.** The stage's rows are gone after it: a replaced database is a new,
  empty one. `[Database] orphaned` ends the same way one deploy later. Take a dump first ("A dump of a stage's
  database", below) and be sure it is meant.
- **`[SignInSecret] replace` or `delete`.** Every person is signed out, and every session cookie stops working
  (decision I3: the secret is minted once and kept in the state).
- **`[Website] replace`.** The Worker is made anew; on `workers.dev` its address stays, and a custom hostname is
  bound again.

`--detailed` adds each resource's declared properties as YAML. Read it at a terminal and never in a workflow: a
workflow's log is public.

### What the deploy workflow does with it

Each of the three deploys (a preview, in `.github/workflows/ci.yml`; staging and production, in
`.github/workflows/deploy.yml`) runs two steps before its `alchemy deploy --yes`:

1. **Show the plan** with `bunx alchemy deploy --stage <name> --dry-run --yes`, printed to the log and kept in a file.
   In CI, `--yes` lets this step upgrade an existing state store after a re-pin. A missing store needs a separate
   `alchemy state bootstrap` before planning can proceed.
2. **Check that the plan retains data** with `bun run beep infra plan-check <file>`. It refuses a plan in which
   `[Database]` is `replace`, `delete` or `orphaned`, one in which `[ModelWorker]` is (the model's Worker: its
   Durable Objects hold every hosted model's records and go with it; a model's backfill run, `<Model>.DomainBackfillRun`,
   is not guarded), and a text it cannot read as a plan (no `Plan:` line, changes with no resource named, or a summary that counts
   more resources replaced, deleted or orphaned than the lines below it name), so a
   change in what the tool prints stops a deploy instead of passing it.

On staging the workflow passes `--require-existing-data` when checking the saved dry-run plan. The database and
model Worker must appear as `noop` or `update`. When the workflow deploys, Alchemy checks both protected resource
identities again in the plan it applies. A staging D1 export covers database rows only.
Moving the models requires a separate verified transfer.

When hosting resumes, staging alone will keep each organization’s new import completions in private Git
storage. Earlier imports stay in the app. A new take-back gets its own entry even if its original import
predates this history. An ordinary import removal leaves these files available.

To verify a result, sign in on staging as an admin of the organization and select it. Open
`/api/model/catalog/history` on the same origin. Match the import ID and change number in the list, then
open `/api/model/catalog/history?commit=<hash>` with that entry’s 40-character hash. Check the counts,
the item versions written in file order or the take-back outcomes in walk order. A new completion can
appear after the app shows the result. During a Git outage the workflow keeps retrying, at most an
hour apart, until delivery succeeds or organization removal closes admission. The wait between attempts
leaves the organization free to start a take-back, another import or removal. Switching organizations,
losing admin access or using an impersonated session makes the file unavailable. The mirror token and
the operator list grant no access to these files.

Organization removal closes history reads and writes before starting the Git purge. Git releases the
name before it finishes erasing storage. Removal uses the saved repository ID to check that the
repository has no metadata and its storage prefix is empty. An organization without a repository skips
this step.

If the metadata check hits a storage error, the Git Worker waits 15 seconds and tries once more.
If removal still reports unavailable storage, leave the repository idle for three minutes before
repeating the same confirmed request. Rapid retries can keep the old repository instance in memory.
The wait gives Cloudflare time to unload it. Only a successful check lets removal continue.

Roll staging back only to a revision that supports organization removal and import history. Keep the model’s
private `CATALOGUE` binding. Older revisions ignore it, leave pending history undelivered and cannot finish a
removal or keep the organization closed to writes. Production requires separate review.

The Git mirror also waits for hosting to resume. Before the first staging deployment, store a random 32-byte
hex token in 1Password and put the same value in the staging environment secret `GIT_MIRROR_TOKEN`. Use it
for the plan and deploy. Without a valid token the Git Worker has no public address and the mirror step fails.
The token grants read and write access to the source mirror alone. Use a URL-scoped Git HTTP bearer header
for `https://inventory-git-staging.inventory-import-staging.workers.dev/beep-effect/inventory-import.git`.
Keep the credential out of Git URLs, command arguments and logs.

After deploying staging, `bun run beep ci mirror-source` copies GitHub's public branches and tags from a fresh
bare clone. It splits large ranges of `main` across pushes to `refs/beep/mirror-bootstrap`, outside the branch
and tag namespaces. The final atomic push replaces the mirror's refs and deletes that temporary ref.
Never keep independent work on the mirror. GitHub remains the source of truth and runs CI.

Only the deploy workflow holds the `deploy-staging` concurrency group. **Never run a manual refresh during
a staging deployment or another refresh.** The command compares the mirror's branches and tags before the
clone and just before the final push. A change stops the refresh, but another writer can still publish in
the gap after the comparison. An older snapshot could then replace a newer one.

After a network interruption or a concurrent change, wait for other writers to finish and restart the command
with a fresh clone. If Git rejects the pack for its size, investigate before retrying. The Git importer has a
50 MiB limit. A push uses a different path, and local object sizes only estimate the bytes sent. A single
commit can exceed the request limit even after splitting the history. Other branches and tags can also make
the final push too large. Identify the oversized commit or refs and plan a separate transfer before retrying.

Before cutover, use an existing staging plan fixture. After activation, capture a new plan with all the staging
settings above. The child receives the named settings directly from 1Password.

```bash
op run --env-file packages/infra/env/op.env.local -- env \
  CI=true STAGING_DEPLOY_ENABLED=true bunx alchemy plan --stage staging > plan.txt 2>&1
```

```bash
bun run beep infra plan-check plan.txt --require-existing-data
```

The guard knows the database by the stack's name for it, `Database`
(`packages/infra/src/Inventory.stack.ts`), and the model's Worker by its own, `ModelWorker`
(`apps/model/src/ModelWorker.main.ts`); its test reads both files, so a rename there fails `bun run check`. Not seen: what
a real stage's printed plan says of a Worker whose objects would be lost; the lines the test holds are the renderer's
shape with the Worker's name in them. A printed Worker update can contain a class removal. Staging and production also apply Alchemy removal protection to the model Worker and D1 database: a plan that would replace or delete either is refused before anything is applied, and the provider refuses to delete a Durable Object class during an in-place Worker update, unless a declared retirement emptied it first. Production holds four classes, `Access.Domain`, `Catalog.Domain`, `Usage.Domain` and `Usernames.Domain`, and a release built from this protection on that drops one stops there. The protection is recorded on each resource at the next deploy of each stage. It lives in the deployed code, not only in Alchemy's saved state: a rollback to a release that predates it deploys without `protect`, records `destroy` on both resources, and uploads the model Worker without the class check, so a class that release does not declare would be deleted. Treat such a rollback as removing the protection: review its plan for every class of the four before approving it. To delete the database or a class on purpose, a reviewed change lifts the protection first. Only staging's deploy also passes `--retain-protected-resource`, which compares the saved identities with Cloudflare; production's `alchemy deploy --stage prod --yes` does not.

After the first deployment of the mirror, roll staging back only to a revision that still declares and
protects the `GitWorker` Worker and the `GitObjects` bucket. Check that the plan keeps both resources and
the `GitRegistry` and `GitRepo` object classes. If the desired revision predates the mirror, carry the
protected declarations into the rollback revision before deploying it.

### The repository's own plan

The stack that holds GitHub's settings (`packages/infra/src/GitHub.stack.ts`) is deployed from a workstation, as is
the hosted trials' (`packages/infra/src/AuthTrialWorkflow.stack.ts`), and no workflow checks their plans. Before any
deploy of either, save its plan to a file and read it with the same guard. For the first:

```bash
bunx alchemy plan --adopt --stage prod --profile inventory-production packages/infra/src/GitHub.stack.ts > plan.txt 2>&1
bun run beep infra plan-check plan.txt
```

The guard reads the saved plan, and a deploy does not apply that file: it plans again, and the records or the
declarations may have changed since. So deploy straight after the check and without `--yes`, which makes Alchemy show
the plan it is about to apply and wait. Approve it only if each resource named below stands there as it did in the
checked file; otherwise cancel, save a new plan and check that.

The guard refuses `replace`, `delete` or `orphaned` on `[Repository]`, `[Production]`, `[Preview]`, `[Staging]`,
`[TurboCacheWrite]` and the trials' `[AuthIntegration]`. `bun run beep infra setup` shows the first stack's plan at the
terminal and asks before deploying, without running the guard. Not seen: the guard on a saved plan of either real
stack.

**`[Repository] replace` with no property changed** is a replacement that stopped half way: an earlier deploy changed
the owner, recorded the new one and never finished with the old. Alchemy plans `replace` until the old record is
gone, and finishing means deleting what that record names, unless it is retained. GitHub sends a moved repository's
old address on to the live repository, so the delete would reach the live setting.

- Read the resource's record first: its status is `replacing` or `replaced`, and its `old` part names the former
  owner. Print only those two, since a record can hold a credential ("State", below).
- Do not deploy to finish it. Twelve such records were removed once with `alchemy state rm`, and the live resources
  were adopted again. That changes the production state, so it is asked of Benjamin each time
  ([the decision](../explorations/agent-autonomy/decisions/2026-12-06-stale-github-stack-records-are-removed-and-re-adopted.md)).

The stacks retain the repository and the environments: they stay on GitHub when their record is replaced, when their
declaration is dropped, or when a stack is destroyed. A replacement follows the policy in the code. A dropped
declaration and a destroy follow the one stored in the record, and a record last applied before the policy was
declared still says to delete. So apply a stack once with the policy before dropping an environment or destroying it. An environment the stack stops declaring keeps its settings and any secret or variable
the stack does not hold, until a person removes it. The secrets, the variables and the cache's read token are not
retained, so dropping one removes it from GitHub, and a change of owner still sends the delete of the cache's two
variables and its read token to the old address. The guard refuses that plan when it also replaces `[Repository]`. A
plan narrowed to those three passes it.

## Removing an organization

On staging, `Standby` keeps a second PostgreSQL copy that the Workers cannot reach. Removal stops before
changing either store. Deploy the `Postgres` phase and run the same command again.

Apply the [organization records migration](../apps/inventory/migrations/20261224161652_organization_records/migration.sql)
before the Workers that use it. Wait for the ownership views to catch up. With an operator bearer in
`INVENTORY_OPERATOR_TOKEN`, use `bun run beep app admin remove-organization` with `--url`, `--organization`
and `--slug`. Check the site and ID before typing the exact current slug. This permanently removes the
organization, including its activity, scoped keys and private import history. Sign-in accounts stay.
We keep the record of what operators did to people's accounts because it names no organization.

The command requests each next page automatically. After an interruption, retry with the same ID and slug.
Once removal starts, writes to that organization stay closed through retries. A live writer or another
removal must finish first. A crashed removal's claim expires ten minutes after its last renewal.
An interrupted write can delay the start of removal for up to an hour. People can still write meanwhile.
If a decision is still settling, the reply can name the stream to investigate. Keep the ticket and retry
after the model recovers.

When sign-in resumes OAuth authorization during removal, it creates no consent but can leave a code
in `verification` that a client can exchange for up to ten minutes with a valid session.
That exchange or one already in progress when removal finishes can leave a token row that names the
removed organization. The token grants no access because each use checks consent and membership again.
The row goes away when the token expires or the account is deleted.

An active membership or import notice holds a writer ticket through address lookup and sending.
After closure a queued attempt finishes without reading an address or sending mail. The model cannot
erase a stored policy delivery on demand. It can retain account, member and organization IDs, roles,
import counts, row references, times and routing data until the queue processes it. See the
[fields held by the two notice policies](../goals/alchemy-domain-uptake/history/2026-12-24-departure-and-history.md#stored-notices).
Removal cannot recall a message the mail provider has already accepted.

The final counts distinguish abandoned writes from historical addresses and personal keys whose owners
could not be identified. The latter two counts cover the stores searched, since those records cannot
be attributed to one organization. They remain in storage. If a final response was lost, the command
can report that removal already finished without repeating those counts.

## Who may open a preview

A preview (`pr-<number>`) is behind Cloudflare Access. People use a one-time PIN sent to an email listed in
`PREVIEW_ACCESS`. When configured, the separate service policy accepts the agent token identified by
`PREVIEW_AGENT_TOKEN_ID`. Send credentials only to the intended preview host and never follow redirects with them.
Both paths lead to the app’s own sign-in. Preview sign-up stays closed even when a deploy shell has `SIGN_UP`.
Staging and production read their own `SIGN_UP` allowlists. Keep all addresses outside this public repository.

The list is a field of a 1Password item: the emails on one line, separated by commas. Agents use the service
account to edit the item, pass values on stdin, and keep only the `op://` reference. Its reference is the line
`PREVIEW_ACCESS="op://<vault>/<item>/<field>"` in `packages/infra/env/op.env.local`, and the repository's stack
writes it to the `preview` environment as a secret. Production's sign-up list is handled the same way, through the
line `SIGN_UP` there, written to the `production` environment. To change either list, pass the updated value
to the item's field through the PATH `op` shim on stdin. If the write fails, run `op-doctor` and address the
failing line. The [cutover hold](../goals/consoles-as-code/history/2026-12-09-staging-cutover-runbook.md) blocks the repository stack apply. No deployment is made until further notice, so do not run this now. When
deployments resume, deploy with the following command after verification and plan review.

```bash
bun run beep infra setup --staging
```

A run without either reference stops before its first step and names the line to write. Each preview takes the new
list at its next deploy (a push to its pull request, or a re-run of its Preview job). A list with a piece that is no
email stops the deploy with `MissingPreviewAccess`, which says so without repeating the list. In a preview's plan
the gate is the line `[Website/Access]`.

The gate needs Access enabled once in the previews' account. Use Alchemy or the API where available. For a
browser-only setup, use the previews' account dashboard, open Zero Trust and finish its first setup with a team
name on the free plan. Check that "One-time PIN" is a login method. The previews' token needs the account permission "Access: Apps and Policies, Edit". Until Access is
on, every preview's deploy stops at `[Website/Access] create` with `access.api.error.not_enabled: Access is not
enabled` (seen on pull request 32, 2026-11-26).

## Where a stage's telemetry goes

Cloudflare keeps its own traces and logs of the Worker for every hosted stage (`observability`, read with `alchemy logs`
and in the dashboard). Only staging and production can send them to a collector that speaks OpenTelemetry over HTTPS.

A stage sends when its GitHub environment holds the collector's address, and the header the collector asks for if
it asks for one:

```bash
gh variable set TELEMETRY_COLLECTOR_URL --env staging --repo beep-effect/inventory-import
```

```bash
gh secret set TELEMETRY_COLLECTOR_AUTHORIZATION --env staging --repo beep-effect/inventory-import
```

The address is the collector's base, `https://` and no query (`https://otlp.example.test/otlp`): the stack adds
`/v1/traces` and `/v1/logs`. Anything else stops the deploy with `UnreadableCollector`, which repeats nothing it
was given. The header's value is the whole `authorization` line (`Basic …` or `Bearer …`), typed at the prompt.
At the next deploy the plan reads `[TelemetryTraces] create` and `[TelemetryLogs] create`; Cloudflare first sends
the collector one test request and refuses a destination that does not answer it. Taking the variable away removes
both destinations at the next deploy.

The destinations carry Cloudflare's records of each request, including its duration, status and the Worker's log lines.
The site and model Workers send their own app telemetry to the same configured collector.

Run `bun run beep app telemetry up` in the checkout to give both local Workers a private collector. The browser
sends its telemetry through the site. Find model traffic under `inventory-model` in the Grafana instance the
command prints. [Diagnose an import in local Grafana](observability-queries.md)

For a manually managed collector, set `OTEL_EXPORTER_OTLP_ENDPOINT` in `apps/inventory/.dev.vars` with the optional
`OTEL_EXPORTER_OTLP_HEADERS` secret. The private collector takes precedence while it is up. [Local development in a worktree](local-development.md)

## Drift

`alchemy drift` reads each resource back from the account and compares it with what the state says was deployed:
someone changed a setting in the dashboard, or deleted something by hand. All three of this stack's resources can be
read back (the database, the minted secret, the Worker), so none is skipped.

| It ends with | Meaning |
| --- | --- |
| 0 | Nothing differs |
| 2 | Something differs and was left as it is |
| 3 | Nothing differs, but a resource could not be checked: an earlier deploy stopped half way. Inspect the interrupted operation before recovery |
| 1 | The check itself failed |

For staging, use drift inspection only. Choose **Cancel** if offered a repair. Omit `--repair`, `--yes` and deploy's `--detect-drift`. Drift repair can recreate missing storage. If D1 or a model namespace differs, pause deployment and follow the [staging restore and state reconciliation procedure](../goals/security-audit/PLAN.md#staging-cutover).

At a terminal it asks "Repair" or "Cancel" when something differs, with Cancel chosen. `--repair` or `--yes` repairs
without asking: that is a change to the account, and it is never passed without having read the drift first.
`alchemy deploy --detect-drift` runs the same check before a deploy; the workflow does not pass it.

## Logs

`alchemy logs` prints what the Worker logged, newest last, each line with its time and the resource it came from.
`--since 1h` (or `30m`, `2d`, or a date) goes further back, `--limit 500` takes more lines, `--resource Website`
keeps to one resource, and `--tail` follows the log until it is stopped.

These are the Worker's own lines (`Effect.log` in the app). A person's email is in none of them by the app's own
rule, but a log is still read at a terminal, not pasted into an issue.

## State

The state is Alchemy's record of what it made for a stage, kept in the account's state store, encrypted
(`Cloudflare.state()`, decision I2). Its paths read `inventory/<stage>/<resource>`.

For isolated staging, the configured state CLI opens the store without evaluating the staging deploy.
For an authorized read, load the isolated 1Password references. Use `CI=true` for the child process to
prevent profile fallback and interactive state-store setup.

```bash
op run --env-file packages/infra/env/op.env.local -- sh -eu -c '
  export CI=true
  export CLOUDFLARE_ACCOUNT_ID="${STAGING_CLOUDFLARE_ACCOUNT_ID:?}" CLOUDFLARE_API_TOKEN="${STAGING_CLOUDFLARE_API_TOKEN:?}"
  exec bunx alchemy state list inventory/staging --read-only
'
```

Use `state read inventory/staging/Database --read-only` in the same credentialed process for a single JSON record.
The flag blocks state-store provisioning and maintenance. Authentication can still use a temporary provider
preview and, outside CI, refresh locally cached credentials.
Limit reads to the resource needed. Avoid `--recursive` and `--reveal` because state can contain credentials.

`state delete`, `state nuke`, `state migrate` and everything under `state unsafe` change the record without
changing the account, or the reverse. They are recovery tools, not ways of looking: none is part of this page.

## A dump of a stage's database

A dump is the rows of a stage's tables as they were at one moment, in a file on Benjamin's workstation. It is not
a backup: nothing takes one on a schedule, and nothing keeps one. It is taken before a deploy whose plan would
lose the database, or to move a stage's rows into a new one. The file holds every person's email and password hash.
A production export requires Benjamin's approval for that export. See the [standing deploy decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md).

For a staging D1 export, put 1Password references in the ignored `packages/infra/env/op.env.local` for
`PREVIEW_CLOUDFLARE_ACCOUNT_ID`, `STAGING_CLOUDFLARE_ACCOUNT_ID` and `PRODUCTION_CLOUDFLARE_ACCOUNT_ID`.
All three IDs must be different, and each must be exactly 32 lowercase hexadecimal digits. Add
`PREVIEW_CLOUDFLARE_API_TOKEN` for legacy staging or `STAGING_CLOUDFLARE_API_TOKEN` for isolated staging.
The selected source requires only its own token.

```bash
op run --env-file packages/infra/env/op.env.local -- bun run beep infra export --stage staging --legacy-staging
```

This exports legacy staging from the preview account. Omit `--legacy-staging` to export from the isolated staging account.
During either staging export, the named account ID and token select the account. `--preview-profile` (legacy) and
`--staging-profile` (isolated) name the local Alchemy state authentication cache. Unset generic
Cloudflare credentials, including the deprecated `CF_*` aliases, in the shell and active root dotenv files.
The export maps the selected pair into both tools' environments and compares the state record with the expected
account before reading tables. The isolated Alchemy profile can be empty. The token stays in 1Password. This command
covers D1 only.

The confirmation names the source and explains that D1 may be unavailable during export. The state lookup opens
the store with `--read-only`. A staging export also sets `CI=true` so Alchemy uses the supplied credentials.
Exports from other stages still support saved Alchemy profiles. Missing or outdated state stops the command.
Wrangler uses the public Cloudflare API endpoint, a private configuration with the verified account and database
UUID, and no custom API headers. Both the table queries and the export disable metrics, exception reports and disk
logs. The command also suppresses export output because it can contain a temporary download credential.

Staging exports are named `~/inventory-dumps/staging-legacy-<time>.sql` and
`~/inventory-dumps/staging-isolated-<time>.sql`. Use a real directory at `~/inventory-dumps`. The command downloads
to a private `.incomplete-*` subdirectory, reads the file in chunks, and checks the D1 preamble,
statement boundaries, balanced quotes and parentheses, and INSERT targets against the listed tables. It keeps the
final `.sql` name only after verification and preserves any file already at that name. Before accepting an export
without rows, it queries the same database to check that the selected tables are empty. An abrupt stop can leave an
`.incomplete-*` directory holding private data. Compare actual row counts and contents against the source
checkpoint during cutover. Keep staging exports through verification of transfer and recovery.
`--dry-run` prints the steps without contacting the provider.

**What is in it.** One `INSERT` for each row of every table that holds the app's rows, and no schema. Left out are
the search index (`itemRowSearch` and the tables SQLite keeps for it), the change log (`changeLogEntry` and
`changeLogHead`), SQLite's own tables and the migrations' ledger. D1 refuses to export a database that has a
full-text index unless the tables are named. A new database has all of these tables from its own migrations, and
loading the items fills the index and the change log. The new log has a new source for each organization that has an
item, so the comparison copy of each of these is built again. An organization with no items has no place in the new
log. The next pass of the relay (`relayAll`) drops the copy it had, and it has none until an item is stored or
`backfill` is called for it.

### Loading a dump into a new stage

The recipe below is for a disposable stage with an empty destination. For isolated staging, follow the [continuity plan](../goals/security-audit/PLAN.md#staging-cutover). Its migrations and seeds create organization and account rows with fixed IDs. Reconcile those rows during the rehearsal. Preserve every open import and its uploaded chunks, including records that exceed D1's per-statement limit. Keep deployment disabled until both the database and Durable Objects match the source checkpoint.

**The new stage's migrations must stop where the dumped database's stopped.** The dump holds rows and no schema, so a
stage deployed from newer code can lack a table or a column the rows name, and the load then fails. A dump taken
before `20261226225348_old_import_tables_gone`, for example, has rows for `item` and `importBatch`, which that migration drops.
Neither the file nor its name says which migrations its database had. Ask the source database when you take the dump,
because a later deploy moves its answer on:

```bash
CLOUDFLARE_ACCOUNT_ID=<account> bunx wrangler d1 execute <source database> --remote \
  --command "SELECT name FROM __alchemy_migrations ORDER BY name"
```

Keep the list beside the dump. Then find the code with exactly those migrations. It is the commit deployed to the source,
if you know it. Otherwise take the names of the commits that changed the folder from the first command, and list the
folder at each with the second until it matches:

```bash
git log --first-parent --format='%h %ad %s' --date=short origin/main -- apps/inventory/migrations
git ls-tree --name-only <commit>:apps/inventory/migrations
```

1. Deploy the new stage from a worktree at that commit. Its database then has every table the dump names, the search
   index, the triggers that fill it and the ledger, and no rows of the app's. Load before anyone signs in to it.
2. Read the new database's name and account (`attr.databaseName`, `attr.accountId`):

   ```bash
   bunx alchemy state read inventory/<new stage>/Database --read-only --profile <profile>
   ```

3. Ask the new database for its migrations with the query above, and go on only if the two lists are the same. Then
   load the file if the dump reported no rows above D1's statement limit. If it did, keep the original dump and
   rehearse a transfer that can preserve those rows. Verify their counts and contents against the source checkpoint
   before using the restored database.

   ```bash
   CLOUDFLARE_ACCOUNT_ID=<account> bunx wrangler d1 execute <database> --remote --file ~/inventory-dumps/<file>.sql
   ```

4. Open the new stage, sign in, and compare the Items page's count and one search with the old stage's.
5. Deploy the current code to the new stage. The newer migrations then run on the restored rows. Compare the same
   counts and the search again.

Not tried on a deployed stage: a deploy from an older commit, and the newer migrations on restored rows.

Three things to know, each seen on a local database (PLAN, step 3) and none on a deployed one:

- **D1 rejects statements over 100,000 UTF-8 bytes.** In the local rehearsal, a single oversized statement stopped
  the whole file before any rows were written. The dump command reports which tables contain oversized rows,
  including `importChunk` rows needed to resume open imports. One SQL statement can span multiple lines.
- **The search index fills itself**: each item's `INSERT` runs the trigger that indexes it.
- **A row that is already there stops the load** with nothing written. A stage that made its test accounts before
  the load may hold rows with the same ids: not tried.

People's sessions are in the dump and are of no use in a new stage, whose sign-in secret is its own: everyone
signs in again.

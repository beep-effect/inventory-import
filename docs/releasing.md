---
type: Guide
title: Releasing and deploying
description: "How passing changes reach staging after cutover, how an approved release branch and tag reach production, and how to publish a patch release."
tags: [tooling, deploy, release]
---

# Releasing and deploying

Trunk, with release branches (Benjamin's decision "releases and deploys", in
`explorations/ideal-architecture/DECISIONS.md`). Work lands on `main` and nowhere else. `main` never deploys
production.

**No deployments until further notice** ([the decision](../decisions/2026-12-24-no-deployments-until-further-notice.md)).
The app has no production, staging or preview. Every deploy job's condition begins `false &&`, production's included.
Nobody deploys by hand, applies the GitHub stack or cuts a release. The rest of this page says how a deploy works
when one is made.

| What happens | What it deploys |
| --- | --- |
| A pull request is opened or pushed to | Its preview, `pr-<number>`, destroyed when it closes |
| After [staging cutover](#staging), a push to `main` passes CI and no newer commit of `main` has passed CI already | The `staging` stage, at the commit CI checked |
| A push to `release/<major>.<minor>` passes CI, and the branch's head carries its tag `v<major>.<minor>.<patch>` | Production, at that commit, once the `production` environment's reviewer approves |

Agents deploy nothing until further notice. When deployments resume, Benjamin approves each production release and
production data export.

## The version

The app has one version, and a release tag is what says it. `bun run beep release cut` writes it into
`apps/inventory/package.json` and into `bun.lock`'s copy of it, on the release branch only: a release commit is never
on `main`, so `main`'s file keeps the version it had (0.6.1) and staging reports that. The packages are Turborepo's
Internal Packages: none is published, so none has a version of its own and Changesets is not used. It is added if a
package is ever published. The "(v0.6.1)" in `README.md` names the version that was submitted and never moves.

`CHANGELOG.md` is on release branches only, for the same reason. A new line's file starts from the file of the
highest release there is, and adds its own. A patch made on an older line after that highest release was cut is in
the older line's file only: `release/0.9`'s file has no entry for a `v0.7.1` made after `v0.8.0`.

## Preparing a minor release on GitHub Actions

For a minor release, review a short summary on `main` in `releases/v<major>.<minor>.0.txt`. Write one change
per line in commit subject form. Use `feat: ` for a feature, `fix: ` for a fix and `chore: ` for an upgrade step.
The release command reads the file from the checked commit. It uses those lines for both the changelog entry
and the annotated tag. An empty summary stops the cut. The older changelog entries stay in place.

Run [Prepare a minor release](../.github/workflows/prepare-release.yml) on `main`. Supply its full commit hash
and the expected tag. The job runs the release command below on a GitHub runner. It has read access to the
repository, receives no deployment secrets and can neither publish the branch and tag nor deploy the app.
It checks the commit's parent, files, branch and annotated tag, then uploads a Git bundle for seven days.
The bundle needs the checked main commit. Its two refs and SHA-256 appear in the job log.

By default, the runner starts with an empty local cache. Select **Reuse matching results from the shared
Turbo cache** (`reuse_cache`) to let it read results from the same cache as release-branch CI. The runner
cannot write to that shared cache. Both modes run `check:full`. Tasks without a matching result and tasks
that disable caching run on the runner. If any cache setting is missing, the job uses only the local cache.
The release command and the checks on the Git bundle always run.

The release owner downloads `release.bundle` from that run and compares its SHA-256 with the log. In a clean
checkout with the approved commit, use the matching branch and tag. For v0.8.0 the commands are

```bash
git fetch origin main --tags
git bundle verify /path/to/release.bundle
git bundle list-heads /path/to/release.bundle
git fetch --no-tags /path/to/release.bundle refs/heads/release/0.8:refs/heads/release/0.8 refs/tags/v0.8.0:refs/tags/v0.8.0
git show --stat v0.8.0
```

Confirm the approved parent and release notes before using the protected atomic push below. If the source,
refs or digest differ, discard the bundle. Release-branch CI, the deploy guard and the production review
still run after the push.

## Cutting a release

From `main`, clean and exactly where the remote's `main` is:

```bash
bun run beep release cut minor
```

`major` works the same way. It:

1. refuses a tree with changes;
2. fetches `main`, the release branches and the tags from `origin`, and stops if it cannot: "main" in every rule
   below is `origin/main`, never the `main` that happens to be here;
3. refuses a branch other than `main`, and a `main` that is ahead of or behind `origin/main`;
4. takes the next version after the highest anywhere (every `v*` tag and the app's own version);
5. runs `bun run check:full` on that commit, writing to the terminal as it runs, and makes nothing if it fails;
6. makes `release/<major>.<minor>` from `main` (or takes up one a stopped run left, if it is still where `main` is);
7. writes the version (the app's file and `bun.lock`'s copy) and the release notes at the top of `CHANGELOG.md`.
   A major or minor release uses its reviewed summary when present. Otherwise it groups the subjects of
   commits the highest release does not carry as Added (`feat`), Fixed (`fix`), and so
   on. Commits are compared by their change, so a fix that release already carries as it landed is not listed
   again. Two kinds of fix are listed again: one a patch carried with changes, and one an older line released
   after the highest release was cut;
8. commits `chore: release v<version>`, which changes those three files and nothing else, and makes an annotated
   tag holding the same notes.

The check runs before the release commit exists. That commit only moves the version and adds the notes, and CI checks
it on the release branch before anything deploys.

It pushes nothing. It prints one command, which sends the branch and the tag together or neither:

```bash
BEEP_KEPT_PUSH=1 git push --atomic origin release/0.7 v0.7.0
```

The pre-push step refuses a push of `main`, a `release/*` branch or a tag from any harness, a tag named alone
included ([one repository guard](../explorations/agent-autonomy/decisions/2026-12-05-protected-pushes-are-refused-by-one-repository-guard.md)).
`BEEP_KEPT_PUSH=1` is how Benjamin says the push is his own. An agent never sets it, and the Claude Code hook refuses
the command whatever it sets.

Production's gate is CI on the release branch (Benjamin's choice of 2026-11-22). The push starts CI on the branch,
with the branch's own copy of `fleet-ci.yml`, so its steps are the ones its CLI was cut with
([decision](../explorations/ci-sharding/decisions/2026-12-24-a-release-branch-runs-its-own-ci-steps.md)).
When it passes, the deploy workflow starts from `main`'s copy of the file, whatever the release branch holds. Its
job "Check the release" checks out `main`, fetches the tags and runs
`bun run beep release verify-head <branch> <commit>` with the commit CI checked. That command is `main`'s too. It:

- deploys nothing, and says so, when the branch has moved on from the commit CI checked, or when that commit
  carries no release tag (a cherry-picked fix pushed before its `release patch`). A tag pushed alone starts
  nothing: no workflow listens for a tag;
- refuses a branch that is not `release/<major>.<minor>`, a commit with more than one release tag, and a tag that
  is not a release of the branch CI passed on (a new branch pointed at an old release's commit deploys nothing);
- then holds the release command's rules again on the tagged commit, against the remote's branches:
  - the tag is annotated, and a version;
  - its commit is on `origin/release/<major>.<minor>` and is not on `origin/main`;
  - its commit is a release commit: one parent; it changes only the app's file, `bun.lock` and `CHANGELOG.md`, with
    a rename told as a removal and an addition; the app's file and `bun.lock` are, byte for byte, their parent's
    with the version moved, so a script, a dependency or a resolution added beside the version is refused. The
    text of `CHANGELOG.md` is the one thing not compared;
  - what is under it landed on main: for `<major>.<minor>.0` its parent is a commit of `origin/main`; for a patch
    the release before it is under it, every commit between is one whose change `origin/main` holds or a pick with
    changes (below), and none is a merge;
  - for a patch, the release before it passes these same rules, and the one before that, down to the line's first.
    A tag the guard refuses therefore stops every later patch of its line until an admin deletes or replaces it.

A question git cannot answer (a branch that was not fetched) refuses the release. A release that fails stops there,
before anyone is asked to approve. Then production waits for Benjamin's approval in the `production` environment.
After the approval, and on any re-run of that job, its first step asks the remote again: the commit must still be
the head of its release branch and still carry the tag, or the job fails. Approving an old run after a later
release of the same line was deployed therefore deploys nothing. It reads only the ref whose name is exactly
the branch's, or the tag's: `git ls-remote` also lists refs whose names merely end the same way. Each tag waits in a group of its own, so a release
that waits for its approval is never cancelled by a later one; two releases are not deployed at once because one
person approves them. Nothing orders the releases of two lines: if `release/0.7` and `release/0.8` both wait, the
one approved last is what production runs.

`bun run beep release verify <tag>` runs the same rules on a tag by hand.

## Before the first release onto a database that holds imports

Three things come before the migrations run on such a database:

1. **Stop the old Worker**, and let the writes it has begun finish. An older Worker that still runs breaks in two
   ways. `20261225035128_drop_draft_saves` removes columns the older code writes, so its saves fail. And an older
   Worker moves an item's row in the model (`itemRow`) on without saying who changed the item, so the row keeps the
   name and time of an earlier change, or none, and a take-back then puts those back. After
   `20261226225348_old_import_tables_gone` an older Worker fails outright: that migration drops `item`, `itemSearch`,
   `importBatch`, `importOutcome`, `importChange`, `importReplaced` and `importWriteList`, and takes `status`,
   `revision`, `importedBy` and `importedAt` out of `importDraft`. Code from before 2026-12-26 reads or clears them when
   it lists, opens, confirms or removes an import and when an organization leaves. What those tables held of imports
   the model has no record of is not copied and cannot be read afterwards
   ([decision](../decisions/2026-12-25-imports-the-model-has-no-record-of-are-retired.md)). A browser tab opened before
   the update cannot read an import, and says to reload. If Confirm is pressed in such a tab, the server takes it and
   stores the items once, but the tab cannot read the answer and asks for a reload. After the reload the import shows
   as imported. The other way round, an older server refuses both of a new tab's downloads, the left-out rows on the
   Result step as well as the one at Review, because it still asks for the import's revision.
2. **Have a restore that was tried out**: a copy of that database, loaded into another one, with its rows compared.
   The migrations have no way back. [A dump of a stage's database](operations.md#a-dump-of-a-stages-database) says
   how a copy is taken and loaded, and what it leaves out. Load it into a stage whose migrations stop where the
   dumped database's stopped, and run the newer ones afterwards:
   [Loading a dump into a new stage](operations.md#loading-a-dump-into-a-new-stage) says how.
3. **Prove on that copy, in D1 at Cloudflare, that a failed migration changes nothing.** The deploy sends each migration
   to D1 over HTTP as one query of many statements, and the tool that sends it says D1 has no transactions there. The
   tests run the migrations on D1's local engine, as one batch. Nobody has shown that a failure at Cloudflare takes
   back the statements before it, or that `PRAGMA defer_foreign_keys` holds for the whole query there. Every
   rebuild of a table rests on both, `20261226225348_old_import_tables_gone` and the earlier ones alike. Run the
   migrations on the copy once with a statement at the end of the last one that fails, and check that its tables and rows
   are as they were. Then run them as they are, and compare the rows again, those that point at a rebuilt table included.

## A fix to a released version

1. Land the fix on `main`, as any change: a pull request, its check, its preview.
2. Cherry-pick it onto the release branch, keeping the trail: `git switch release/0.7`, then
   `git cherry-pick -x <commit>`. The first patch of `release/0.8` or `release/0.9` also picks
   `0e28d053caf5565654096ac040382912c8dbd868`, before the fix: those two were cut when CI's steps still came from
   `main`, whose steps now call a command they do not have. A later repair of CI on `main` reaches a release branch
   the same way.
3. On that branch: `bun run beep release cut patch`. It fetches as a cut does, and refuses:
   - a commit since the last tag whose change `origin/main` does not hold. `git cherry` compares each commit's
     change, so a cherry-pick that applied as it was counts. One whose conflict was resolved by hand differs from
     main's; it counts when its `(cherry picked from commit <hash>)` line, alone on a line as `-x` writes it, names
     a commit of `origin/main` (Benjamin's choice of 2026-11-22: accept, and name it). No flag is typed. A commit
     with no such line, with the words inside a sentence, or whose line names a commit main does not have, is
     refused.

     What is checked is that line and nothing more: nothing compares the edited change with main's, and the commit
     it names can be any commit of main. So each such commit is listed under "Picked with changes", with its
     subject, its hash here and the hash it names, in four places: the command's output, the notes, the tag's
     message, and the log of the "Check the release" job. The approval screen itself shows none of it. Before
     approving a release that lists one, read that commit (`git show <hash here>`) beside the one it names;
   - a merge commit, which `git cherry` never lists, so anything could ride in on one;
   - a branch here that does not hold the line's last release (a tag that was fetched, on a branch that was not
     pulled);
   - a last release the deploy guard refuses, or one that was never pushed: a patch stands on a release the remote
     holds and the guard passes, so what is under a tag made by hand is not forgotten by the next patch;
   - a branch on which nothing landed since the last tag, or that has never been tagged;
   - a version that would not go up: the app's file on the branch already says one at or above the next patch.

   It tags `v0.7.<n+1>` with notes from those commits, and prints the push command.

A patch never goes the other way: nothing lands on a release branch first.

## What holds it

- **The release command's guards**, each with a test that fails without it
  (`packages/tooling/tool/cli/test/Release.test.ts`, on real git repositories with a remote): the refusals listed
  above and nothing after a red check. A tag lands on the branch of its own major and minor by how the version is
  worked out (a new line's branch is named from its version; a patch's version is the next on the branch it is run
  on), and a major or minor version cannot fail to go up, because it is the next above every release; the refusal of
  a version that would not go up is shown for a patch.
- **The deploy guard**, `release verify-head` and the `release verify` it ends in, tested in the same file: every
  refusal above has a test that fails without it, among them a release commit made by hand that changes more inside
  a file it may touch, a tag on a merge, a branch pointed at an old release, a release standing on one the guard
  refuses, and a commit with no message. Not tested: the answers for git itself failing on a question other than
  "is the commit on main", and a lockfile that exists on one side of the release commit only.
- **The deploy workflow** (`.github/workflows/deploy.yml`) starts production only after CI passed on a push to a
  `release/` branch of this repository, after its guard job found a tag that may deploy, and runs that guard from
  `main`. `test/DeployWorkflow.test.ts` in the same package parses the file and holds every job's event,
  environment and secrets, and every step of every job in order: each action by name and version with what it is
  given, each command word for word, each step's own condition, and what each step and each job is told (every variable by
  name, with what is written for it). The shell guard that refuses every stage but a preview is held as a whole
  script, and run. Staging's "unless a newer commit passed" and production's "still the release branch's head" are
  commands (`bun run beep ci staging-turn` and `ci release-head`, after the install); `test/Ci.test.ts` runs them:
  staging's with the last passing commit as the one checked, an older one, a newer one and one main never held, the
  release branch's with a branch on the remote whose name only ends as the real one does, and production's also
  with the branch's head as the commit checked and only a tag whose name ends as the release's does on it. What an
  action does inside is not read. The workflow files are inputs of that test in `turbo.json`, and so are the two
  sources of the model's Worker it reads (`apps/model/src/ModelRuntime.host.ts`, `apps/model/src/BackfillWait.data.ts`), so a
  change to one always runs it (`test/TurboCache.test.ts` holds that each file it reads is one).
  It holds each job's time limit too: 45 minutes for each of the three deploy jobs (Benjamin, 2026-11-26), longer
  than the 30 minutes a deploy waits for the model's new views to be filled. That wait is the model Worker's own
  `backfillTimeout`, stated in `apps/model/src/BackfillWait.data.ts` (the library's default, written out) and read from
  that file, so a wait that reaches a job's limit, or a Worker that states none, fails the test; a shorter one
  passes. The time the job's other steps take beside the wait is not held. A deploy that runs out of the wait
  fails with the library's `BackfillStillRunning`, which says how far each fill has got: run the job again. The fill
  goes on on Cloudflare meanwhile, and the next deploy waits on the same runs from where they are, so nothing is
  filled twice (`Cloudflare/Backfill.ts` in `@alchemy.run/domain`; not seen on a real stage). The workflow says the
  same beside the deploy jobs' limits, and the test holds that it names the error and the file the wait is in.
- **The repository's stack** (`packages/infra/src/GitHub.stack.ts`): only an admin may create, move or delete a `v*`
  tag, and a `release/*` branch is never force-pushed or deleted (admins may bypass both). The `production`
  environment requires Benjamin's approval and takes only a run whose ref is `main`. A workflow started by another
  workflow's end always runs as `main`, so the release job passes that rule; a run from any other branch or tag
  that names the environment is refused by GitHub before the approval is asked.
- **CI runs on `release/**` too**, and its passing there is what starts the release.

The [v0.8.0 deployment](https://github.com/beep-effect/inventory-import/actions/runs/49863945500)
ran the guard on `main`, checked the release commit and waited for approval. The first attempt stopped when
Cloudflare refused the account-owned token for the HTTPS Page Rule. The second attempt deployed the same commit
after the production credential changed and the reviewer approved it again.

## Production deploy credential

Use a dedicated, expiring **user-owned** Cloudflare token scoped to the production account and the
`beep-effect.com` zone. Store its 1Password reference under `PRODUCTION_CLOUDFLARE_API_TOKEN` in the ignored
`packages/infra/env/op.env.local`. The repository stack writes the value to `CLOUDFLARE_API_TOKEN` in GitHub's
protected `production` environment. It refuses a missing or blank value and reuse of either non-production
deployment token before it declares any resources.

The stack cannot attest to the owner, expiry or scope from the value. Check them at issuance and
[when rotating the token](operations.md#rotating-the-production-deploy-token). A repository stack apply changes
protected settings and is separate from a release. Review the plan before approving any change. If it proposes
removing the old `ProductionDeployToken` resource, stop and review that retirement separately.

## Staging

There is no staging now. When it is deployed, it runs on workers.dev. It has two test organizations and can also hold accounts for people on the staging sign-up list. Its model calls use the rules. Only main can use the staging GitHub environment.

The [staging isolation decision](../explorations/ideal-architecture/decisions/2026-12-04-isolate-staging-from-pull-request-previews.md) requires a separate Cloudflare account, deploy token and test account password for staging. A preview job receives only preview credentials. Existing deployments in the preview account need a cutover. Changing a GitHub variable does not move D1 records, Durable Objects or the site's address. The [security audit plan](../goals/security-audit/PLAN.md) records the migration steps and the evidence still needed.

After cutover, staging deploys each commit of `main` that passes CI, unless a newer commit of `main` has passed CI already (Benjamin,
2026-12-03, [decision](../explorations/ideal-architecture/decisions/2026-12-03-staging-deploys-a-passing-commit-unless-a-newer-one-passed.md)).
The guard, `bun run beep ci staging-turn`, asks GitHub for the head of `main`'s last passing push run and asks git
which of the two commits is the newer. A CI run that is run again for an older commit, or that finishes after a
newer commit's, deploys nothing, so staging never goes backwards. The commit need not still be `main`'s head: until
2026-12-03 it had to be, and on a day when `main` moved every few minutes no run deployed (staging stayed on
2026-12-02's commit through all of 2026-12-03). Staging now trails `main` by about one CI run. If the newest
commit's CI fails, staging stays at the last commit that passed. Seen on GitHub on 2026-12-03: run 47104712632
deployed ada1b2da, the commit that brought the guard, when `main` was already at 942b3b18.

Two things it does not mend. GitHub keeps one waiting run for the `deploy-staging` group, so when an older commit's
run arrives while a newer one's waits, the newer one's is cancelled and the older one deploys nothing: staging
then waits for the next commit that passes. And two runs never deploy at once: the group still holds them in turn.

Keep `STAGING_DEPLOY_ENABLED` unset at the environment, repository and organization scopes during migration.
GitHub's `vars` context can use a broader setting when the environment has none. After cutover is authorized,
verify the account binding, token scope and restored records. Verify that Alchemy manages the restored database
and model Worker under `Database` and `ModelWorker`. Then set the flag to `true` only in the protected `staging`
environment, with no broader definition. Keep the legacy resources until migration and access verification are recorded.

Use the same retention flags as the workflow for an authorized staging deployment from a workstation, with the
[staging settings loaded](operations.md#which-account-a-command-reaches). Leave out `--yes` to review and approve the plan interactively.

```bash
bunx alchemy deploy --stage staging \
  --retain-protected-resource Database=Cloudflare.D1Database \
  --retain-protected-resource ModelWorker=Cloudflare.Worker \
  --allow-added-storage ModelWorker=Access.Domain \
  --allow-added-storage ModelWorker=Knowledge.Domain
```

The retention flags make Alchemy check the plan it will apply. They require both names to retain
their existing protected resources. The providers compare the saved D1 UUID, Worker identity and Durable Object namespace IDs with Cloudflare.
Keep dashboard, Wrangler and other direct provider writes to these resources paused throughout cutover and deployment.
Cloudflare's Worker upload can recreate a script if another writer removes it between the identity check and upload.
A pull request that hosts another model adds its class, `<Model>.Domain`, to the workflow's command as one more
`--allow-added-storage ModelWorker=<class>`. Without it the infra tests fail, and staging would refuse the deploy.
See the [provider retention checks](patches.md). For staging drift, inspect and choose **Cancel** at the repair prompt.
Omit `--repair`, `--yes` and deploy's `--detect-drift`. If protected storage differs, stop deployment and use the
[staging restore and state reconciliation procedure](../goals/security-audit/PLAN.md#staging-cutover). The
workflow also shows a dry-run plan earlier in the job. An intentional migration and adoption before activation
uses the separate cutover procedure.


To configure the three GitHub environments, place separate `op://` references for `STAGING_CLOUDFLARE_ACCOUNT_ID`, `STAGING_CLOUDFLARE_API_TOKEN` and `STAGING_TEST_ACCOUNT_PASSWORD` in the ignored `packages/infra/env/op.env.local`. Use `bun run beep infra setup --staging --dry-run` to preview the setup steps. Review the actual Alchemy plan at the confirmation prompt when running authorized interactive setup. Setup leaves activation to the migration operator. Confirm the protected staging environment contains the new settings and has removed the previous generic deploy credentials before permitting deployment.

When rotating or replacing a preview or staging credential, inspect its token policies with the account administrator
before applying the new secret to GitHub. Verify that every allow policy restricts its resources to the intended account.
Reject wildcard account grants and any grant that includes another environment. Confirm that the token has the required
deploy permissions and that the preview, staging and production IDs remain distinct. Setup checks token activity and
reads the preview permission-group names when available. The administrator's resource-scope check is a separate step.

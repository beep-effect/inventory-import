---
type: Plan
title: Commands only, plan
description: The order of the commands-only work, from the law and its ledger to the seven waves of ports, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) has the rule, the table of what is ported and the acceptance. A step's status is `todo`, `doing` or
`done`. Progress shows as `ledgers/scripts.json` shrinking; the goal is done when it is deleted.

Step 1 merged as pull request 160. Each later step is its own branch from `main` and its own pull request.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | Decisions, two rounds (2026-11-29), in the decision log | Benjamin | done |
| 1 | This packet, the standard, and the law: `beep laws scripts` with today's ledger, its tests, `//#scripts:check` in the three check lines, and the `Write` hook that refuses a new script ([as built](#step-1-as-built); pull request 160) | agent | done |
| 2 | The app's CLI (`apps/inventory/cli`, `bin.main.ts`, its `package.json` lines) and the eleven small ports of wave 2; the two imported modules become `.ts` | agent | done |
| 3 | The two browser journeys (`grid:keys`, `two-reviewers`); CI's job calls the command; `apps/inventory/scripts/` deleted | agent | done |
| 4 | The five hooks as `beep hook <name>`; `.claude/settings.json` calls them; `.claude/hooks/` deleted; each hook seen refusing in a session | agent | done |
| 5 | The ontology's `bin.main.ts` with `write` and `reason`; `packages/ontology/scripts/` deleted | agent | done |
| 6 | The workflows' places over the limit as `beep ci <step>` | agent | done |
| 7 | Python: the patches' mutants runner, then `repin.py` (a local registry, tarballs and hashes: the largest port, proved against the present pin with `--check` and with a repin to the same commit; [as built](#step-7-as-built); pull request 310) | agent | done |
| 8 | Close: ledger empty and deleted, the documents name commands, `bun run check:full`, the closing note ([as built](#step-8-as-built); pull request 360) | agent | done |

Not steps, and Benjamin's throughout: an exception to the law; merging each pull request.

Step 1 comes before any port, so no count can rise while the ports run. Steps 2 to 7 do not depend on one another
except 3 on 2 (the app's CLI must exist); Python is last because it is the largest and the least often run.

## Current blocker

None. The goal is closed: Benjamin settled its last two acceptance lines on 2026-11-30 (`explorations/ideal-architecture/decisions/2026-11-30-commands-only-closes-on-two-acceptance-lines.md`). It is
done in `main` once pull requests 342 and 357 and step 8's are merged with CI passing on them.

## Choices made along the way

- **bun runs every command.** `auth-schema.mjs` says it needs Node 22.18 for `node:sqlite`; bun 1.4.4 has the module
  (`DatabaseSync` opened and a table made, 2026-11-29), so no command keeps `node`.
- **One ledger, a number for each file.** A script file counts 1; a `package.json` counts its refused lines; a
  workflow counts its refused steps. It is the shape `ledgers/promises.json` has, so the same helper holds "only
  falls" and the comparison with `main`.
- **The new hook is a command from the start.** A `.sh` beside the other five would be a file the law refuses and
  the ledger may not gain.

## Step 1, as built

The ledger opens at 64 places in 35 files: 27 script files, 21 `package.json` lines in 4 files (15 of them the
app's, 4 the root's: `alchemy:repin`, `alchemy:check`, `dev:alchemy` and `ontology:write`), and 16 workflow places in
4 files (5 `github-script` steps in `proofs-nightly.yml`, 11 `run:` blocks over the limit, and `ci.yml`'s robot pin,
which counts twice, as a long block and as a `node -e`). The root's `dev:alchemy` runs
`node node_modules/alchemy/bin/cli.js`, a dependency's own entry: step 2 finds whether its binary can be named
instead.

The workflows are read line by line (no YAML parser is a dependency of the CLI); the header of
`Laws/internal/scriptsCode.ts` lists what that cannot see: a flow-style step, a quoted key, anchors, a `run:` given
as an expression, and `shell: python` with a short `run:`.

Proved by planting: `apps/inventory/scripts/x.mjs` and `"x": "node -e 1"` in `packages/kernel/package.json` each
failed `bun run scripts:check` with exit 1 and the line to write, and were removed. The hook's command, fed a
payload by hand, refused a new `.mjs` with exit 2 and was silent for a `.ts`, a file under `.agents/skills/`, a
ledgered file and input that is not JSON. CI's ledger step (`LEDGER_BASE`) names the new law as its eighth.

## Step 2, as built

`apps/inventory/cli/src/bin.main.ts` is the app's CLI (effect/cli, run by bun): `db migrate|reset|accounts`, `auth
schema`, `dev https`, `telemetry up|down`, `build identity|report`, `parity record csv|xlsx` and `lighthouse`. Every
command reaches the app's folder and its tools through one service of its own, `App` (`cli/src/App.service.ts`): the
app may not depend on `@beep/repo-cli` ("nothing depends on tooling"), so the repository CLI's `Repo` and `Report`
are not reused. The ten scripts and the `node -e` of `db:reset` are deleted, each in the commit that moved its
callers; the `package.json` names are the same. The production identity markers are a typed module,
`src/build/ProductionIdentity.rules.ts` (its `.d.mts` deleted, the existing test passes against it). The ledger falls
from 64 places in 35 files to 37 in 21 (the app's `package.json` from 15 to 2: `grid:keys` and `two-reviewers`, step
3's), and the Promise ledger from 212 places in 53 files to 204 in 50 (`auth-schema.mjs`, `dev-accounts.mjs` and
`telemetry.mjs` gone).

Exports added: catalog-web's `./SpreadsheetXlsx` (`src/internal/spreadsheet/xlsx.ts`), `./CsvCorpus`
(`test/csvCorpus.ts`) and `./XlsxParityCases` (`test/xlsxParityCases.ts`), as `packages/foundation/ui-system/ui` exports a test file
(`./StorageTwin`). access-host already exported `./AuthOptions` and `./TestAccounts`. `boundaries:check` passes with no
new exception row.

Each port was run old against new on the unchanged tree, standard output, standard error and exit code compared:

| Command | Cases | Result |
| --- | --- | --- |
| `db migrate` | a fresh state (36 applied, `.dev.vars` written with mode 600); a second run ("up to date"); a blank secret; a `.dev.vars` with no last line break; a database made by earlier migrations (exit 1, the `db:reset` hint) | equal, but for wrangler's log file name and the state folder's name in the last case |
| `db reset` | a fresh reset | equal |
| `db accounts` | the seed written | equal but for the salted hashes and the header line, which now names the command; a new hash verified with `verifyPassword` |
| `auth schema` | nothing missing, plain and `--check` (exit 0); a planted migration dropping `verification` and a column (exit 0, and 1 with `--check`) | equal, Better Auth's WARN timestamp masked |
| `auth schema` | a migration that is not SQL; an unknown flag | differ: the script crashed with a stack, the command says "migrations/0099_plant.sql could not be applied: ..." (exit 1 both); the script ignored an unknown flag (exit 0), the command refuses it (exit 1) |
| `build report` | no filter, `index`, `zzzz` | equal |
| `build report` | `client.json` missing | differ: the script crashed with ENOENT, the command says where the file comes from (exit 1 both) |
| `build identity` | a clean `dist/` (11 files); a marker planted in `index.js` and in a chunk; two Worker builds; none | equal |
| `build identity` | `dist/` missing | differ: the script crashed with ENOENT, the command says "found 0" (exit 1 both) |
| `dev https` | no mkcert and no certificate (exit 1); a fresh certificate made by mkcert, served 200 on https://localhost:5199, stopped with SIGINT (exit 130) | equal, times, Vite's ready time and the inspector's port masked |
| `dev https` | `DEV_HTTPS_CERT` and `DEV_HTTPS_KEY` naming files that are not there | differ: the script crashed with ENOENT, the command says which file could not be read (exit 1 both) |
| `telemetry up`, `down` | Docker absent (exit 1, both commands); the stack started, answered and removed (exit 0) | equal |
| `parity record csv`, `xlsx` | every snapshot written (12 and 23 files) | equal, byte for byte; the fixtures restored after |
| `lighthouse` | `LH_PORT=4291`, mobile and desktop; `CHROME_PATH` naming no file (Lighthouse finds Chromium anyway, both exit 0) | equal lines; the Performance score and Total Blocking Time move between runs, as the script's header says. The summary, run on the script's own reports, is equal byte for byte |

Choices the laws made:

- **Vite runs under Node.** `dev https` and `lighthouse` start Vite by its `node_modules/.bin/vite` entry, as `bun run
  dev` does: under bun's runtime the Cloudflare plugin's workerd could not be reached (`ECONNREFUSED
  .../__vite_plugin_cloudflare_get_export_types__`). The commands run under bun; Vite, a tool they start, keeps its
  own shebang.
- **The corpus modules stay synchronous.** `csvCorpus` and `xlsxParityCases` take a function that reads a file. The
  CLI may not import `node:fs`, so `parity record` reads every file of the fixture folders first, with Effect's
  `FileSystem`, and hands the modules a lookup; the readers and their tests did not change.
- **`two-reviewers.mjs` changed by one line.** It spawned `scripts/migrate-local.mjs`; it now spawns `bun
  cli/src/bin.main.ts db migrate` with the same folder and environment. Leaving it would have broken step 3's script
  the moment `migrate-local.mjs` was deleted.
- **The CLI's tests are the app's fast tests** (`cli/test/**/*.test.ts` in `vitest.config.ts`): `db migrate`'s
  decision of what to apply (a stand-in wrangler), `auth schema` on planted migrations, `build identity` on a planted
  `dist/`, `build report` on a small visualizer file, and `dev https`'s words and certificate. One records a bug the
  script had and the port kept: `BETTER_AUTH_SECRET=` with a line after it reads as a secret with a value.
- **The stylesheet's walk is an Effect, and `vite.config.ts` a Promise entry point** (Benjamin's decision,
  2026-11-29). `reachable-sources.mjs` and its `.d.mts` became `src/build/ReachableSources.service.ts`, a service over
  Effect's `FileSystem` (with main's pattern exports, `"./fixtures/*"`, ported); `vite.config.ts`'s `transform` runs it
  as a Promise at the hook's edge, the row `"apps/inventory/vite.config.ts": "Vite's plugin hooks, which it calls and
  awaits"` in `promiseEntryPoints`. A walk that cannot follow an import fails with `SourcesUnreachable`, which the hook
  turns into Rollup's `this.error`. `scripts/tsconfig.json` no longer names a file in `files`.
  `test/server/ReachableSources.test.ts` runs the service: main's two cases (a pattern export, a specifier not
  exported) and a local file that is not there.
- **`Status` in `Scratch.task.ts` keeps its `export`.** After the merge of main the audit no longer reports it
  (`dead code 0`), so nothing was changed there.
- **The xlsx parity test imports the reader by its export** (`@inventory/catalog-web/SpreadsheetXlsx`, IM-4): the
  import law reads a file this branch touched (its header names the command), and asked for it.

The walk was run old (the `.mjs` as main last had it, recovered from git) against new, on this tree after each merge
of main:

| Case | Old | New |
| --- | --- | --- |
| The real entry, `web.main.tsx` with the four screen packages and the grid's page left out | 228 files (231 after #202) | the same files, in the same order |
| The gallery's `JobsReview.screen.tsx`, `@inventory/review`'s `"./fixtures/*"` | 108 files (109 after #202) | the same |
| `@inventory/review` pointed at `packages/foundation/ui-system/ui` | `"@inventory/review/ReviewRegion" is not an export of @inventory/review` | the same words |
| A local file that is not there | `a.tsx imports "./missing", which was not found` | the same words |
| A package specifier its package does not export | `"@inventory/ui/NotAnExport" is not an export of @inventory/ui` | the same words |

The built stylesheet is the same file before and after: `dist/client/assets/index-BEYTYBD8.css`, 126,103 bytes, byte
for byte equal (`cmp`), built with the `.mjs` and with the service, on the tree before and after the merge of #202.
A planted import only the walk reads (`// import "./planted-missing"` in `web.main.tsx`) stopped `vite build` with
exit 1 and `[plugin inventory:used-sources] .../src/web/index.css`, `web.main.tsx imports "./planted-missing", which
was not found`; the plant was removed.

Step 2's commits carry Opus's co-author line (`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`); the merges
of main are git's own.

## Step 3, as built

The app's CLI has a `journey` group: `journey grid-keys` and `journey two-reviewers [--expect chosen|former]`
(`cli/src/commands/Journey/`). Pure parts are rules files (`GridKeys.rules.ts`: the cases, the pauses, every line it
prints; `TwoReviewers.rules.ts`: the five-row draft, `judge`, what each expectation wants, every line;
`Journey.rules.ts`: where a browser is looked for, Vite's words without colour). What both stand on is one service,
`Journey` (`Journey.service.ts`): the browser (CHROME_PATH or the usual places), a free port (Effect's socket server
on port 0, no `node:net`), this checkout's dev server, ready once it says it serves the port, and Chromium launched
through playwright-core. Their failures are tagged errors (`Journey.errors.ts`), and each journey words them as its
script did. The App service gained `running` (a tool left running, its words as a stream, started in a process
group of its own, so Vite and its workerd stop together when the scope closes) and `exists`. The `package.json` lines
keep their names (`grid:keys`, `two-reviewers`; `pregrid:keys` stays), so CI's two jobs are unchanged but for the
comment that named the file. `apps/inventory/scripts/` is deleted whole with its `tsconfig.json`, and its references:
the app's solution file, fallow's `supportEntry` and `typeAware` project, the two code comments, `docs/architecture.md`,
`docs/commands.md` (a row for `two-reviewers`), `docs/sync-commands.md`. `beep check profile` names packages, not
paths, so nothing there named the folder.

**playwright-core runs under bun.** Version 1.65.1, under bun 1.4.4, launched Chrome 158 headless, typed into pages
and uploaded a file; both journeys ran whole under bun. Vite itself is still started by its `node_modules/.bin`
entry, as in step 2.

The ledger falls from 37 places in 21 files to 31 in 16 (the four files of the folder, and the app's `package.json`
from 2 to none). The Promise ledger falls from 204 places in 50 files to 181 in 49 (`grid-keys.mjs`'s 23); the dual
ledger loses the lines of the scripts that are gone, two of them deleted in step 2 and left behind.

Old against new, on the same tree, with `CHROME_PATH=/usr/bin/google-chrome-stable` (Chrome 158.0.8127.88); the
script under node, the command under bun; standard output, standard error and the exit code compared, the port masked:

| Run | Result |
| --- | --- |
| `grid:keys` | equal: 96 `ok` lines and `grid:keys OK  every editor stored what was typed (96 cases)`, exit 0 (the old run also printed `pregrid:keys`'s migration lines) |
| `grid:keys` with one wanted value planted wrong (r1's text, `"57"`, in both) | equal: the 4 `FAIL` lines, the 4 reasons on standard error, `grid:keys FAIL  4 wrong`, exit 1; the plants removed |
| `grid:keys`, `CHROME_PATH=/nope` | equal: `no browser at /nope: set CHROME_PATH to Chromium or Chrome. Nothing was typed.`, exit 1 |
| `two-reviewers -- --expect former` | equal, byte for byte, exit 0 |
| `two-reviewers` (`--expect chosen`, the failing control) | standard error equal (the 6 differences and `two-reviewers FAIL  6 differ from the chosen behaviour`), exit 1 both; standard output differs only by the old run's last two lines, Effect's own error report with a stack, which the CLI does not print |
| `two-reviewers`, `CHROME_PATH=/nope` | standard error equal (`two-reviewers FAIL  no browser at /nope: set CHROME_PATH. Nothing was run.`), exit 1 both; the old run's error report is gone, as above |
| `two-reviewers --expect bogus` | differ: the script said `--expect is chosen or former, not bogus`; the command's typed flag prints its help and `Invalid value for flag --expect: "bogus". Expected: "chosen" \| "former"`. Exit 1 both |

Choices the laws made:

- **No helper around `Effect.tryPromise`.** A helper would have to name the Promise's type, which the promises law
  refuses; each call to the browser is its own `Effect.tryPromise` with the journey's `catch`.
- **What a page throws is kept in a `MutableRef`.** Playwright's events call back outside any Effect, in the order
  they happen, and the typing's own failures go in the same list, so the order on standard error is the script's.
- **Each journey keeps its own words for a failure.** `grid:keys` says an error's message, `two-reviewers` the error
  as `Formatter.format` writes it (`Error: ...`), as the scripts did; a step's failure carries what was thrown whole
  (`StepThrew`) to the journey that words it.
- **Fallow's six warnings on step 2 are fixed**: the App service's three spawns share one helper; `build identity`
  and `dev https` ask `App.exists`; `dev https`'s `made` reads both files of the pair in one pass; Lighthouse's
  `onSome` became two small functions; the tests' `built` reads as a pipe.

## Step 4, as built

The repository's CLI has a `hook` group with the five hooks: `hook bash` (before a Bash call), `hook defaults`,
`hook shapes`, `hook idioms` (after an edit, each running its laws on the one file edited and refusing with exit 2 and
the laws' words on standard error) and `hook schema-idiom` (after an edit, advising only). `.claude/settings.json`
calls each as `bun "$CLAUDE_PROJECT_DIR"/packages/tooling/tool/cli/src/bin.main.ts hook <name>`, with mise's shims put
first on `PATH`. `.claude/hooks/` is deleted, and with it `SchemaIdiomsHook.main.ts`, the one `.ts` a script ran
directly. `bin.main.ts` loads only the `hook` group when its first word is `hook`, so a hook does not pay for the
other commands. What the shell did is now code: the checkout a file belongs to (`Hook.task.ts`), the endings each
hook reads and the cheap test of a Bash payload (`Hook.rules.ts`), POSIX `cksum` for the schema-idiom state file's
name (`posixCksum`), and the payloads' schemas (`Hook.schema.ts`). `python3` no longer reads a payload.

The ledger falls by the five files of the folder: with step 3's it holds 26 places in 11 files.

Two things a hook now does differently:

- **A hook that fails says nothing and exits 0.** The scripts exited 2 with the error when a law crashed or a
  checkout could not be read; a broken hook could stop every edit. A law's refusal is unchanged.
- **A file in another checkout is judged by that checkout's own program**, started as `bun <its bin.main.ts> hook
  <name>`. A checkout cut before this step has no such command, so an edit there from a session elsewhere gets no
  refusal until it catches up with `main`.

Old against new, each fed the same payload on the same tree; standard error and the exit code were equal for: an
edit that passes, an edit each law refuses, a file of an ending no law reads, a file that is gone, a payload that is
not JSON, `gh pr create`, `gh pr edit --body`, the refused pushes, a Bash call that names neither, and the
schema-idiom hook's hint, its silence the second time, and its refusal to follow a state file that is a symlink.
After the merge with `main` the commands alone were fed again (the scripts being gone): `gh pr create` and a force
push refused with exit 2, `ls` and a bad payload silent with exit 0; `hook defaults`, `hook shapes` and `hook idioms`
each refused a planted file with its law's own words and exit 2, and each was silent on a `.md` file and on a bad
payload.

**Speed.** The script's shell filter let most Bash calls through without starting bun; `hook bash` starts bun on
every one. That costs about 160 ms of processor time a call, measured over repeated runs; the limit set for it was
300 ms. Wall-clock times varied too much with the machine's load to be worth a number. The four hooks after an edit
started bun before and still do, once each.

## Step 5, as built

The ontology has a CLI of its own, `packages/ontology/src/bin.main.ts`, with two commands: `write`
(`commands/Write.command.ts`) and `reason` (`commands/Reason.command.ts`). The package's `reason` line is
`bun src/bin.main.ts reason` and the root's `ontology:write` is `bun packages/ontology/src/bin.main.ts write`, so the
turbo task `reason`, CI's job and `bun run check:full` are unchanged. The machine gate 9 runs on (the Javas, the jar
and its fetch, ROBOT in a temporary folder) moved whole from the script to `ReasonMachine.service.ts`; what a run must
come to stays in `Reason.service.ts`. A gate that failed has printed its lines and fails with `GateFailed`
(in `Reason.service.ts`); `Ending.rules.ts` prints anything else whole, once, as the repository CLI's does.
`packages/ontology/scripts/` is deleted, and `@effect/platform-bun` is now a dependency of the package, since `src`
imports it.

**The kind registry holds two more endings for the ontology**: `.command.ts` and `.main.ts`
(`Laws/Kinds.schema.ts`), which only a tool and an app held. The SPEC names `packages/ontology/src/bin.main.ts` and
the standard a `*.command.ts` for each command, and `block-files` refused both there. The machine is a `.service.ts`
and the error sits in `Reason.service.ts`, so no other ending was added.

The ledger loses the two files and two lines (`packages/ontology/package.json`, and one of the root's four).

Old against new, on the same tree, standard output, standard error and the exit code compared:

| Run | Result |
| --- | --- |
| `bun run ontology:write` | equal: the three `wrote ...` lines, exit 0, and no generated file changed |
| `bun run reason` (Java 17.0.21, ROBOT v1.9.11 in the cache) | equal: `reason OK  gate 9, the reasoner:` and every run's line, exit 0 |
| `reason` with neither `HOME` nor `XDG_CACHE_HOME` | equal: `reason FAIL  gate 9, the reasoner stopped:` and the config error, exit 1 |
## Step 6, as built

The repository's CLI has a `ci` group (`packages/tooling/tool/cli/src/commands/Ci/`): the schemas
(`Ci.schema.ts`), the pure decisions (`Ci.rules.ts`), two services (`Runner`, which appends to `GITHUB_OUTPUT`,
`GITHUB_ENV` and `GITHUB_STEP_SUMMARY` or prints the lines on standard output where one is unset; `CiGitHub`, the six
`gh` calls the steps make), the programs (`Ci.task.ts`) and the commands (`Ci.command.ts`), registered in
`Root.command.ts`. `gh` itself is started by `src/Gh.task.ts`, which `pr`'s GitHub service now uses too: fallow's
audit found the two copies. Each of the 16 places is now one line, `run: bun run beep ci <step> ...`, with the `env:` it had:

- **`ci ledger-base`** (ci.yml, `rest`): the base the bans' ledgers are compared with on a push. The step moved
  from before the setup to after `bun install`, since it needs bun; its output is still read only by "The bans'
  ledgers against the last passing push".
- **`ci shared-cache`** (ci.yml, `rest`, `web`, `slow`, `model`): the four lines of turbo's shared cache, or the
  sentence that there is none.
- **`ci robot-pin`** (ci.yml, `reason`): reads `robot.lock.json` with a schema of its own (not `@inventory/ontology`'s)
  and keeps the `^[A-Za-z0-9.]+$` check on `release`, `sha256` and `javaMajor`.
- **`ci main-head <commit>`** (deploy.yml, `staging`) and **`ci release-head <branch> <tag> <commit>`**
  (`production`): the two deploy guards. Node, bun and the install now come first in both jobs and always run, a
  comment in the workflow says what that costs: an install on a run that deploys nothing.
- **`ci security <base> [<pr>]`** (fallow.yml, `audit`): fallow's JSON rendered by `securityMarkdown`, a pure rule
  that ports the jq program, then the summary and the sticky comment (edited when one starts with the marker, else
  added).
- **`ci nightly-failed <sentence>`** (proofs-nightly.yml, five jobs): replaces `actions/github-script`. It goes
  through `gh api` with `GH_TOKEN: ${{ github.token }}`, builds the run's address from `GITHUB_SERVER_URL`,
  `GITHUB_REPOSITORY` and `GITHUB_RUN_ID`, and keeps each job's sentence word for word. The two sentences that
  hold ": " are a one-line `run: |` block, since YAML does not take them as a plain value.

**The badge stays glue.** fallow.yml's "Write it to the badges branch" is five lines of git (`git init`, `cp`, and
three `git -C "$RUNNER_TEMP/badges"` lines, the commit on one), which the law allows: a command would only wrap five
calls to git and hand them a token.

The ledger loses its four workflow lines (ci.yml 7, deploy.yml 2, fallow.yml 2, proofs-nightly.yml 5): it holds 10
places in 7 files. `test/Ci.test.ts` runs every command against stand-ins for GitHub and real temporary git
repositories (the ledger base with an ancestor, a candidate off HEAD's history so its merge base is taken, no
candidate holding the ledgers, and main's `BEFORE` as the second candidate; the two deploy guards on the cases
`DeployWorkflow.test.ts` ran the shell on, which that file no longer runs); `test/Ci.property.test.ts` generates
from each schema and holds the ledger base's rule.

**Old against new.** Each shell step ran under `bash -e` and each command ran on the same tree, with the same
variables and fake runner files; stdout, stderr, the exit code and what each wrote to `GITHUB_OUTPUT` and
`GITHUB_ENV` were compared.

| Command | Cases | Result |
| --- | --- | --- |
| `shared-cache` | all set; `TEAM` empty; `TOKEN` unset | equal |
| `robot-pin` | the real pin | equal |
| `robot-pin` | a sha with a space; a release `../x` | exit 1 both; node printed a stack, the command one sentence |
| `robot-pin` | `sha256` missing | differs: node wrote `sha256=undefined` and passed, the command exits 1 with "no plain sha256" |
| `main-head` | at main; moved on; a decoy branch, both ways; origin unreachable; no main on origin | equal |
| `release-head` | still the head; no such tag; no such branch; replaced; later; tag moved; decoy branch; decoy tag; later with decoys; decoy tag at the head; unreachable | equal |
| `ledger-base` | ancestor; merge base; no candidate; main's `BEFORE` second; a release branch; no passing run; not fetched, and all zeros | equal |
| `ledger-base` | `gh` fails; `gh` absent | stdout, output and exit equal; stderr worded otherwise (the command names the step and gh's exit) |
| `security` (the rule) | no findings; a pipe, a newline, `\r` and a backslash before a pipe in evidence; the key missing; `null`; real fallow output (14 findings, 4,086 bytes) | equal byte for byte with jq |
| `security` (the command) | real `fallow security` since `HEAD~40` | the summary equal byte for byte with jq's |

What differs from the shell:

- `bun run beep` prints `$ bun run …bin.main.ts -- ci <step>` on standard error before each command: one line more
  in the log.
- On a workstation, with `GITHUB_ENV` unset, the shared cache's token prints as `<redacted>`.
- `security`: output from fallow that is not its JSON (or no output) fails the step with a sentence; jq printed
  nothing for an empty report, and the shell then wrote an empty summary and comment.
- `security` lists the comments with `gh api --paginate --slurp` (gh 2.48 or later) and sends each body as a JSON
  document on standard input, where the shell used `-F body=@file`.
- `robot-pin`: a value that is neither a string nor a number fails the decode, where node stringified it.
- `nightly-failed` needs bun and `bun install`, which every nightly job has before its work; `github-script` did not.
  A job whose install failed can no longer open the issue.
- The deploy jobs install before the guard, so a run that deploys nothing, or a production run the guard refuses,
  spends an install with the job's secrets in its environment, as the deploy steps after it always did.

## Step 7, as built

Three ports, one commit or two each on branch `commands-only/python`.

- **`beep mutants patches [--only <keys>] [--list]`** replaces `packages/patches/mutants/run.py`
  (`commands/Mutants/PatchMutants.*`), run by the package's `mutants` line. The script and its ledger line are gone.
- **`dev:alchemy`** names the library's own binary (`alchemy dev <stack>`), not `node` on its file. Under `bun run`
  the binary's `#!/usr/bin/env node` finds the same Node.
- **`beep vendor alchemy check [--install]`** and **`beep vendor alchemy repin <commit> [--no-full-check]`**
  (`commands/Alchemy/`): the pin's check, the install that is refused the registry, and the move. They stand on three
  new services: `AlchemyRegistry` (effect/http's client; three tries on a 500, 502, 503, 504 or no answer),
  `RefusingProxy` (Bun's sockets through `effect/socket`, no `node:net`) and `Deflate`. The root's `alchemy:check`
  and `alchemy:repin` run the commands, and `vendor/alchemy/repin.py` is deleted with its ledger line, once the move
  wrote the same bytes as the script (below).

The ledger falls by both scripts and all three of the root's `package.json` lines. What it holds is the workflows'
places, step 6's, which leave it when that step's merge of `main` comes in.

**The bytes.** The tar writer is Python's `tarfile` byte for byte (ustar, a pax header for a long name, the record
padding): a test holds it to the SHA-256 Python 3.15 gave for the same two members. For the 449ba5c pin, every one of
the 17 rewritten packages came out with the same tar as `repin.py`'s and the same manifest edit, and the 2 packages
with nothing to rewrite kept the registry's bytes. The gzip around it was where the port first stopped being exact.
Python's `GzipFile` frames zlib's deflate at level 6. The bytes were compared in an experiment, deflating each
package's tar:

| Deflate | The 17 `.tgz` files |
| --- | --- |
| pako 2.1.0, `deflateRaw` level 6, memLevel 8, windowBits 15, in the gzip frame Python writes | equal to `repin.py`'s, byte for byte |
| `CompressionStream("deflate-raw")` (what the command first shipped) | all 17 differ, each larger, by up to 2.8 %; the tar inside each is equal |
| Bun's zlib, fflate, the system's zlib-ng | differ |

A new dependency is Benjamin's, and he chose pako
(`explorations/ideal-architecture/decisions/2026-11-29-commands-only-repin-deflates-with-pako.md`). pako 2.1.0 is an
exact-pinned dependency of `packages/tooling/tool/cli` and `@types/pako` 2.0.4 a dev dependency (asked for as a dev
dependency, pako moved to `dependencies` because `boundaries:check` refuses a package `src` imports that is declared
for tests only). `Deflate` runs pako's `deflateRaw` with those settings and its `ungzip` for the registry's files, so
the service holds no Promise. A test holds the deflate, in its frame, to the SHA-256 Python 3.15's
`GzipFile(mtime=0, filename="")` gave 2,000 lines of text (10,215 bytes), and reads it back.

Old against new, on the same tree; standard output, standard error and the exit code compared:

| Run | Result |
| --- | --- |
| `mutants patches --list`, `--only nope`, the full run (47 of 47 held), planted not-applied, not-code and let-through mutants, a baseline that fails and one that does not load | equal; `--list` and `--only nope` again after the `_tag` fix |
| `mutants patches` with an unknown flag | differ: argparse exited 2, the command exits 1 with its help |
| `dev:alchemy`, started, first 76 lines, stopped with SIGINT | equal with times masked: the plan, both Workers ready on 1337 and 1338, the same process tree, exit 130 both |
| `alchemy:check` on the present pin | equal, exit 0 |
| `alchemy:check` in a `cp -r` copy with each of 14 planted faults (a stray file, a missing one, changed bytes, an override with a quote, an override gone, a stray override, a patch for another file, a workspace's version, `bun.lock` naming the registry, naming another file, a wrong hash, the README's part, its marks, and all ten together) | equal, exit 1 each |
| `alchemy:check -- --install` | equal but for the temporary folder's names, bun's timings and the count of connections to `registry.npmjs.org` (63 old, 64 new), exit 0 both |
| `vendor alchemy repin nothex --no-full-check` | equal sentence, exit 1 both |
| `repin 449ba5c --no-full-check`, the command with pako's deflate swapped in (a scratch entry outside the tree) | steps 1 to 9 passed, exit 0; `git status` empty afterwards: no file changed, `pinnedOn` the same day. Standard error equal to `repin.py`'s, run the same way, but for bun's one "slow filesystem" warning in the old run and the `registry.npmjs.org` count; standard output (bun's own lines) equal but for temporary names and timings |
| `repin 449ba5c --no-full-check`, the command on `CompressionStream` | steps 1 to 9 passed, exit 0; the 17 rewritten `.tgz` files, `sources.json` (their `bytes` and `sha256`), the README's sizes and `bun.lock`'s hashes changed, which is the gzip above. Put back with `git checkout HEAD -- bun.lock vendor/alchemy && bun install`, and `alchemy:check` passed again |
| `repin 449ba5c --no-full-check`, the command as shipped, on pako | steps 1 to 9 passed, exit 0; `git status` empty afterwards: nothing in `vendor/alchemy`, `sources.json`, the README or `bun.lock` changed. Standard error equal to `repin.py`'s but for bun's "slow filesystem" warning in the old run (the `registry.npmjs.org` count was 63 both times); standard output equal but for temporary names, timings and the two packages pako added to the install (545 and 536 against 543 and 534) |
| `bun run alchemy:repin -- 449ba5c --no-full-check`, the root's line, after `repin.py` was deleted | the same: exit 0 and `git status` empty |

Behaviour that differs from `repin.py`:

- **Errors of the command line** are effect/cli's: an unknown flag or a missing commit prints the help and exits 1;
  argparse exited 2.
- **An HTTP answer's words** come from the standard table of reason phrases, where `urllib` used the server's. They
  read the same for the codes the registry gives.
- **A timeout** covers a whole request (60 s for the commit's address, 300 s for a download), where `urllib`'s covers
  each read of the socket.
- **The tar reader takes regular files only.** A member of another type stops the move with its name and type, where
  `tarfile` would have read it. No package of the library has one.
- **The proxy settings for the install** set `NO_PROXY` and `ALL_PROXY` (both cases) to empty, where the script
  removed them from the environment. bun reads an empty one as not set.
- **gzip is read by pako**, where the script used Python's `gzip`. A file that is not gzip stops the move with pako's
  words after `<address>: not gzip:`; the registry's 19 files read back to the same archives.
- **`repr`** is written out for text, `None`, `True` and `False`, which are all the check prints.
- **`alchemy:check` takes about a second**, where the script took 0.4 s: bun starts the whole CLI. The turbo comment
  says so.

Choices made along the way:

- **The step-10 line, `inTerminal`, and the install are the script's**: the same commands with the terminal's
  standard streams, so `bun install` and `check:full` print as they did.
- **`bun run tags:check` refused three places of the first port**, a `switch` over a finding's `_tag`, `_tag ===
  "Stopped"` and findings built with a `_tag` key. They became `PatchMutantsFinding.match`,
  `Vitest.Answer.guards.Stopped` and the cases' `make` in a commit of their own.
- **Fallow's findings on the branch are fixed**: an unused export (`patchMutantsDepth`), and three functions over the
  complexity limits, split into `fetchOne`, `headerRead`, `wentBack` and `fullChecked`. Both pako runs above came
  after the split; the run on `CompressionStream` came before it.

## Step 8, as built

Branch `commands-only/close`, cut from step 7's head (`bb057511`, which pull request 310 brought into `main`).

- **The law reads no ledger** (`60806223`). `Scripts.check.ts` no longer reads `ledgers/scripts.json`: the finding
  lost its `Standing` and `Ledger` cases, `laws scripts` refuses every place outside the two exceptions, and the
  `Write` hook no longer lets a file through because a ledger names it. Its sentences no longer mention a ledger line.
  It is now written as `laws conflict-markers` is: the files git lists, the places, a refusal or a clean line. The
  tests that held the ledger became two: a ledger left behind (at the root and in a package) lets nothing through,
  and a new file is refused at its first place; the hook refuses a file such a ledger names. CI's step "The bans'
  ledgers against the last passing push" no longer runs `//#scripts:check` (there is nothing to compare; "The root
  laws" step before it still runs the law), and its comment counts eight laws. `beep ci ledger-base` names no ledger:
  it reads which ledgers HEAD holds (`ledgerNames`), so it changed not at all; its test's stand-in ledger is now
  `waits.json`. `beep laws lower` never read this ledger. The three check lines of the root `package.json` are
  unchanged.
- **The documents name commands** (`c28868d5`). `CLAUDE.md`'s "Commands only" bullet and the standard say the law
  has no ledger and refuses every place; `docs/commands.md` names the Bash hook as `bun run beep hook bash`;
  `no-try.md`'s example output names no deleted script; the ontology skills' shared profile and the ERP brief name
  the `reason` command. The Alchemy and patch-mutants commands' headers say "the Python script it replaced". Left as
  written, being history or not this repository's own: frozen `DECISIONS.md` files, dated decisions, research,
  other goals' "as built" sections and inventories, the `> Here:` lines of the copied `ontology-validator` and
  `ontology-architect` `SKILL.md` files (which still name `packages/ontology/scripts/reason.ts`; the shared profile,
  which wins over skill text, is corrected), and `schema-first-development`'s `pattern-catalog.md`, copied from
  beep-effect, which names beep-effect's `.claude/hooks/schema-idiom.sh`. `goals/promise-ledger/PLAN.md` row 7 (the
  app's scripts, taken off as this goal ported them) still reads `todo`; that is its own goal's to mark.

Checked on this branch, 2026-11-29:

| Run | What it printed |
| --- | --- |
| `rg 'scripts/[a-z-]+\.(mjs\|sh)' docs CLAUDE.md .claude/agents` | nothing (exit 1) |
| `git ls-files \| rg '\.(mjs\|sh\|py)$'` | 14 files, every one under `.agents/skills/` |
| `bun run scripts:check` | `scripts:check OK  every runnable thing is a command: ... (.agents/skills/, apps/inventory/public/theme-init.js are excepted)` |
| a planted `apps/inventory/tools/x.mjs` | `scripts:check FAIL`, the file and what to write instead, exit 1; removed |
| `laws scripts-hook` fed a `Write` of `packages/kernel/run.sh`, then of `packages/kernel/src/a.ts` | the refusal on standard error, exit 2; nothing, exit 0 |
| a `Write` of `packages/kernel/probe.mjs` in this Claude Code session | refused by the hook before the file existed: `scripts:check  packages/kernel/probe.mjs would be a script file: write a command: ...`. The session's project is the primary clone, so the words were `main`'s, which still end "or ledger line" |
| `bun run build` | `tsc -b`, both Vite builds, `Production identity check OK: no header identity in 11 Worker files; sign-in is the only way in.`, 2 of 2 tasks, exit 0 |
| `bun run db:reset` | `Local database: applied 78 migration(s).`, `test accounts ready`, `wrote a development BETTER_AUTH_SECRET into .dev.vars`, exit 0 |
| `bun run dev -- --port 5176 --strictPort` | `db migrate` (`Local database: up to date.`), then `VITE v8.4.0 ready`, `Local: http://localhost:5176/`; `GET /` answered 200 with the app's page; stopped |
| `bun run check:full` (load 100 to 176) | `Tasks: 159 successful, 161 total`, exit 1, below |

`bun run check:full` failed two tasks:

- `@beep/repo-cli#test`: eleven tests stopped at the 30 s limit (Assertions, Diagnostics, Ending, Hook, OxlintReport,
  PrHook, Promises, PushHook, Release, SchemaIdiomsCommand, Shapes). The eleven files run alone, at a load of 147:
  208 of 208 passed.
- `@inventory/catalog-domain#verify`: `Catalog.verify.test.ts:195`, `expected 149 to be 148`. Not this branch's:
  it changes nothing under `packages/catalog`. Its base holds a lock of 149 proved rules and a test that says 148;
  `main` fixed the test in `2e7b4816` ("fix(catalog): verify the added sealed history rule"), after step 7's head.

## What was not checked

- Step 6: nothing ran on a GitHub runner. The commands were run on this workstation against fake runner files,
  temporary git repositories and stand-ins for `gh`; no real GitHub API write was made (the comment, the issue).
- Step 6: deploy.yml's staging and production jobs and proofs-nightly.yml cannot be run from here; their steps are
  held by `DeployWorkflow.test.ts` (as text) and `Ci.test.ts` (run), not by a run.
- Step 6: `gh api --paginate --slurp` on a pull request with more than one page of comments, and the runner's `gh`
  version, were not checked.
- Step 6: the badge's push was not run. Its first four lines were, in a scratch folder: one commit on `badges`,
  holding `health.svg` alone, by `github-actions[bot]`, with the message's seven-character sha.
- Step 6: how long the install now costs the staging and production jobs on a run that deploys nothing was not
  measured.
- Step 7: step 10 of a move (`check:full -- --force`) was not run, by the brief; nor a move to another commit.
- Step 7: a move that fails between steps 1 and 9, and so puts the files back, was not provoked live; the failure
  branch was split after the shipped command's run. The registry's retries, its 404 and a failure that stays are held
  by `AlchemyRegistry.test.ts` with a stand-in client, not a live registry.
- Step 7: the proxy refusing `pkg.alchemy.run` is held by a unit test (a 403 to a `CONNECT` to the registry and to plain
  HTTP, a tunnel to an echo server). In the live installs nothing asked for the registry, so nothing was refused.
- Step 7: the deflate is proved equal to Python's for the 17 files of 449ba5c and the test's 2,000 lines, not for every
  input: a move to another commit was not run. pako and zlib 1.x are the same algorithm at the same settings, which is
  why they agree, but no other commit's files were compared.

- Step 4: no hook was seen firing in a live Claude Code session: a session reads `.claude/settings.json` of the
  checkout it started in, and none was started in this branch's. Each was fed payloads by hand.
- Step 4: the comparison of the scripts with the commands was run before the merge with `main`, by the sub-agent
  that built the step; after the merge only the commands could be run.
- Step 5: a refusal of gate 9 itself (no Java 17, a jar that does not hash to the pin, a run that comes to the wrong
  answer) was not provoked through the command; those paths are `Reason.service.ts`'s, which its tests cover with a
  machine of their own, and the command words them with the script's own lines. A failure of `write` is now printed
  by `Ending.rules.ts` (the cause, pretty) where the script left it to the runtime's report; that was not provoked.
- Step 5: the old script's fetch of the jar into an empty cache was run once and passed; the command's was not.

- The hook refusing inside a live Claude Code session: it was fed payloads by hand. Until this is on `main`, a
  session in the primary clone runs `main`'s CLI, which has no such command; that exits 1 and the write goes ahead.

- Whether `beep hook` starts fast enough to sit on every edit: the five hooks already start bun once each.
- Step 2: the walk under `bun run dev`: the plugin is `apply: "build"`, so development never runs it.
- Step 2: `telemetry up` when the stack never answers (the two-minute limit) was not provoked; `lighthouse` whose
  preview cannot start was not run (by their code, the script and the command both wait for ever for its page); `db migrate`
  under `pregrid:keys` and `two-reviewers.mjs`'s changed line were not run, since step 3 owns those journeys (step 3
  ran both: see its table).
- Step 3: the journeys on CI's runner (Ubuntu, `/usr/bin/google-chrome`); only on this workstation. A dev server that
  stops before it serves, or never says its port, was not provoked, nor a page that throws or logs an error.

## Closing note

The goal ported every script the repository ran: the app's thirteen to its own CLI (`apps/inventory/cli`), the five
agent hooks to `beep hook`, the ontology's two to its own `bin.main.ts`, the workflows' sixteen places to `beep ci`,
and the two Python files to `beep mutants patches` and `beep vendor alchemy`. Each was run old against new before its
script was deleted (steps 2 to 7). The ledger fell from 64 places in 35 files to none and is deleted; the law reads
none, and the edit hook refuses a new script file as it is written. What is left of a script is the two exceptions
Benjamin chose: the vendored skills and `theme-init.js`.

The acceptance, line by line:

| Line | State | Evidence |
| --- | --- | --- |
| `scripts:check` in the three check lines, refusing a planted `.mjs`, `node -e` line and 6-line `run:` | met | the root `package.json`; `test/Scripts.test.ts`; `bun run --cwd packages/tooling/tool/cli test` passed in this step's `check:changed` (1,538 tests) |
| The edit hook refuses a new script file and names the command file: seen in a session, and in its test | met | `Scripts.test.ts` ("refuses a new .mjs file before it exists"); seen in this session (step 8's table) |
| Each row ported, proof in the plan, script deleted, ledger line gone | met | steps 2 to 7, as built; the ledger deleted |
| Each ported command has a `Command.runWith` test through `TestConsole` of each failure its proof compared | met, gap recorded (Benjamin, 2026-11-30) | `ci` (`Ci.test.ts`), `mutants patches` (`PatchMutants.test.ts`) and `vendor alchemy` (`AlchemyCommand.test.ts`) had one; pull request 357 adds the rest (below). The cases no test holds are listed below with what holds them instead |
| The three folders gone; no `.mjs`, `.sh` or `.py` outside the exceptions | met | step 8's table |
| The ledger empty and deleted; the law reads no ledger | met | step 8, `60806223` |
| `dev`, `build`, `db:reset`, `grid:keys`, `two-reviewers` run as before | met | `grid:keys` and `two-reviewers`: step 3's table; `db reset`: step 2's and step 8's; `build` and `dev`: step 8's |
| `bun run check:full` passes; CI passes on each wave's pull request | closed, noted as it happened (Benjamin, 2026-11-30) | `check:full` here: 159 of 161, the two failures above (timeouts that pass alone, and the verify count `main` fixed). Two waves merged red, each fixed on `main` after (below); 160, 211, 246, 253 and 294 show no failed check. The goal is done once 342, 357 and step 8's pull request pass CI and are in `main` |
| The documents name commands; the probe finds nothing | met | step 8's table |
| This plan says what was done, checked and not | met | this note, and "What was not checked" |

**The command tests (pull request 357).** A `Command.runWith` test, read through `TestConsole`, for every ported
command that had none: `HookCommand.test.ts` (`hook bash`, `shapes`, `defaults`, `idioms`, `schema-idiom`), the
ontology's `Commands.test.ts` (`write`, and `reason` stopped), and the app CLI's `db migrate`, `reset` and `accounts`,
`auth schema`, `build identity` and `report`, `dev https`, `telemetry up` and `down`, `parity record csv` and `xlsx`,
`lighthouse`, and `journey grid-keys` and `two-reviewers`. In no test, by Benjamin's choice (no stand-in browser, no
slow tests):

- `journey grid-keys`' 96 `ok` lines and its 4 planted wrong values, and `journey two-reviewers` passing and failing
  with 6 differences: they need Chromium and a dev server. CI runs `grid:keys` in "Slow tests and the data grid" and
  `two-reviewers -- --expect former` in "Two reviewers on one draft"; neither job plants a failure, which only step
  3's runs did.
- `reason` passing: it needs Java 17 and ROBOT. Its task in `bun run check:full` and CI's "The reasoner on the
  vocabulary" run it.
- `hook defaults` and `hook idioms` refusing a file of this checkout in-process: held by relaying another checkout's
  program.
- Lighthouse's real scores, `dev https` answering, and a telemetry stack that never answers.

**The two waves that merged red.**

- Pull request 236 (step 3) merged at 23:26Z on 2026-11-29 while its run went on; "Check, test and build" then failed
  `dual:check` on `packages/review/test/HeldFile.test.ts:30`, a file the pull request did not touch. `8da48257`
  ("give the held-file test's row helper one options value"), in pull request 243, put `main` back to green.
- Pull request 310 (step 7) merged at 05:25Z on 2026-11-30 on Benjamin's admin bypass, before its checks ended. At
  05:45Z they failed on `PatchMutants.test.ts`: CI's Node 22 passes `node --check` on a broken ES-module `.js` whose
  package has no `package.json`, where a workstation's `PATH` puts bun's Node 26 first. Pull request 342 (`52ad276`)
  gives the fixture a `package.json`. The same run's "The search of the model" failed from another pull request; `main`
  fixed it in `2e7b4816`.

Not checked at the close: CI on this branch (it is not pushed); `grid:keys` and `two-reviewers` again (step 3's runs
stand); the hook's new words in a session (a session here runs `main`'s CLI until this merges); pull request 357's
tests, which were written in another lane and are not in this branch.

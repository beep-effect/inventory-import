---
type: Goal
title: "commands-only"
description: Every script we write (the app's 13, the 5 agent hooks, 2 Python files, the ontology's 2, and the inline script of the workflows) becomes a typed effect/cli command on the CLI that owns it, with a law, a ledger that only shrinks and an edit hook keeping a new one out.
status: done
from: explorations/ideal-architecture
---

# `commands-only`

Outside the nine steps of [the ideal-architecture exploration](../../explorations/ideal-architecture/README.md), as
[`tooling-cli`](../tooling-cli/SPEC.md) was, and its sequel: that goal ported the ten rules of the root `scripts/`
to `@beep/repo-cli` and left the app's own scripts. The rule is
[docs/standards/commands-only.md](../../docs/standards/commands-only.md).

## Objective

Nothing in the repository is run as a loose script. Each one is a command with typed arguments, `--help`, a tagged
error and a test, on the `bin.main.ts` of the CLI that owns its meaning, and `bun run check` refuses a new script,
a `scripts/` folder, a `package.json` line that runs a file through an interpreter and inline script in a workflow.

## Non-goals

No change to what a command does, what it is called from a `package.json` (`bun run dev:https`, `bun run
telemetry`) or what it prints when it fails. No compiled binary and no publishing. The vendored skills under
`.agents/skills/` are never edited. No new command that no script does today, except the `beep ci` steps that
replace a workflow's inline script.

## Constraints

- The law lands first, with today's places in its ledger, so nothing new appears while the ports run. A ledger line
  is removed only in the commit that deletes its script; no line is ever added.
- Each port is proved before its script is deleted, as `tooling-cli` proved its ten: old and new on the unchanged
  tree, then on each kind of failure the script can print, with standard output, standard error and exit code
  compared. A browser journey (`grid:keys`, `two-reviewers`) is proved by its run passing, and failing on the case it
  exists to catch.
- Each ported command keeps its output proof as a test: a `Command.runWith` test, read through `TestConsole`, of
  what it prints for each failure its proof compared, built with the port
  ([a ported command keeps its output proof as a test](../../explorations/effect-test-services/decisions/2026-11-29-a-ported-command-keeps-its-output-proof-as-a-test.md)).
- A command imports what a package exports. The four reach-ins of today (`access/host/src/internal/authOptions.ts`
  and `internal/TestAccounts.ts`, `catalog/web/src/internal/spreadsheet/xlsx.ts`, `catalog/web/test/*`) become
  exports or the port does not pass `boundaries:check`.
- Design order for each command: its schemas (arguments, what it reports, its errors), then any service it needs,
  then the command.
- bun runs every command (bun 1.4.4 has `node:sqlite`); no command needs `node`.
- `bun run check` green at every commit; each wave is its own pull request from `main`.
- An exception to the law is Benjamin's decision, asked through the dialog.

## What is ported

| Today | Lines | Becomes | Wave |
| --- | --- | --- | --- |
| `apps/inventory/scripts/migrate-local.mjs` | 82 | app CLI `db migrate` (`predev`, `db:migrate`, `db:reset` with its inline `node -e` gone) | 2 |
| `apps/inventory/scripts/dev-accounts.mjs` | 40 | app CLI `db accounts` | 2 |
| `apps/inventory/scripts/auth-schema.mjs` | 56 | app CLI `auth schema` (`--check`) | 2 |
| `apps/inventory/scripts/dev-https.mjs` | 73 | app CLI `dev https` | 2 |
| `apps/inventory/scripts/telemetry.mjs` | 68 | app CLI `telemetry up` and `down` | 2 |
| `apps/inventory/scripts/bundle-report.mjs` | 63 | app CLI `build report` | 2 |
| `apps/inventory/scripts/check-production-identity.mjs` | 41 | app CLI `build identity` | 2 |
| `apps/inventory/scripts/production-identity-markers.mjs`, `.d.mts` | 36 | a `.ts` module the command and the test import | 2 |
| `apps/inventory/scripts/reachable-sources.mjs`, `.d.mts` | 85 | a `.ts` module `vite.config.ts` imports | 2 |
| `apps/inventory/scripts/record-csv-parity.mjs`, `record-xlsx-parity.mjs` | 98 | app CLI `parity record csv` and `xlsx` | 2 |
| `apps/inventory/scripts/lighthouse.sh` | 38 | app CLI `lighthouse` | 2 |
| `apps/inventory/scripts/grid-keys.mjs` | 268 | app CLI `journey grid-keys` | 3 |
| `apps/inventory/scripts/two-reviewers.mjs`, `TwoReviewers.errors.ts` | 428 | app CLI `journey two-reviewers` (`--expect`) | 3 |
| `apps/inventory/scripts/tsconfig.json` | 23 | deleted with the folder; the CLI is type-checked under the full profile | 3 |
| `.claude/hooks/defaults.sh`, `bash-guard.sh`, `idioms.sh`, `schema-idiom.sh`, `shapes.sh` | 137 | `beep hook <name>`, called from `.claude/settings.json`; `python3` no longer reads the hook's JSON | 4 |
| `packages/ontology/scripts/write.ts`, `reason.ts` | 236 | `packages/ontology/src/bin.main.ts` with `write` and `reason` | 5 |
| Workflow places over the limit (`ci.yml`, `deploy.yml`, `fallow.yml`, `proofs-nightly.yml`) | — | `beep ci <step>` commands | 6 |
| `packages/patches/mutants/run.py` | 142 | `beep mutants patches` beside the existing `Mutants` group | 7 |
| `vendor/alchemy/repin.py` | 740 | `beep vendor alchemy repin` and `check` | 7 |

The command names are proposals; a wave fixes its own in its plan entry. The ledger
(`packages/tooling/tool/cli/ledgers/scripts.json`) is the count of record.

## Acceptance

- [x] `bun run scripts:check` is part of `bun run check`, `check:full` and `check:ci`, and refuses a planted `.mjs`,
      a planted `node -e` line in a `package.json` and a planted 6-line `run:` block:
      `bun run --cwd packages/tooling/tool/cli test`.
- [x] The edit hook refuses a new script file and names the command file to write: seen in a session, and in the
      hook entry's test.
- [x] Each row above is ported, its proof recorded in [PLAN](PLAN.md), its script deleted and its ledger line gone.
- [x] Each ported command has a `Command.runWith` test, read through `TestConsole`, of what it prints for each
      failure its proof compared: `bun run test` in the CLI that owns it. Met with pull request 357, the cases that
      need a browser or Java held by CI's jobs (Benjamin, 2026-11-30; PLAN, closing note).
- [x] `apps/inventory/scripts/`, `packages/ontology/scripts/` and `.claude/hooks/` are gone; `git ls-files` names no
      `.mjs`, `.sh` or `.py` outside the two exceptions.
- [x] `ledgers/scripts.json` is empty and deleted; the law reads no ledger.
- [x] `bun run dev`, `bun run build`, `bun run db:reset`, `bun run grid:keys` and `bun run two-reviewers` run as
      before: each run, and what it printed, is in the plan.
- [x] `bun run check:full` passes; CI passes on the pull request of each wave. Closed as it happened: 236 and 310
      merged red and were fixed on `main` (Benjamin, 2026-11-30; PLAN, closing note).
- [x] `CLAUDE.md`, `docs/commands.md`, `docs/laws.md`, `docs/agents.md` and the agents' files name commands, not
      scripts: `rg 'scripts/[a-z-]+\.(mjs|sh)' docs CLAUDE.md .claude/agents` finds nothing.
- [x] PLAN.md says what was done, what was checked and what was not.

## Decisions

- [2026-11-29 — commands only: no loose script, and what keeps one from coming back](../../explorations/ideal-architecture/DECISIONS.md)
- [2026-11-30: the goal closes on its two open acceptance lines](../../explorations/ideal-architecture/decisions/2026-11-30-commands-only-closes-on-two-acceptance-lines.md)

/**
 * The words of `docs/commands.md` that belong to no command of this CLI: the page's start and end, each table's
 * headings and lead-in, and the rows of the `package.json` lines that run a tool and no command of this CLI (`turbo`,
 * `oxfmt`, `oxlint`, `tsrs`, `vite`, `vitest`, `alchemy dev`), with the app's and the model Worker's commands and the
 * ontology's `write`, whose CLIs this one does not import (`docs/standards/commands-only.md`). A row of a command of
 * this CLI is kept beside the command, never here (`CommandsRows`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { CommandsPageTable, CommandsRow } from "./CommandsPage.schema.ts"

/**
 * The page before its first table: its front matter, its heading and the words on where commands run.
 *
 * @category data
 */
export const pageStart: string = A.join(
  [
    "---",
    "type: Reference",
    'title: "Commands"',
    'description: "Which runner, where commands run, every root and app command and what it does, adding a dependency, a second dev server, and running with AI turned off."',
    "---",
    "",
    "# Commands",
    "",
    "Written by `bun run beep docs commands --write` from the commands' own words, each kept beside its command (explorations/merge-conflicts/decisions/2026-12-01-commands-page-generated.md). Never edit this page by hand: change the command's row where the command is defined, or, for a `package.json` line that runs a tool, in `packages/tooling/tool/cli/src/commands/Docs/CommandsPage.data.ts`, then run the command. `bun run docs:check` refuses a page that is out of date.",
    "",
    "Moved here from `CLAUDE.md` word for word on 2026-11-26 (goals/focus-and-friction, step 4); `CLAUDE.md` keeps a line that links each section.",
    "",
    "## Commands",
    "",
    "**Which runner.** bun is the only package manager: run scripts with `bun run <script>`, install with `bun install`,",
    "and one-off tools with `bunx`. Vitest, the dev server and Wrangler always run on Node, never under Bun's runtime: no `bunx --bun`, and never",
    "`bun test`, Bun's own runner (`bun run test` runs Vitest on Node, where the sign-in, database and Worker tests pass).",
    "",
    "**Where commands run.** The repository is a bun workspace driven by Turborepo. Root scripts (below, the first table) run",
    "from the repository root; `check`, `check:full`, `build`, `lint` and `test` go through `turbo`, which caches each",
    "package's task and replays it when nothing it reads has changed. The app's own scripts (the third table) run with",
    "`bun run --cwd apps/inventory <script>`, or plain `bun run <script>` inside `apps/inventory`."
  ],
  "\n"
)

/**
 * The page after its last table: hosting, dependencies, a second dev server and running with AI turned off.
 *
 * @category data
 */
export const pageEnd: string = A.join(
  [
    "Hosting is Benjamin's alone. `bunx alchemy deploy --stage <name>` from the root runs the stack in `packages/infra`, and",
    "`bun run beep infra setup` does what comes before a first deploy and then deploys on his yes. No agent runs either",
    "for real, whatever it was asked to get done; an agent may run `bun run beep infra setup --dry-run`, which prints the",
    "steps and starts no tool. None runs `bun run release` unless he asks for a release in that message",
    '(`goals/infra/PLAN.md`, "What Benjamin does by hand"; `docs/releasing.md`).',
    "",
    "If you add or remove a dependency, do it with `bun add` or `bun remove` in the workspace that uses it",
    "(`bun add --cwd apps/inventory <name>`); `bun.lock` at the root is the only lockfile of the workspaces, and `bunfig.toml` keeps one",
    "hoisted `node_modules`. A dependency more than one package uses has its version once, in the `catalog` of the root's",
    'package.json, and each package.json says `"catalog:"` (`docs/sync-commands.md`, "One place for a shared version");',
    "`bun run deps:lint` refuses one written as a version. The one other lockfile is the scratchpad's (`scratchpad/bun.lock`, committed), for the",
    "libraries an experiment added: the scratchpad is no workspace, and a library the root already has never goes there.",
    "",
    "**A second dev server.** Benjamin usually runs the dev server in his own terminal; ask before starting another. A",
    "second plain Vite server starts with `bun run --cwd apps/inventory dev -- --port 5174 --strictPort & echo $! > .dev.pid`, stop it with",
    '`kill "$(cat .dev.pid)"`, and wait the 8 to 10 seconds it takes to answer:',
    "`until curl -s -o /dev/null localhost:5174/api/v1/system/status; do sleep 1; done` (any answer counts, a 401 too).",
    "Never `pkill -f` or `pgrep -f` a string that is also in the command you are typing (`pkill -f vite`): it matches your",
    "shell. After a change to `migrations/20261118191225_0001_init/migration.sql`, a copy that has run plain Vite needs `bun run db:reset` once, and",
    "one that has run `bun run dev` needs `.alchemy/state` and `.alchemy/local` deleted once.",
    "",
    "**Running with AI turned off**, without opening `apps/inventory/.dev.vars`: back it up, append the override (a later line",
    "wins), run, and put the backup back. From `apps/inventory`:",
    "`cp .dev.vars .dev.vars.backup && printf '\\nAI_ENABLED=false\\n' >> .dev.vars`, then",
    "`bun run dev -- --port 5174 --strictPort` (plain Vite; restart `bun run dev` from the root instead to see it on the",
    "stack), and afterwards `mv -f .dev.vars.backup .dev.vars`. `/api/v1/system/status`",
    'then reports `"available": false` and "AI_ENABLED is set to false". The shell does not reach the Worker while',
    "`.dev.vars` exists: wrangler reads `CLOUDFLARE_INCLUDE_PROCESS_ENV` only when it falls back to `.env` files",
    "(`getVarsForDev` in wrangler 4.161), so `CLOUDFLARE_INCLUDE_PROCESS_ENV=true AI_ENABLED=false` changes nothing here."
  ],
  "\n"
)

/**
 * The page's tables, in order: the root's commands, the root tasks of `bun run check`, the app's and the model
 * Worker's.
 *
 * @category data
 */
export const pageTables: ReadonlyArray<CommandsPageTable> = [
  CommandsPageTable.make({ table: "root", heading: ["Root command", "What it does"], before: "" }),
  CommandsPageTable.make({
    table: "check",
    heading: ["Root task of `bun run check`", "What it holds"],
    before: A.join(
      [
        "The root tasks of `bun run check`, each a row of its own. A law with a ledger holds today's files, whose numbers only",
        "fall, compared with the ledger at the branch's base: where it left main, or on a push the last push whose run passed",
        "(`ledgers/<law>.json` in each package, the root's own for a file of no package), rising only once, in the change that",
        'adds a rule to a law of several, whose `ledgers/<law>.reads.json` names the rules it counts (`docs/laws.md`, "How a',
        'ledger rises once for a new rule").'
      ],
      "\n"
    )
  }),
  CommandsPageTable.make({ table: "app", heading: ["App command (`apps/inventory`)", "What it does"], before: "" }),
  CommandsPageTable.make({
    table: "model",
    heading: ["Model Worker command (`apps/model`, `bun run --cwd apps/model <script>`)", "What it does"],
    before: ""
  })
]

/**
 * The rows of the `package.json` lines that run a tool and no command of this CLI, one each.
 *
 * @category data
 */
export const scriptRows: ReadonlyArray<CommandsRow> = [
  CommandsRow.make({
    table: "root",
    command: "`bun run dev`",
    does: "Writes the sign-in secret into `apps/inventory/.dev.vars` if it has none, then starts the app's own stack on Alchemy's local providers (`alchemy dev`, `packages/infra/src/InventoryLocal.stack.ts`): the site and API on http://localhost:1337, signed in by itself as the first test account, and the model's Worker (`apps/model`) beside it on http://localhost:1338, bound as `MODEL`, so two tabs see each other's changes live. About 16 seconds to start. It keeps its data across restarts: the database's record in `.alchemy/state` and the Durable Objects' under `.alchemy/local`, both git-ignored; to start empty, stop it and delete those two folders at the root. It reads the sign-in secret and the settings in `.dev.vars.example` (`localSettingNames` in `packages/infra/src/StagePlan.rules.ts`) from `apps/inventory/.dev.vars` and holds them in memory, never in `.alchemy/state`. Either address moves to the next free port when it is taken; the log names the one used. A linked worktree's two Workers carry a mark of that worktree in their names (`localWorkerName` in `packages/infra/src/StagePlan.rules.ts`), since Alchemy finds the model's Worker by name in one registry for the whole machine: two checkouts running `bun run dev` at once never share a model, and the primary clone keeps the plain names and its kept data. It reaches no account (Benjamin, 2026-11-30: \"dev starts Alchemy's stack\", \"Keep data across restarts\")"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run dev:alchemy`",
    does: "The same stack, empty on every start: its state is in memory and it reads no `.dev.vars`. `bun run two-reviewers -- --expect chosen` starts it. What its trial showed is in `goals/alchemy-uptake/PLAN.md`"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run --cwd apps/inventory dev`",
    does: "Plain Vite on http://localhost:5173, the site's Worker alone: the models run in its memory, inside the request that calls them, so a change made in one tab reaches another only after a reload. Its own database under `apps/inventory/.wrangler/state`, which `bun run db:reset` empties"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run build`",
    does: "The production build through turbo"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run test`",
    does: "Every test: fast, the proofs, the search, slow and live (Vitest, Node). Not the fold or the mutants: `bun run proofs`"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run format`",
    does: "oxfmt, writes files: `bun run format -- <files>` for only yours, since a bare run rewrites every file. `format:check` only reports. It also holds the order of imports (IM-1) and of Tailwind class names, and in a domain's `*.rules.ts` and `*.transition.ts` a wrapped `&&` or `||` starts its line; the scripts of each `package.json` are in order by name"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run ontology:write`",
    does: "Writes the three files under `packages/ontology/generated/` (the OWL and SKOS Turtle and the thread's graph) from the vocabulary module. They are committed: after a change to the vocabulary, run it and commit what it wrote, or `bun run check` fails and names the first line that differs. A second run changes nothing"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run db:reset`",
    does: "Deletes plain Vite's local database (`apps/inventory/.wrangler/state`) and re-applies migrations. `bun run dev`'s data is under `.alchemy/` at the root: stop it, delete `.alchemy/state` and `.alchemy/local`, start it again"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run preview`",
    does: "Builds and serves the production build on http://localhost:4173, with security headers, compressed (brotli, else gzip) as Cloudflare serves it; `PREVIEW_COMPRESSION=off` for the raw bytes"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run telemetry`",
    does: "Optional, Benjamin's to start (needs Docker): Grafana's LGTM stack, then `OTEL_EXPORTER_OTLP_ENDPOINT` in `apps/inventory/.dev.vars` sends the Worker's and the browser's traces, metrics and logs to it. Never part of `bun run dev`; `telemetry:down` stops it"
  }),

  CommandsRow.make({
    table: "root",
    command: "`bun run --cwd apps/inventory test test/server/Telemetry.test.ts`",
    does: "Site Worker OTLP tests against a stand-in collector, including all three signals' authorization, the trace rate and the background flush deadline"
  }),

  CommandsRow.make({
    table: "app",
    command: "`check`",
    does: "Type-check with tsrs plus the Effect diagnostics (`typecheck` is the same)"
  }),

  CommandsRow.make({
    table: "app",
    command: "`lint`, `lint:shadcn`",
    does: 'oxlint and the design-system lint; `lint:shadcn` alone. Fixes: `docs/kit.md` "The two design lints"'
  }),

  CommandsRow.make({
    table: "app",
    command: "`test`, `test:slow`, `test:live`, `test:all`",
    does: "The fast tests, the slow ones, the one that calls a real service, all three"
  }),

  CommandsRow.make({
    table: "app",
    command: "`dev:https`",
    does: "Optional. The dev server over HTTPS with a local certificate (mkcert), so an `https:` origin, Secure cookies and HSTS behave as deployed"
  }),

  CommandsRow.make({
    table: "app",
    command: "`build:report`",
    does: "The browser's build, then each chunk's makeup by package, largest first (`-- index` for one chunk); the treemap is `.scratch/bundle/client.html`"
  }),

  CommandsRow.make({
    table: "app",
    command: "`lighthouse`",
    does: "Lighthouse on the production build, mobile and desktop. `-- /path` for another page. Prints the scores and every audit that scored below 100"
  }),

  CommandsRow.make({
    table: "app",
    command: "`auth:schema`",
    does: "After a change to Better Auth's options, prints the migration it still needs"
  }),

  CommandsRow.make({
    table: "app",
    command: "`grid:keys`",
    does: "Types on every data grid editor in Chromium and reads what is stored (needs `CHROME_PATH`); by hand, after a change to the grid. The app CLI's `journey grid-keys`"
  }),

  CommandsRow.make({
    table: "app",
    command: "`two-reviewers`",
    does: "Two reviewers on one draft in Chromium, judged on both screens after a reload (needs `CHROME_PATH`); `-- --expect chosen` runs the model-backed group undo on a fresh local Alchemy stack, as CI runs it. `-- --expect former` exercises the pre-cutover expectation on plain Vite (`bun run --cwd apps/inventory dev`). The app CLI's `journey two-reviewers`"
  }),

  CommandsRow.make({
    table: "model",
    command: "`check`",
    does: "Type-check with tsrs plus the Effect diagnostics, the code and the tests"
  }),

  CommandsRow.make({
    table: "model",
    command: "`lint`",
    does: "oxlint on `src` and `test`"
  }),

  CommandsRow.make({
    table: "model",
    command: "`test`, `test:slow`",
    does: "The fast tests (the Worker's `fetch` called in process, on the memory host), and the slow ones (the D1 client on a test database)"
  }),

  CommandsRow.make({
    table: "check",
    command: "`format:check`",
    does: "The format check (oxfmt `--check`)"
  }),

  CommandsRow.make({
    table: "check",
    command: "`type-imports:check`",
    does: "Every type-only import its own `import type` statement, never `import { type A }` (`type-imports:fix` repairs code)"
  }),

  CommandsRow.make({
    table: "check",
    command: "`sort-imports:check`",
    does: "The names in an import's braces sorted, case first (`sort-imports:fix` repairs code)"
  }),

  CommandsRow.make({
    table: "check",
    command: "`configs:check`",
    does: "The root's own configuration files type-check"
  })
]

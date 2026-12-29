/**
 * Supplies the commands reference’s introduction, closing text and explanations of scripts that invoke external
 * tools. Descriptions of CLI commands come from their help.
 *
 * **Details**
 *
 * decision: a-tool-lines-words-are-prose-on-the-commands-page
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { ScriptsSource } from "./CommandsPage.schema.ts"

/**
 * The page before its first section: its front matter, its heading and the words on where commands run.
 *
 * @category constants
 */
export const pageStart: string = A.join(
  [
    "---",
    "type: Reference",
    'title: "Commands"',
    'description: "Which runner, where commands run, every command of the three CLIs and every package.json line and what each does, the laws of bun run check, adding a dependency, a second dev server, and running with AI turned off."',
    "---",
    "",
    "# Commands",
    "",
    "Written by `bun run beep docs commands --write` from the three CLIs' own `--help` (explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md) and the `package.json` files it tables. Never edit this page by hand: change a command's description or example where the command is defined, or the page's own words in `packages/tooling/tool/cli/src/commands/Docs/CommandsPage.data.ts`, then run the command. `bun run beep docs check` refuses a page that is out of date.",
    "",
    "Moved here from `CLAUDE.md` word for word on 2026-11-26 (goals/focus-and-friction, step 4); `CLAUDE.md` keeps a line that links each section.",
    "",
    "## Commands",
    "",
    "**Which runner.** bun is the only package manager: run scripts with `bun run <script>`, install with `bun install`,",
    "and one-off tools with `bunx`. Vitest, the dev server and Wrangler always run on Node, never under Bun's runtime: no `bunx --bun`, and never",
    "`bun test`, Bun's own runner (`bun run test` runs Vitest on Node, where the sign-in, database and Worker tests pass).",
    "",
    '**Where commands run.** The repository is a bun workspace driven by Turborepo. Root scripts (below, "The root\'s scripts") run',
    "from the repository root; `check`, `check:full`, `build`, `lint` and `test` go through the check's runner, which gives",
    "`turbo` the host's widths (how many tasks at once, and how many workers each Vitest run starts) and counts the run among",
    "the host's check runs; turbo caches each package's task and replays it when nothing it reads has changed, from the",
    "machine's shared cache once the machine is enrolled ([the machine's turbo cache](turbo-cache.md)). A bare",
    "`vitest run` in a package starts 4 workers, or fewer on a small host (`vitest.shared.ts`). The app's own scripts (\"`apps/inventory`'s scripts\", below) run with",
    "`bun run --cwd apps/inventory <script>`, or plain `bun run <script>` inside `apps/inventory`.",
    "",
    "Every command of the three CLIs is reached from the root: `bun run beep <group> <command>`, `bun run beep app <group>",
    "<command>` and `bun run beep ontology <command>`. Each CLI's section below lists its commands; `--help` on any of them",
    "says the same, with its flags and an example."
  ],
  "\n"
)

/**
 * The page after its last section: hosting, dependencies, a second dev server and running with AI turned off.
 *
 * @category constants
 */
export const pageEnd: string = A.join(
  [
    "No deployment is made until further notice: no `bunx alchemy deploy`, no `bun run beep infra setup` without",
    "`--dry-run`, no release. `bun run beep infra setup --dry-run` prints the setup steps and starts no tool. Use the API",
    "first for account settings and record changes in the goal plan. Production releases (including",
    "`bun run beep release cut`) and production data exports require Benjamin's approval. See",
    "[Releasing and deploying](releasing.md) and [how we work](../CLAUDE.md#how-we-work).",
    "",
    "If you add or remove a dependency, do it with `bun add` or `bun remove` in the workspace that uses it",
    "(`bun add --cwd apps/inventory <name>`); `bun.lock` at the root is the only lockfile of the workspaces, and `bunfig.toml` keeps one",
    "hoisted `node_modules`. A dependency more than one package uses has its version once, in the `catalog` of the root's",
    'package.json, and each package.json says `"catalog:"` (`docs/sync-commands.md`, "One place for a shared version");',
    "`bun run beep deps lint` refuses one written as a version. The one other lockfile is the scratchpad's (`scratchpad/bun.lock`, committed), for the",
    "libraries an experiment added: the scratchpad is no workspace, and a library the root already has never goes there.",
    "",
    "**A second dev server.** Run `bun run dev` in its worktree and open the checkout's HTTPS URL. Portless shares the",
    "HTTPS listener across checkouts and chooses a separate upstream port for each app. Wait for a response on that",
    "origin from `/api/v1/system/status` (a 401 also confirms it is listening). Stop the app with Ctrl-C in its",
    "terminal. See [Local development in a worktree](local-development.md) for prerequisites, previews and ports.",
    "Never `pkill -f` or `pgrep -f` a string that is also in the command you are typing (`pkill -f vite`): it matches your",
    "shell. After a change to `migrations/20261118191225_0001_init/migration.sql`, a copy that has run plain Vite needs `bun run db:reset` once, and",
    "one that has run `bun run dev` needs `.alchemy/state` and `.alchemy/local` deleted once.",
    "",
    "**Running with AI turned off**, without opening `apps/inventory/.dev.vars`: back it up, append the override (a later line",
    "wins), run, and put the backup back. From `apps/inventory`:",
    "`cp .dev.vars .dev.vars.backup && printf '\\nAI_ENABLED=false\\n' >> .dev.vars`, then",
    "`bun run dev` (lightweight Inventory; run `bun run dev` from the root for the Alchemy stack). Afterwards, run",
    "`mv -f .dev.vars.backup .dev.vars`. On the printed origin, `/api/v1/system/status`",
    'then reports `"available": false` and "AI_ENABLED is set to false". The shell does not reach the Worker while',
    "`.dev.vars` exists: wrangler reads `CLOUDFLARE_INCLUDE_PROCESS_ENV` only when it falls back to `.env` files",
    "(`getVarsForDev` in wrangler 4.161), so `CLOUDFLARE_INCLUDE_PROCESS_ENV=true AI_ENABLED=false` changes nothing here."
  ],
  "\n"
)

/**
 * The heading of the laws' section.
 *
 * @category constants
 */
export const lawsHeading = "## The laws of `bun run check`"

/**
 * The words before the laws' table.
 *
 * @category constants
 */
export const lawsBefore: string = A.join(
  [
    "The laws of `bun run check`, each a row of its own and a task of the tooling package's `turbo.json`. A law with a ledger holds today's files, whose numbers only",
    "fall, compared with the ledger at the branch's base: where it left main, or on a push the last push whose run passed",
    "(`ledgers/<law>.json` in each package, the root's own for a file of no package), rising only once, in the change that",
    'adds a rule to a law of several, whose `ledgers/<law>.reads.json` names the rules it counts (`docs/laws.md`, "How a',
    'ledger rises once for a new rule").'
  ],
  "\n"
)

/**
 * The root's `package.json`, whose section comes first.
 *
 * @category constants
 */
export const rootScripts = ScriptsSource.make({
  folder: "",
  heading: "## The root's scripts",
  run: "bun run",
  before: "",
  after: A.join(
    [
      "More on these lines:",
      "",
      "- **`bun run dev`** starts the Inventory site and model Workers through Alchemy and prints the checkout's HTTPS URL. The dev command writes a sign-in secret to `apps/inventory/.dev.vars` on first run. The site opens signed in as the first test account. The Workers keep their data under `.alchemy/state` and `.alchemy/local`. Each linked worktree gets distinct Worker names so its site finds its own model. Each start founds the stored organizations the model has no record of, so changes on People work. [Local development in a worktree](local-development.md)",
      "- **`bun run --cwd apps/inventory dev`** starts the lightweight Inventory site Worker at its own HTTPS URL. Models run in the site Worker's memory, and their live updates reach every open tab. A restart forgets what the models held, while the database keeps its rows; root `bun run dev` keeps both. The lightweight app keeps its database under `apps/inventory/.wrangler/state`. It founds no organization, so make People changes under root `bun run dev`.",
      "- **`bun run build`**: The production build through turbo and the check's runner, bounded by the host's budget (`bun run beep check build`); a failing package no longer stops the rest",
      "- **`bun run test`**: Every test: fast, the proofs, the search, slow and live (Vitest, Node), through the check's runner and bounded by the host's budget (`bun run beep check tests`); a failing task no longer stops the rest. Not the fold or the mutants: `bun run beep check proofs`",
      "- **`bun run format`**: oxfmt, writes files: `bun run format -- <files>` for only yours, since a bare run rewrites every file. `format:check` only reports. It also holds the order of imports (IM-1) and of Tailwind class names, and in a domain's `*.rules.ts` and `*.transition.ts` a wrapped `&&` or `||` starts its line; the scripts of each `package.json` are in order by name",
      "- **`bun run beep ontology write`**: Writes the three files under `packages/ontology/generated/` (the OWL and SKOS Turtle and the thread's graph) from the vocabulary module. They are committed: after a change to the vocabulary, run it and commit what it wrote, or `bun run check` fails and names the first line that differs. A second run changes nothing",
      "- **`bun run db:reset`**: Deletes plain Vite's local database (`apps/inventory/.wrangler/state`) and re-applies migrations. `bun run dev`'s data is under `.alchemy/` at the root: stop it, delete `.alchemy/state` and `.alchemy/local`, start it again",
      "- **`bun run start`** builds and serves the Inventory preview at the checkout's HTTPS URL with the production headers and compression. Set `PREVIEW_COMPRESSION=off` for the raw bytes.",
      "- **`bun run beep app telemetry up`** starts the checkout's private collector in Docker and prints the Grafana HTTPS URL. The root Inventory dev stack picks up the collector. Run `bun run beep app telemetry down` to stop it and discard its data.",
      "- **`bun run --cwd apps/inventory test test/server/Telemetry.test.ts`**: Site Worker OTLP tests against a stand-in collector, including all three signals' authorization, the trace rate and the background flush deadline"
    ],
    "\n"
  )
})

/**
 * The app's and the model Worker's `package.json`, whose sections come after the CLIs'.
 *
 * @category constants
 */
export const packageScripts: ReadonlyArray<ScriptsSource> = [
  ScriptsSource.make({
    folder: "apps/inventory",
    heading: "## `apps/inventory`'s scripts",
    run: "bun run --cwd apps/inventory",
    before: "",
    after: A.join(
      [
        "More on these lines:",
        "",
        "- **`check`**: Type-check with tsrs plus the Effect diagnostics (`typecheck` is the same)",
        '- **`lint`, `lint:shadcn`**: oxlint and the design-system lint; `lint:shadcn` alone. Fixes: `docs/kit.md` "The two design lints"',
        "- **`test`, `test:slow`, `test:live`, `test:all`**: The fast tests, the slow ones, the one that calls a real service, all three",
        "- **`dev:https`**: Optional. The dev server over HTTPS with a local certificate (mkcert), so an `https:` origin, Secure cookies and HSTS behave as deployed",
        "- **`build:report`**: The browser's build, then each chunk's makeup by package, largest first (`-- index` for one chunk); the treemap is `.scratch/bundle/client.html`",
        "- **`lighthouse`**: Lighthouse on the production build, mobile and desktop. `-- /path` for another page. Prints the scores and every audit that scored below 100",
        "- **`auth:schema`**: After a change to Better Auth's options, prints the migration it still needs",
        "- **`grid:keys`**: Types on every data grid editor in Chromium and reads what is stored (needs `CHROME_PATH`); by hand, after a change to the grid. The app CLI's `journey grid-keys`",
        "- **`two-reviewers`**: Two reviewers on one draft in Chromium, judged on both screens after a reload (needs `CHROME_PATH`); `-- --expect chosen` runs the model-backed group undo on a fresh local Alchemy stack, as CI runs it. `-- --expect former` exercises the pre-cutover expectation on plain Vite (`bun run --cwd apps/inventory dev`). The app CLI's `journey two-reviewers`"
      ],
      "\n"
    )
  }),
  ScriptsSource.make({
    folder: "apps/model",
    heading: "## `apps/model`'s scripts",
    run: "bun run --cwd apps/model",
    before: "",
    after: A.join(
      [
        "More on these lines:",
        "",
        "- **`check`**: Type-check with tsrs plus the Effect diagnostics, the code and the tests",
        "- **`lint`**: oxlint on `src` and `test`",
        "- **`test`, `test:slow`**: The fast tests (the Worker's `fetch` called in process, on the memory host), and the slow ones (the D1 client on a test database)"
      ],
      "\n"
    )
  })
]

/**
 * The files of other packages that the CLI's tests read from the repository itself, by their path from its root. The
 * CLI depends on none of these packages, so turbo knows of them only as inputs written for the CLI's test task in the
 * root or package Turbo configuration; one left out there is a change the test exists to catch and turbo replays its cached pass
 * instead. `TurboCache.test.ts` holds each one there, so a test reads such a file only through this list.
 *
 * @packageDocumentation
 */

import { catalogDomainConfigFile } from "../../src/commands/Lint/BoundaryOverrides.schema.ts"
import { SCHEMA_INDEX_DIRECTORY } from "../../src/commands/SchemaIdioms/SchemaIdiomsRender.rules.ts"

/** Claude Code's settings, where each hook is registered. */
export const claudeSettingsSource = ".claude/settings.json"

/** Every committed file that names MCP servers for an agent. Agent profiles are here only where they name one. */
export const agentServerSources = [
  ".mcp.json",
  ".codex/config.toml",
  ".codex/agents/qa.toml",
  ".claude/agents/qa.md",
  ".cursor/mcp.json",
  ".grok/config.toml",
  ".junie/mcp/mcp.json",
  ".gemini/settings.json",
  ".agents/mcp_config.json",
  "opencode.jsonc"
] as const

/**
 * Where a committed file may name an agent's servers: the root, and at most two folders deep in a folder whose name
 * starts with a dot. The agent servers' test searches these places and the CLI's test tasks declare them, so a new
 * file there runs the test.
 */
export const agentServerPlaces = [
  "*.json",
  "*.jsonc",
  "*.toml",
  ".*/*.json",
  ".*/*.jsonc",
  ".*/*.toml",
  ".*/*/*.json",
  ".*/*/*.jsonc",
  ".*/*/*.toml",
  ".claude/agents/*.md"
] as const

/**
 * What is no agent's file in those places: a machine's own settings, Fallow's verdicts, and what tools write. Only turbo
 * reads the braces of the last one; the test's search is of tracked files, and none of those folders is tracked.
 */
export const agentServerExclusions = [
  ".claude/settings.local.json",
  ".fallow-similar-code-verdicts/**",
  "{.alchemy,.data,.fallow,.git,.idea,.scratch,.session,.taste-skill,.turbo,.wrangler}/**"
] as const

/** The compiler profile copied by the Effect project and scratch integration suites. */
export const compilerProfileSource = "tsconfig.base.json"

/** The app's stack: the plan guard's test reads the database's name and the model Worker's place in it. */
export const stackSource = "packages/infra/src/Inventory.stack.ts"

/** GitHub's stack: the plan guard's test reads the names of the repository and its environments. */
export const githubStackSource = "packages/infra/src/GitHub.stack.ts"

/** The hosted trials' stack: the plan guard's test reads the name of its environment. */
export const trialStackSource = "packages/infra/src/AuthTrialWorkflow.stack.ts"

/** The model's Worker: the plan guard's test reads its name. */
export const modelWorkerSource = "apps/model/src/ModelWorker.main.ts"

/** The model Worker's runtime, loaded on its first event: the deploy test reads the wait its platform is given. */
export const modelRuntimeSource = "apps/model/src/ModelRuntime.host.ts"

/** The wait a deploy of the model's Worker allows its new views, which each deploy job must outlast. */
export const backfillWaitSource = "apps/model/src/BackfillWait.data.ts"

/** The files the waits law excepts, each "waits on a real browser": the waits test counts their places. */
export const exceptedWaitSources = [
  "packages/tooling/tool/app-map/test/SignInBrowser.slow.test.ts",
  "packages/tooling/tool/app-map/test/fixtures/WallClock.fixture.ts"
] as const

/** The workflows GitHub runs, which the deploy test reads by name. */
export const workflowsFolder = ".github/workflows"

/** Root lint profiles copied into the corresponding law's temporary checkout. */
export const fastRefreshProfileSource = ".oxlintrc.fast-refresh.jsonc"
export const promisesProfileSource = ".oxlintrc.promises.jsonc"
export const sortImportsProfileSource = ".oxlintrc.sort-imports.jsonc"

/** The atoms rule, and the two packages whose overrides restate its list but for one exception each. */
export const atomsProfileSource = ".oxlintrc.atoms.jsonc"
export const formLintSource = "packages/foundation/ui-system/form/.oxlintrc.json"
export const reviewLintSource = "packages/review/.oxlintrc.json"

/**
 * Real files the finder of a `.tsx` file's components is held to: the pilot's compound and a component file with a
 * private helper component.
 */
export const pageHeaderSource = "packages/foundation/ui-system/ui/src/PageHeader.component.tsx"
export const addPersonSource = "packages/access/web/src/People/AddPerson.component.tsx"

/** Real files the law of event props is held to: the review region's props, and the pilot, which passes it. */
export const reviewPropsSource = "packages/review/src/Region/ReviewRegion.component.tsx"
export const viewsSource = "packages/foundation/ui-system/ui/src/Views.component.tsx"
export const noticesFolder = "packages/catalog/web/src/Notices"
export const keptNoticesSource = "packages/catalog/web/src/Notices/KeptNotices.component.tsx"

/**
 * Real files rule `state` of `laws block-files` is held to: screens' files that read their state file whole and nothing
 * of it by name. The draft's files read `Draft.state.ts` so until it was deleted with the old row save (web-19).
 */
export const stateWholeReaders = [
  "packages/catalog/web/src/Upload/Upload.atoms.ts",
  "packages/catalog/web/src/Upload/UploadStep.screen.tsx",
  "packages/catalog/web/src/Items/ItemEditor.atoms.ts"
] as const

/** Workspace manifests read when the CLI resolves the real checkout's CI subjects and dependency graph. */
export const workspaceManifestGlobs = ["apps/**/package.json", "packages/**/package.json"] as const

/** Every workspace's Vitest configs, which the census of the run's worker default reads. */
export const vitestConfigGlobs = ["apps/**/vitest*.config.ts", "packages/**/vitest*.config.ts"] as const

/**
 * What only the third set of the CLI's tests reads: the root's lint configuration and the generated one of the
 * catalog's domain, which the boundary overrides are held to, and the state files the catalog's screens may import.
 */
export const thirdSetGlobs: ReadonlyArray<string> = [
  ".oxlintrc.json",
  catalogDomainConfigFile,
  "packages/catalog/web/src/**/*.state.ts"
]

/** Each of them, a file or a folder, as an input of the CLI's test task must cover it. */
export const rootSources = [
  { path: compilerProfileSource, folder: false },
  { path: fastRefreshProfileSource, folder: false },
  { path: promisesProfileSource, folder: false },
  { path: sortImportsProfileSource, folder: false },
  { path: atomsProfileSource, folder: false },
  { path: formLintSource, folder: false },
  { path: reviewLintSource, folder: false },
  { path: stackSource, folder: false },
  { path: githubStackSource, folder: false },
  { path: trialStackSource, folder: false },
  { path: modelWorkerSource, folder: false },
  { path: modelRuntimeSource, folder: false },
  { path: backfillWaitSource, folder: false },
  { path: exceptedWaitSources[0], folder: false },
  { path: exceptedWaitSources[1], folder: false },
  { path: pageHeaderSource, folder: false },
  { path: addPersonSource, folder: false },
  { path: reviewPropsSource, folder: false },
  { path: viewsSource, folder: false },
  { path: noticesFolder, folder: true },
  { path: stateWholeReaders[0], folder: false },
  { path: stateWholeReaders[1], folder: false },
  { path: stateWholeReaders[2], folder: false },
  { path: workflowsFolder, folder: true },
  { path: claudeSettingsSource, folder: false },
  { path: SCHEMA_INDEX_DIRECTORY, folder: true }
] as const

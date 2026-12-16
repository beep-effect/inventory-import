/**
 * Defines the external tools used by CLI commands, including each executable, its arguments, its working
 * directory and any extra environment variables.
 *
 * @packageDocumentation
 */

import * as R from "effect/Record"

import { ToolRun } from "./Tool.schema.ts"

/**
 * Each tool, by the command that runs it.
 *
 * @category constants
 */
export const tools = {
  /** `laws format`: every file as oxfmt writes it, nothing written. */
  formatCheck: ToolRun.make({ tool: "oxfmt", args: ["--check"], folder: ".", env: {} }),
  /** `format`, after a fix: every file written as oxfmt writes it. */
  format: ToolRun.make({ tool: "oxfmt", args: [], folder: ".", env: {} }),
  /** Check the module graph once across workspaces, including the root configuration modules. */
  cyclesCheck: ToolRun.make({
    tool: "oxlint",
    args: ["--disable-nested-config", "-c", ".oxlintrc.cycles.jsonc", "."],
    folder: ".",
    env: {}
  }),
  /** `laws sort-imports`: the imports in order (`.oxlintrc.sort-imports.jsonc`). */
  sortImportsCheck: ToolRun.make({
    tool: "oxlint",
    args: ["--disable-nested-config", "--deny-warnings", "-c", ".oxlintrc.sort-imports.jsonc", "."],
    folder: ".",
    env: {}
  }),
  /** `laws sort-imports --fix`. */
  sortImportsFix: ToolRun.make({
    tool: "oxlint",
    args: ["--disable-nested-config", "-c", ".oxlintrc.sort-imports.jsonc", "--fix", "."],
    folder: ".",
    env: {}
  }),
  /** `laws type-imports`: a name used only as a type imported as a type (`.oxlintrc.type-imports.jsonc`). */
  typeImportsCheck: ToolRun.make({
    tool: "oxlint",
    args: ["--disable-nested-config", "--deny-warnings", "-c", ".oxlintrc.type-imports.jsonc", "."],
    folder: ".",
    env: {}
  }),
  /** `laws type-imports --fix`. */
  typeImportsFix: ToolRun.make({
    tool: "oxlint",
    args: ["--disable-nested-config", "-c", ".oxlintrc.type-imports.jsonc", "--fix", "."],
    folder: ".",
    env: {}
  }),
  /** `laws assertions`, its first half: no type assertion (`.oxlintrc.assertions.jsonc`). */
  assertionsLint: ToolRun.make({
    tool: "oxlint",
    args: ["--disable-nested-config", "--deny-warnings", "-c", ".oxlintrc.assertions.jsonc", "."],
    folder: ".",
    env: {}
  }),
  /** `laws configs`: the root's configuration files type-check (`tsconfig.config.json`). */
  configsCheck: ToolRun.make({ tool: "tsrs", args: ["-p", "tsconfig.config.json", "--noEmit"], folder: ".", env: {} }),
  /** `deps lint`: every shared version once, in the catalog (syncpack). */
  depsLint: ToolRun.make({ tool: "syncpack", args: ["lint"], folder: ".", env: {} }),
  /** `deps outdated`: which dependencies have a newer version, nothing written (syncpack). */
  depsOutdated: ToolRun.make({ tool: "syncpack", args: ["update", "--check"], folder: ".", env: {} }),
  /** `infra dev`: the Dev stack on Alchemy's local providers, empty on every start, its telemetry off. */
  infraDev: ToolRun.make({
    tool: "alchemy",
    args: ["dev", "packages/infra/src/InventoryDev.stack.ts"],
    folder: ".",
    env: R.singleton("ALCHEMY_TELEMETRY_DISABLED", "1")
  }),
  /** `scratch serve`: the scratchpad's own Vite server, from the scratchpad. */
  scratchLint: ToolRun.make({ tool: "oxlint", args: ["--quiet", "scratchpad"], folder: ".", env: {} }),
  scratchServe: ToolRun.make({ tool: "bun", args: ["run", "serve"], folder: "scratchpad", env: {} })
} satisfies R.ReadonlyRecord<string, ToolRun>

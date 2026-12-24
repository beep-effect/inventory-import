/**
 * The groups of `beep`, by name: the first word of a call that names one, which decides what the entry loads
 * (`bin.main.ts`). The root lists the same groups (`Root.command.ts`); a test holds the two lists equal.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A group of the repository's command line, named by the first word of a call
 *
 * **Details**
 *
 * A group of `beep`, as the first word of a call names it.
 *
 * @see {@link Group.Encoded} for the input alternatives including `"agents"` and `"app"`
 * @category models
 */
// literal-case: typed on the command line: the first word of `bun run beep <group>`
export const Group = LiteralKit([
  "agents",
  "app",
  "cache",
  "changes",
  "check",
  "ci",
  "commits",
  "config-sync",
  "conflicts",
  "create-package",
  "decisions",
  "deps",
  "docs",
  "effect-idioms",
  "goals",
  "guard",
  "hook",
  "i18n",
  "infra",
  "knowledge",
  "laws",
  "leftovers",
  "lint",
  "manifests",
  "map",
  "mutants",
  "ontology",
  "orchestrator",
  "patches",
  "pr",
  "purge",
  "push",
  "quality",
  "quickbooks-online",
  "release",
  "schema-idioms",
  "scratch",
  "secrets",
  "scripts",
  "vendor",
  "version-sync"
]).pipe(
  $I.annotate("Group", {
    description: "A group of the repository's command line, named by the first word of a call"
  })
)
export type Group = typeof Group.Type
export declare namespace Group {
  /**
   * The encoded form accepted by the `Group` schema.
   *
   * @see {@link Group} for the schema that distinguishes the cases including `"agents"` and `"app"`
   * @category models
   */
  export type Encoded =
    | "agents"
    | "app"
    | "cache"
    | "changes"
    | "check"
    | "ci"
    | "commits"
    | "config-sync"
    | "conflicts"
    | "create-package"
    | "decisions"
    | "deps"
    | "docs"
    | "effect-idioms"
    | "goals"
    | "guard"
    | "hook"
    | "i18n"
    | "infra"
    | "knowledge"
    | "laws"
    | "leftovers"
    | "lint"
    | "manifests"
    | "map"
    | "mutants"
    | "ontology"
    | "orchestrator"
    | "patches"
    | "pr"
    | "purge"
    | "push"
    | "quality"
    | "quickbooks-online"
    | "release"
    | "schema-idioms"
    | "scratch"
    | "secrets"
    | "scripts"
    | "vendor"
    | "version-sync"
}

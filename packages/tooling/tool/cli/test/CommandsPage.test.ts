/**
 * `docs commands` and its part of `docs check`: a `package.json` line read as the command of a CLI it runs, through
 * another package's script too; a CLI's sections from its help; the laws' table from their lines, and a law whose line
 * runs no command refused; a stale page refused with its first differing line, written, then current.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Str from "effect/String"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"

import { helpTreeOf } from "@beep/cli-help/Walk"

import type { RepoError } from "../src/Cli.errors.ts"
import type { Repo } from "../src/Repo.service.ts"
import { commandsPage } from "../src/commands/Docs/CommandsPage.check.ts"
import {
  cliSections,
  firstDifferingLine,
  lawsSection,
  lineRuns,
  renderPage,
  scriptsSection
} from "../src/commands/Docs/CommandsPage.rules.ts"
import { CommandsPageFinding, LineTarget, ScriptsSource } from "../src/commands/Docs/CommandsPage.schema.ts"
import { inTree, json } from "./support/tree.ts"

const beepRoot = Command.make("beep").pipe(
  Command.withDescription("The rules"),
  Command.withSubcommands([
    Command.make("laws").pipe(
      Command.withDescription("The laws"),
      Command.withSubcommands([Command.make("keys").pipe(Command.withDescription("No `a || b` left"))])
    ),
    Command.make("docs", { file: Argument.String("file") }).pipe(Command.withDescription("The documents"))
  ])
)

const appRoot = Command.make("inventory").pipe(
  Command.withDescription("The app's commands"),
  Command.withSubcommands([
    Command.make("db").pipe(
      Command.withDescription("The local database"),
      Command.withSubcommands([
        Command.make("reset").pipe(Command.withDescription("Empties it")),
        Command.make("migrate").pipe(Command.withDescription("Migrates it"))
      ])
    )
  ])
)

const beep = LineTarget.make({
  entry: "packages/tooling/tool/cli/src/bin.main.ts",
  bins: ["beep-cli"],
  tree: helpTreeOf({ root: beepRoot, door: "bun run beep" })
})
const app = LineTarget.make({
  entry: "apps/inventory/cli/src/bin.main.ts",
  bins: [],
  tree: helpTreeOf({ root: appRoot, door: "bun run beep app" })
})
const targets = [beep, app]
const manifests = {
  "": { "db:reset": "bun run --cwd apps/inventory db:reset", build: "turbo run build" },
  "apps/inventory": {
    "db:reset": "bun cli/src/bin.main.ts db reset",
    dev: "bun cli/src/bin.main.ts db migrate && vite"
  }
}

/** Each part's line as a person types it, or "tool" for a part that runs a tool; "none" for a line of tools only. */
const typed = (options: { readonly line: string; readonly folder: string }): ReadonlyArray<string> =>
  O.match(lineRuns({ ...options, targets, manifests }), {
    onNone: () => ["none"],
    onSome: A.map(O.match({ onNone: () => "tool", onSome: (runs) => runs.typed }))
  })

/** A finding's case, as a word. */
const kind = CommandsPageFinding.match({
  LawUnresolved: ({ task }) => `LawUnresolved ${task}`,
  Stale: () => "Stale",
  Written: () => "Written",
  Current: () => "Current"
})

describe("a package.json line", () => {
  it("runs the command its words reach, from the CLI's door, its flags kept and a -- dropped", () => {
    expect(typed({ line: "bun packages/tooling/tool/cli/src/bin.main.ts laws keys --write --", folder: "" })).toEqual([
      "bun run beep laws keys --write"
    ])
    expect(typed({ line: "beep-cli laws keys", folder: "packages/kernel" })).toEqual(["bun run beep laws keys"])
  })

  it("runs what another package's script runs, through bun run --cwd", () => {
    expect(typed({ line: "bun run --cwd apps/inventory db:reset", folder: "" })).toEqual(["bun run beep app db reset"])
  })

  it("is read part by part, and a line of tools runs no command", () => {
    expect(typed({ line: "bun cli/src/bin.main.ts db migrate && vite", folder: "apps/inventory" })).toEqual([
      "bun run beep app db migrate",
      "tool"
    ])
    expect(typed({ line: "turbo run build", folder: "" })).toEqual(["none"])
  })
})

describe("the page's sections", () => {
  it("tables a package.json's scripts by name, each with what the command it runs does", () => {
    const section = scriptsSection({
      source: ScriptsSource.make({ folder: "", heading: "## Root", run: "bun run", before: "", after: "" }),
      targets,
      manifests
    })
    expect(A.map(section.rows, (row) => [row.command, row.does])).toEqual([
      ["`bun run build`", "Runs `turbo run build`"],
      ["`bun run db:reset`", "`bun run beep app db reset`: Empties it"]
    ])
  })

  it("gives a CLI its root's commands, then a section for each group with every command under it", () => {
    const sections = cliSections(beep.tree)
    expect(A.map(sections, (section) => [section.heading, A.map(section.rows, (row) => row.command)])).toEqual([
      ["## `bun run beep`", ["`bun run beep laws`", "`bun run beep docs`"]],
      ["### `bun run beep laws`", ["`bun run beep laws keys`"]]
    ])
  })

  it("names each law with what its command holds, and each law whose line runs no command", () => {
    const { section, unresolved } = lawsSection({
      laws: [
        ["keys:check", "bun src/bin.main.ts laws keys"],
        ["format:check", "oxfmt --check"]
      ],
      folder: "packages/tooling/tool/cli",
      targets,
      heading: "## Laws",
      before: ""
    })
    expect(A.map(section.rows, (row) => [row.command, row.does])).toEqual([["`keys:check`", "No `a || b` left"]])
    expect(unresolved).toEqual([["format:check", "oxfmt --check"]])
  })

  it("writes each table's cells on one line, its pipes escaped, and ends the page with one line break", () => {
    const page = renderPage({ start: "# Start", sections: cliSections(beep.tree), end: "End" })
    expect(page).toContain("| `bun run beep laws keys` | No `a \\|\\| b` left |")
    expect(Str.endsWith("End\n")(page)).toBe(true)
  })

  it("names the first line two texts differ on", () => {
    expect(firstDifferingLine("a\nb\nc", "a\nB\nc")).toBe(2)
    expect(firstDifferingLine("a\nb", "a\nb\nc")).toBe(3)
  })
})

/** A repository with the four package.json files the page reads and one law, `keys:check`, or a second given. */
const repository = (extra: R.ReadonlyRecord<string, string>) => ({
  "turbo.json": json({ tasks: {} }),
  "package.json": json({ workspaces: ["packages/*"], scripts: manifests[""] }),
  "apps/inventory/package.json": json({ scripts: manifests["apps/inventory"] }),
  "apps/model/package.json": json({ scripts: { test: "vitest run" } }),
  "packages/tooling/tool/cli/turbo.json": json({ tasks: { "keys:check": {}, ...extra } }),
  "packages/tooling/tool/cli/package.json": json({
    name: "@beep/repo-cli",
    scripts: { "keys:check": "bun src/bin.main.ts laws keys", ...extra }
  })
})

describe("docs commands", () => {
  it.effect(
    "refuses a missing page, writes it, then holds it, and refuses a law whose line runs no command",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = Effect.fnUntraced(function* (): Effect.fn.Return<
        ReadonlyArray<ReadonlyArray<string>>,
        RepoError,
        Repo
      > {
        const stale = yield* commandsPage({ targets, write: false })
        const written = yield* commandsPage({ targets, write: true })
        const current = yield* commandsPage({ targets, write: false })
        return A.map([stale, written, current], A.map(kind))
      })
      const runs = yield* inTree(repository({}), run())
      expect(runs).toEqual([["Stale"], ["Written"], ["Current"]])
      const tool = yield* inTree(
        repository({ "format:check": "oxfmt --check" }),
        commandsPage({ targets, write: false })
      )
      expect(A.map(tool, kind)).toContain("LawUnresolved format:check")
    })
  )
})

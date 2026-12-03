/**
 * The part of `docs check` that holds `docs/commands.md` to what is generated, and `docs commands --write`, which
 * writes it. The page is written from the three CLIs' help and the `package.json` files it tables
 * (`CommandsPage.rules.ts`); every law's line must run a command of a CLI, so the laws' table names what each holds.
 *
 * No lane edits the page: a command's words change beside the command, the page's own words in
 * `CommandsPage.data.ts` (explorations/merge-conflicts/decisions/2026-12-01-commands-page-generated.md, refined by
 * explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { lawPackageDir, taskNameOf } from "../../Turbo.schema.ts"
import { rootLaws } from "../Check/CheckLaws.command.ts"
import { lawsBefore, lawsHeading, packageScripts, pageEnd, pageStart, rootScripts } from "./CommandsPage.data.ts"
import type { Manifests } from "./CommandsPage.rules.ts"
import {
  cliSections,
  firstDifferingLine,
  lawsSection,
  renderPage,
  rowCount,
  scriptsSection
} from "./CommandsPage.rules.ts"
import type { LineTarget } from "./CommandsPage.schema.ts"
import { CommandsPageFinding } from "./CommandsPage.schema.ts"

/** The page, from the repository's root. */
const page = "docs/commands.md"

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const commandsPageSentence: (finding: CommandsPageFinding) => Line = CommandsPageFinding.match({
  LawUnresolved: ({ task, line }) =>
    err(
      `docs:check FAIL  the law ${task} runs \`${line}\` (${lawPackageDir}/package.json), which is no command of a CLI,\n` +
        `    so ${page} cannot say what it holds. Make its line run its command: bun src/bin.main.ts <group> <command>.`
    ),
  Stale: ({ file, line }) =>
    err(
      `docs:check FAIL  ${file} is not what the CLIs' help makes of it, from line ${line}. It is generated: run\n` +
        "    bun run beep docs commands --write, and change a command's words beside the command, never the page."
    ),
  Written: ({ file, rows }) => out(`docs commands: wrote ${file}, ${rows} rows`),
  Current: ({ file, rows }) =>
    out(`docs:check OK  ${file} is what the CLIs' help and the package.json lines make, ${rows} rows`)
})

/** The scripts of the `package.json` files the page tables, by folder, and the tooling package's. */
const manifestsOf = Effect.fn("CommandsPage.manifests")(function* (): Effect.fn.Return<Manifests, RepoError, Repo> {
  const repo = yield* Repo
  const folders = A.dedupe([rootScripts.folder, lawPackageDir, ...A.map(packageScripts, (source) => source.folder)])
  const read = yield* Effect.forEach(
    folders,
    (folder) =>
      Effect.map(
        repo.json(Manifest)(repo.join(repo.root, folder, "package.json")),
        (manifest): readonly [string, R.ReadonlyRecord<string, string>] => [folder, manifest.scripts]
      ),
    { concurrency: "unbounded" }
  )
  return R.fromEntries(read)
})

/**
 * The page against what is generated from the CLIs' help and the `package.json` lines, and each law's line against
 * the CLIs; with `write`, the page is written when it differs.
 *
 * @param input - The three CLIs with their help, and whether to write the page.
 * @returns The findings: each law whose line runs no command, then the page stale, written or current.
 * @category rules
 */
export const commandsPage = Effect.fn("CommandsPage.check")(function* (input: {
  readonly targets: ReadonlyArray<LineTarget>
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<CommandsPageFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const manifests = yield* manifestsOf()
  const toolingScripts = O.getOrElse(R.get(manifests, lawPackageDir), R.empty<string, string>)
  const lawKeys = yield* rootLaws()
  const laws = A.map(lawKeys, taskNameOf)
  const lawLines = A.map(laws, (task): readonly [string, string] => [
    task,
    O.getOrElse(R.get(toolingScripts, task), () => "")
  ])
  const { section: lawsTable, unresolved } = lawsSection({
    laws: lawLines,
    folder: lawPackageDir,
    targets: input.targets,
    heading: lawsHeading,
    before: lawsBefore
  })
  const sections = [
    scriptsSection({ source: rootScripts, targets: input.targets, manifests }),
    lawsTable,
    ...A.flatMap(input.targets, (target) => cliSections(target.tree)),
    ...A.map(packageScripts, (source) => scriptsSection({ source, targets: input.targets, manifests }))
  ]
  const placement = A.map(unresolved, ([task, line]) => CommandsPageFinding.cases.LawUnresolved.make({ task, line }))
  const generated = renderPage({ start: pageStart, sections, end: pageEnd })
  const file = repo.join(repo.root, page)
  const present = yield* repo.exists(file)
  const committed = present ? yield* repo.text(file) : ""
  const counted = rowCount(sections)
  if (committed === generated) {
    return A.append(placement, CommandsPageFinding.cases.Current.make({ file: page, rows: counted }))
  }
  if (input.write) {
    yield* repo.write(file, generated)
    return A.append(placement, CommandsPageFinding.cases.Written.make({ file: page, rows: counted }))
  }
  return A.append(
    placement,
    CommandsPageFinding.cases.Stale.make({ file: page, line: firstDifferingLine(committed, generated) })
  )
})

/**
 * The workspace manifest inventory, check, preview and scoped metadata repair.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import type { Repo } from "../../Repo.service.ts"
import { identityAt } from "./ManifestIdentity.rules.ts"
import { manifestValue } from "./ManifestMetadata.rules.ts"
import type { ManifestFinding } from "./Manifests.schema.ts"
import type { ManifestWorkspace } from "./Manifests.task.ts"
import { auditManifest, manifestInventory, planManifestRepair, writeManifestRepair } from "./Manifests.task.ts"
import { manifestSurface } from "./Reachability.task.ts"

const preview = Flag.Boolean("preview").pipe(
  Flag.withDescription("Show proposed repairs and review findings without writing"),
  Flag.withDefault(false)
)
const write = Flag.Boolean("write").pipe(
  Flag.withDescription("Apply mechanical repairs within the given workspace paths"),
  Flag.withDefault(false)
)
const inventory = Flag.Boolean("inventory").pipe(
  Flag.withDescription("List root-declared workspaces, ownership and findings"),
  Flag.withDefault(false)
)
const workspace = Flag.String("workspace").pipe(
  Flag.atLeast(0),
  Flag.withDescription(
    "A workspace path or directory prefix from the repository root. May be repeated. Required for --write"
  )
)

const say = (input: { readonly vendored: boolean; readonly finding: ManifestFinding }): string => {
  const { vendored, finding } = input
  return `[${vendored ? "vendor" : "owned"}] ${finding.path} ${finding.field} | expected ${finding.expected} | actual ${finding.actual} | ${finding.remedy}`
}

interface Modes {
  readonly preview: boolean
  readonly write: boolean
  readonly inventory: boolean
  readonly workspace: ReadonlyArray<string>
}

const inventoryLine = (row: ManifestWorkspace) => {
  const identity = identityAt(row.directory)
  const name = row.manifest.pipe(
    O.map((manifest) => manifest["name"]),
    O.getOrUndefined
  )
  const family = identity.pipe(
    O.map((found) => found.family),
    O.getOrElse(() => "unclassified")
  )
  const owner = row.vendored
    ? "vendor refresh"
    : O.exists(identity, (found) => found.releaseManaged === true)
      ? "app release"
      : "private"
  return Console.log(
    `[${row.vendored ? "vendor" : "owned"}] ${row.directory} | ${manifestValue(name)} | ${family} | version owner ${owner}`
  )
}

const reportRepairs = Effect.fn("Manifests.reportRepairs")(function* (input: {
  readonly root: string
  readonly planned: ReadonlyArray<ReturnType<typeof auditManifest> & { readonly row: ManifestWorkspace }>
  readonly write: boolean
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const { root, planned, write } = input
  const verb = write ? "Repaired" : "Would repair"
  const changes = yield* Effect.forEach(
    planned,
    ({ row, edits }) => planManifestRepair({ row, edits }).pipe(Effect.map(O.map((after) => ({ row, edits, after })))),
    { concurrency: 1 }
  )
  const repairs = A.getSomes(changes)
  for (const repair of repairs) {
    if (write) yield* writeManifestRepair({ root, ...repair }).pipe(Effect.scoped)
    const fields = A.join(
      A.map(repair.edits, ({ parent, key }) => (parent === undefined ? key : `${parent}.${key}`)),
      ", "
    )
    yield* Console.log(`${verb} ${repair.row.path} (${fields})`)
  }
  yield* Console.log(`${verb} ${A.length(repairs)} owned workspace manifests.`)
})

const reportSummary = Effect.fn("Manifests.reportSummary")(function* (input: {
  readonly flags: Modes
  readonly selected: ReadonlyArray<ManifestWorkspace>
  readonly issues: ReadonlyArray<{ readonly vendored: boolean }>
}): Effect.fn.Return<void, CheckFailed> {
  const { flags, selected, issues } = input
  const owned = A.length(A.filter(issues, (issue) => !issue.vendored))
  const vendors = A.length(A.filter(selected, (row) => row.vendored))
  yield* Console.log(
    `${flags.write ? "Metadata before repair. " : ""}Workspace manifests: ${A.length(selected)} (${A.length(selected) - vendors} owned, ${vendors} vendor). Owned findings: ${owned}. Vendor findings: ${A.length(issues) - owned}.`
  )
  if (!A.some([flags.preview, flags.write, flags.inventory], (on) => on) && owned > 0)
    return yield* CheckFailed.make({})
})

const run = Effect.fn("Manifests.run")(function* (
  flags: Modes
): Effect.fn.Return<void, RepoError | CheckFailed, Repo | FileSystem.FileSystem> {
  if (A.length(A.filter([flags.preview, flags.write, flags.inventory], (on) => on)) > 1)
    return yield* RepoError.make({
      path: "package.json",
      message: "Use only one of --preview, --write and --inventory."
    })

  const { root, all, selected } = yield* manifestInventory(flags)
  const planned = A.map(selected, (row) => ({ row, ...auditManifest({ row, all }) }))
  const metadata = A.flatMap(planned, ({ row, findings }) =>
    A.map(findings, (finding) => ({ vendored: row.vendored, finding }))
  )
  const surface = flags.write
    ? { rows: [], issues: [] }
    : yield* manifestSurface({
        directories: A.map(
          A.filter(selected, (row) => O.isSome(row.manifest)),
          (row) => row.directory
        ),
        inventory: flags.inventory
      })
  const issues = A.appendAll(
    metadata,
    A.map(surface.issues, (issue) => ({
      vendored: issue.vendored || A.some(selected, (row) => row.directory === issue.directory && row.vendored),
      finding: issue.finding
    }))
  )

  if (flags.inventory) {
    yield* Effect.forEach(selected, inventoryLine, { concurrency: 1, discard: true })
    yield* Effect.forEach(surface.rows, (row) => Console.log(row), { concurrency: 1, discard: true })
  }
  yield* Effect.forEach(issues, (issue) => Console.log(say(issue)), { concurrency: 1, discard: true })

  if (flags.write || flags.preview) yield* reportRepairs({ root, planned, write: flags.write })
  yield* reportSummary({ flags, selected, issues })
})

/**
 * Checks all workspaces by default and writes only within an explicit workspace scope.
 *
 * @category programs
 */
export const manifestsCommand = Command.make("manifests", { preview, write, inventory, workspace }, run).pipe(
  Command.withDescription(
    "Check workspace metadata and public paths. Preview mechanical repairs, list ownership and public paths, or apply metadata repairs to an explicit workspace scope."
  ),
  examples([
    { does: "Check all workspace manifests and fail on owned findings" },
    { words: "--inventory", does: "List the workspaces declared by the root and their ownership" },
    { words: "--preview --workspace packages/drivers", does: "Show the repairs for the drivers without writing" },
    { words: "--write --workspace packages/drivers/d1", does: "Apply mechanical metadata repairs to the D1 workspace" }
  ])
)

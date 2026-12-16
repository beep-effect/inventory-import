/**
 * Inventories the source files a workspace's exports open. Reuses the public-surface law to report illegal drift.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { readPackage } from "../Laws/Internals.check.ts"
import type { Break, InternalsRule } from "../Laws/Internals.schema.ts"
import type { PackageRead, Way } from "../Laws/internal/internalsCode.ts"
import { judgePackage, matchingExport, waysInto } from "../Laws/internal/internalsCode.ts"
import { ManifestFinding } from "./Manifests.schema.ts"

/**
 * A concrete import path and the source file it opens.
 *
 * @category models
 */
export interface ManifestSourceExport {
  /** The source file, relative to the repository root. */
  readonly file: string
  /** The exact or pattern key that wins for this subpath. */
  readonly key: string
  /** The concrete export subpath, including the leading dot. */
  readonly subpath: string
}

const bySubpath = Order.mapInput(Order.String, (entry: Way) => entry.subpath)

/**
 * Lists the concrete subpaths that open existing files under a workspace's `src/`.
 * Like the public-surface law, this considers every declared conditional target.
 *
 * @category programs
 */
export const manifestReachability = (pkg: PackageRead): ReadonlyArray<ManifestSourceExport> => {
  if (O.isNone(pkg.exports)) return []
  const exports = pkg.exports.value
  const sources = A.filter(pkg.files, ({ within }) => Str.startsWith("src/")(within))
  return A.flatMap(sources, ({ path: file, within }) => {
    const ways = waysInto({ exports, within })
    const winning = A.filter(ways, ({ key, subpath }) =>
      O.exists(matchingExport({ exports, subpath }), (match) => match.key === key)
    )
    return A.map(
      A.sort(
        A.dedupeWith(winning, (a, b) => a.subpath === b.subpath),
        bySubpath
      ),
      ({ key, subpath }) => ({ file, key, subpath })
    )
  })
}

const surfaceRules: ReadonlyArray<InternalsRule> = [
  "no-exports",
  "exported-internal",
  "reachable-internal",
  "undenied-internal",
  "dead-key",
  "stray-wildcard",
  "index-key",
  "barrel",
  "reexported-internal",
  "internal-signature",
  "unexported-public"
]

// Read only what identifies a workspace for the law. Package-specific bins and scripts may have other shapes.
class SurfaceIdentity extends S.Opaque<SurfaceIdentity, { readonly brand: unique symbol }>()(
  S.Struct({ name: Manifest.fields.name, beep: Manifest.fields.beep }).pipe(
    $I.annotate("SurfaceIdentity", { description: "The workspace identity used by the export rules" })
  )
) {}

/** An export finding retains the vendor exemption of the individual source file. */
interface SurfaceIssue {
  readonly directory: string
  readonly vendored: boolean
  readonly finding: ManifestFinding
}

const issueOf = (at: Break.Encoded): SurfaceIssue => ({
  directory: at.dir,
  vendored: at.vendored,
  finding: ManifestFinding.make({
    path: at.file,
    field: `exports (${at.rule})`,
    expected: "a public surface consistent with docs/standards/internals.md",
    actual: `line ${at.line}: ${at.detail}`,
    remedy: at.vendored
      ? "Review with the upstream maintainer."
      : `Review the affected imports and source files with bun run beep laws internals --rule ${at.rule} before editing exports.`
  })
})

/**
 * Checks the selected root declarations, including those outside the conventional workspace folders.
 * The rules here use only the package's own exports. Cross-package imports remain the internals law's job.
 *
 * @category programs
 */
export const manifestSurface = Effect.fn("Manifests.manifestSurface")(function* (input: {
  readonly directories: ReadonlyArray<string>
  readonly inventory: boolean
}): Effect.fn.Return<
  {
    readonly rows: ReadonlyArray<string>
    readonly issues: ReadonlyArray<SurfaceIssue>
  },
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const rows = A.empty<string>()
  const issues = A.empty<SurfaceIssue>()
  for (const directory of input.directories) {
    const dir = repo.join(repo.root, directory)
    const read = yield* repo
      .json(SurfaceIdentity)(repo.join(dir, "package.json"))
      .pipe(
        Effect.flatMap((manifest) => readPackage({ dir, manifest })),
        Effect.result
      )
    if (Result.isFailure(read)) {
      issues.push({
        directory,
        vendored: false,
        finding: ManifestFinding.make({
          path: read.failure.path,
          field: "public surface",
          expected: "readable package identity, exports and source files",
          actual: read.failure.message,
          remedy: "Correct the reported input and rerun the public surface check."
        })
      })
      continue
    }
    const pkg = read.success
    const breaks = A.filter(judgePackage({ pkg, offered: [] }), (at) => A.contains(surfaceRules, at.rule))
    issues.push(...A.map(breaks, issueOf))
    if (input.inventory) {
      rows.push(
        ...A.map(
          manifestReachability(pkg),
          ({ file, key, subpath }) => `  ${directory}  ${subpath} → ${file}  (${key})`
        )
      )
    }
  }
  return { rows: A.sort(rows, Order.String), issues }
})

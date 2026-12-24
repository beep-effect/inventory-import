/**
 * `fallow dupes` finds no clone group in the repository. Each group it finds is code written twice: it is consolidated
 * into one shared implementation, or, when a trace shows the two must stay apart, given a reasoned `duplicates.ignore`
 * entry in `.fallowrc.jsonc`.
 *
 * **Details**
 *
 * The law runs fallow's own detector over the whole repository and reads its JSON report, so what it refuses is what
 * `bunx fallow dupes` prints. A fallow that fails, or a report this law cannot read, fails the law too.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

const configFile = ".fallowrc.jsonc"

class CloneInstance extends S.Opaque<CloneInstance, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file the copy is in, from the root" })),
    start_line: S.Int.pipe(S.annotateKey({ description: "The copy's first line" })),
    end_line: S.Int.pipe(S.annotateKey({ description: "The copy's last line" }))
  }).pipe($I.annotate("CloneInstance", { description: "One copy of a clone group's code" }))
) {}

class CloneGroup extends S.Opaque<CloneGroup, { readonly brand: unique symbol }>()(
  S.Struct({
    fingerprint: S.String.pipe(S.annotateKey({ description: "fallow's name for the group, such as dup:fcfbc280" })),
    instances: S.Array(CloneInstance).pipe(S.annotateKey({ description: "Every copy of the group's code" }))
  }).pipe($I.annotate("CloneGroup", { description: "Code fallow found written more than once" }))
) {}

class DupesStats extends S.Opaque<DupesStats, { readonly brand: unique symbol }>()(
  S.Struct({
    total_files: S.Int.pipe(S.annotateKey({ description: "How many files fallow read" })),
    clone_groups: S.Int.pipe(S.annotateKey({ description: "How many clone groups it found" })),
    clone_instances: S.Int.pipe(S.annotateKey({ description: "How many copies the groups hold together" })),
    duplicated_lines: S.Int.pipe(S.annotateKey({ description: "How many lines the copies span" }))
  }).pipe($I.annotate("DupesStats", { description: "The totals of fallow's duplication report" }))
) {}

class DupesReport extends S.Opaque<DupesReport, { readonly brand: unique symbol }>()(
  S.Struct({
    stats: DupesStats.pipe(S.annotateKey({ description: "The report's totals" })),
    clone_groups: S.Array(CloneGroup).pipe(S.annotateKey({ description: "Every clone group fallow found" }))
  }).pipe($I.annotate("DupesReport", { description: "fallow's duplication report, as the law reads it" }))
) {}

const decodeReport = S.decodeUnknownResult(S.fromJsonString(DupesReport))

/**
 * No clone group in the repository, or each one fallow found, or why fallow could not say
 *
 * **Details**
 *
 * What `laws clones` finds: none, with the count of files read; or a refusal with the totals and then each group by
 * its fingerprint and the places of its copies; or that fallow failed or printed a report the law cannot read.
 *
 * @see {@link ClonesFinding.Encoded} for the cases tagged `NoClones` and `Refused` among others
 * @category models
 */
export const ClonesFinding = S.TaggedUnion({
  NoClones: {
    files: S.Int.pipe(S.annotateKey({ description: "How many files fallow read" }))
  },
  Refused: {
    groups: S.Int.pipe(S.annotateKey({ description: "How many clone groups fallow found" })),
    instances: S.Int.pipe(S.annotateKey({ description: "How many copies the groups hold together" })),
    lines: S.Int.pipe(S.annotateKey({ description: "How many lines the copies span" }))
  },
  Group: {
    fingerprint: S.String.pipe(S.annotateKey({ description: "fallow's name for the group" })),
    places: S.String.pipe(S.annotateKey({ description: "Each copy as file:start-end, joined by commas" }))
  },
  FallowFailed: {
    code: S.Int.pipe(S.annotateKey({ description: "The exit code fallow ended with" })),
    why: S.String.pipe(S.annotateKey({ description: "What fallow wrote on standard error" }))
  },
  Unreadable: {
    why: S.String.pipe(S.annotateKey({ description: "Why the report could not be read" }))
  }
}).pipe(
  $I.annotate("ClonesFinding", {
    description: "No clone group in the repository, or each one fallow found, or why fallow could not say"
  })
)

export type ClonesFinding = typeof ClonesFinding.Type
export declare namespace ClonesFinding {
  /**
   * `ClonesFinding` encoded.
   *
   * @see {@link ClonesFinding} for the schema that checks the cases tagged `NoClones` and `Refused` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "NoClones"; readonly files: number }
    | { readonly _tag: "Refused"; readonly groups: number; readonly instances: number; readonly lines: number }
    | { readonly _tag: "Group"; readonly fingerprint: string; readonly places: string }
    | { readonly _tag: "FallowFailed"; readonly code: number; readonly why: string }
    | { readonly _tag: "Unreadable"; readonly why: string }
}

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const clonesSentence: (finding: ClonesFinding) => Line = ClonesFinding.match({
  NoClones: ({ files }) => out(`clones:check OK  fallow dupes finds no clone group (${files} files read)`),
  Refused: ({ groups, instances, lines }) =>
    err(
      `clones:check FAIL  fallow dupes finds ${groups} clone groups (${instances} copies, ${lines} duplicated lines). Consolidate each into one shared implementation; for one a trace shows must stay apart, add a reasoned "duplicates.ignore" entry to ${configFile}:`
    ),
  Group: ({ fingerprint, places }) => err(`  ${fingerprint}  ${places}`),
  FallowFailed: ({ code, why }) => err(`clones:check FAIL  fallow dupes ended with exit code ${code}: ${why}`),
  Unreadable: ({ why }) => err(`clones:check FAIL  fallow dupes printed a report this law cannot read: ${why}`)
})

const placesOf = (group: CloneGroup): string =>
  A.join(
    A.map(group.instances, (copy) => `${copy.file}:${copy.start_line}-${copy.end_line}`),
    ", "
  )

const reportFindings = (report: DupesReport): ReadonlyArray<ClonesFinding> => {
  const { stats } = report
  if (A.isReadonlyArrayEmpty(report.clone_groups)) {
    return [ClonesFinding.cases.NoClones.make({ files: stats.total_files })]
  }
  const groups = A.map(report.clone_groups, (group) =>
    ClonesFinding.cases.Group.make({ fingerprint: group.fingerprint, places: placesOf(group) })
  )
  return A.prepend<ClonesFinding, ClonesFinding>(
    groups,
    ClonesFinding.cases.Refused.make({
      groups: stats.clone_groups,
      instances: stats.clone_instances,
      lines: stats.duplicated_lines
    })
  )
}

/**
 * What fallow's answer to `fallow dupes --format json` says: no clone group, each group it found, or that it failed
 * or wrote JSON that is not its report.
 *
 * @category getters
 */
export const cloneFindings = (answer: {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}): ReadonlyArray<ClonesFinding> => {
  if (answer.code !== 0) {
    return [ClonesFinding.cases.FallowFailed.make({ code: answer.code, why: Str.trim(answer.stderr) })]
  }
  return Result.match(decodeReport(answer.stdout), {
    onSuccess: reportFindings,
    onFailure: (issue) => [ClonesFinding.cases.Unreadable.make({ why: issue.message })]
  })
}

/**
 * Runs `fallow dupes` over the repository and reads what it finds.
 *
 * @category programs
 */
export const clones = Effect.fn("Clones.clones")(function* (): Effect.fn.Return<
  ReadonlyArray<ClonesFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const answer = yield* repo.run("bunx", ["fallow", "dupes", "--format", "json", "--quiet"], {
    env: { FALLOW_TELEMETRY_DISABLED: "1", FALLOW_UPDATE_CHECK: "off" }
  })
  return cloneFindings(answer)
})

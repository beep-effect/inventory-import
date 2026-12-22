/**
 * Plans and applies documentation fixes to the selected packages.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import type { DocPackage } from "./DocExtract.service.ts"
import { DocExtractor } from "./DocExtract.service.ts"
import type { DocFixInput } from "./DocFix.rules.ts"
import { fixCompanions, fixSource } from "./DocFix.rules.ts"
import { reviewInventory } from "./DocInventory.task.ts"
import { reviewSource } from "./DocLoopReview.task.ts"

/**
 * Selects packages by name or by folder relative to the calling process.
 *
 * @category programs
 */
const packagesFor = Effect.fn("Docs.packagesFor")(function* (
  asked: O.Option<string>
): Effect.fn.Return<
  { readonly all: ReadonlyArray<DocPackage>; readonly selected: ReadonlyArray<DocPackage> },
  RepoError,
  Repo | DocExtractor
> {
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const all = yield* extractor.packages
  if (O.isNone(asked)) return { all, selected: all }
  const dir = repo.relative(repo.resolve(asked.value), repo.root)
  const selected = A.filter(all, (pkg) => pkg.name === asked.value || pkg.dir === dir)
  if (A.isReadonlyArrayEmpty(selected))
    return yield* RepoError.make({ path: asked.value, message: "No such documentation package" })
  return { all, selected }
})

/**
 * Plans every selected package's source edits before applying any of them.
 *
 * @category programs
 */
export const fixDocRecords = Effect.fn("Docs.fixRecords")(function* (input: {
  readonly kind: DocFixInput["kind"]
  readonly asked: O.Option<string>
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo | DocExtractor> {
  const { kind, asked, write } = input
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const { all, selected } = yield* packagesFor(asked)
  const workspaceHash = yield* extractor.workspaceHash(all)
  const plans = yield* Effect.forEach(
    selected,
    Effect.fnUntraced(function* (pkg): Effect.fn.Return<
      {
        readonly line: Line
        readonly edits: ReadonlyArray<{ readonly path: string; readonly source: string; readonly next: string }>
      },
      RepoError
    > {
      const packages = [pkg]
      const inputHash = yield* extractor.inputHash({ packages, workspaceHash })
      const model = yield* extractor.model({ packages, generatedAt: O.none(), inputHash })
      const byFile = A.groupBy(model.apis, (api) => api.source.file)
      const documented = A.filter(
        model.modules,
        (module) => kind === "tags" || A.isReadonlyArrayNonEmpty(byFile[module.file] ?? [])
      )
      const modules = yield* Effect.forEach(
        documented,
        Effect.fnUntraced(function* (module): Effect.fn.Return<
          {
            readonly places: number
            readonly removed: number
            readonly left: number
            readonly change: O.Option<{ readonly path: string; readonly source: string; readonly next: string }>
          },
          RepoError
        > {
          const records = byFile[module.file] ?? []
          const path = repo.join(repo.root, module.file)
          const source = yield* repo.text(path)
          const hash = yield* repo.sha256(new TextEncoder().encode(source))
          if (hash !== module.hash)
            return yield* RepoError.make({ path, root: repo.root, message: "Source changed since extraction" })
          const edit = fixSource({ kind, file: module.file, source, records })
          if (O.isSome(edit.problem))
            return yield* RepoError.make({ path, root: repo.root, message: edit.problem.value })
          return {
            places: edit.places,
            removed: edit.removedTwins,
            left: edit.leftTwins.length,
            change: write && source !== edit.text ? O.some({ path, source, next: edit.text }) : O.none()
          }
        }),
        { concurrency: 1 }
      )
      const { places, removed, left } = A.reduce(modules, { places: 0, removed: 0, left: 0 }, (sum, edit) => ({
        places: sum.places + edit.places,
        removed: sum.removed + edit.removed,
        left: sum.left + edit.left
      }))
      return {
        line: out(
          `${pkg.name}  ${places} places ${write ? "changed" : "would change"}${kind === "categories" ? `; ${removed} twin blocks removed; ${left} twin blocks left` : ""}`
        ),
        edits: A.getSomes(A.map(modules, (module) => module.change))
      }
    }),
    { concurrency: 1 }
  )
  for (const { path, source, next } of A.flatMap(plans, (plan) => plan.edits)) {
    if ((yield* repo.text(path)) !== source)
      return yield* RepoError.make({
        path,
        root: repo.root,
        message: "Source changed since planning its documentation edits"
      })
    yield* repo.write(path, next)
  }
  return A.map(plans, (plan) => plan.line)
})

type LinkPlan = { readonly file: string; readonly source: string; readonly text: string }
const companionPlans = Effect.fn("Docs.companionPlans")(function* (input: {
  readonly write: boolean
  readonly files: ReadonlyArray<Omit<Parameters<typeof fixCompanions>[0], "source">>
  readonly sources: Readonly<Record<string, string>>
}): Effect.fn.Return<{ readonly lines: ReadonlyArray<Line>; readonly plans: ReadonlyArray<LinkPlan> }, RepoError> {
  const { sources } = input
  const lines = A.empty<Line>()
  const plans = A.empty<LinkPlan>()
  const action = input.write ? "written" : "proposed"
  const candidates = A.map(input.files, (entry) => ({
    entry,
    missing: A.reduce(entry.exports, 0, (count, api) => count + api.missing.length)
  }))
  for (const { entry, missing } of A.filter(candidates, (candidate) => candidate.missing > 0)) {
    const source = sources[entry.file]
    if (source === undefined) return yield* RepoError.make({ path: entry.file, message: "No source for link edits" })
    const result = fixCompanions({ ...entry, source })
    if (Result.isFailure(result)) return yield* RepoError.make({ path: entry.file, message: result.failure })
    const { places, text } = result.success
    lines.push(out(`${entry.file}  ${places} links ${action}, ${missing - places} left for manual editing`))
    if (places > 0) plans.push({ file: entry.file, source, text })
  }
  return { lines, plans }
})

/**
 * Preview unambiguous local schema links in one package. Recheck source bytes before each write.
 *
 * @category programs
 */
export const fixDocLinks = Effect.fn("Docs.fixLinks")(function* (input: {
  readonly asked: string
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  const repo = yield* Repo
  const { report, sources } = yield* reviewInventory({ asked: O.some(input.asked) })
  const { lines, plans } = yield* companionPlans({ files: report.files, sources, write: input.write })
  for (const plan of input.write ? plans : []) {
    if ((yield* reviewSource(plan.file)) !== plan.source)
      return yield* RepoError.make({ path: plan.file, message: "Source changed since link inventory" })
    yield* repo.write(repo.join(repo.root, plan.file), plan.text)
  }
  return A.isReadonlyArrayEmpty(lines) ? [out(`${input.asked}  no missing companion links`)] : lines
})

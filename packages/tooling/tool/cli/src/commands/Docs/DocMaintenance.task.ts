/**
 * Plans and applies documentation fixes to the selected packages.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import type { DocPackage } from "./DocExtract.service.ts"
import { DocExtractor } from "./DocExtract.service.ts"
import type { DocFixInput } from "./DocFix.rules.ts"
import { fixSource } from "./DocFix.rules.ts"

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
  const lines: Array<Line> = []
  const edits: Array<{ readonly path: string; readonly source: string; readonly next: string }> = []
  const workspaceHash = yield* extractor.workspaceHash(all)
  for (const pkg of selected) {
    const packages = [pkg]
    const inputHash = yield* extractor.inputHash({ packages, workspaceHash })
    const model = yield* extractor.model({ packages, generatedAt: O.none(), inputHash })
    const byFile = A.groupBy(model.apis, (api) => api.source.file)
    let places = 0
    let removed = 0
    let left = 0
    for (const module of model.modules) {
      const records = byFile[module.file] ?? []
      if (kind !== "tags" && A.isReadonlyArrayEmpty(records)) continue
      const path = repo.join(repo.root, module.file)
      const source = yield* repo.text(path)
      const hash = yield* repo.sha256(new TextEncoder().encode(source))
      if (hash !== module.hash)
        return yield* RepoError.make({ path, root: repo.root, message: "Source changed since extraction" })
      const edit = fixSource({ kind, file: module.file, source, records })
      if (O.isSome(edit.problem)) return yield* RepoError.make({ path, root: repo.root, message: edit.problem.value })
      if (write && source !== edit.text) edits.push({ path, source, next: edit.text })
      places += edit.places
      removed += edit.removedTwins
      left += edit.leftTwins.length
    }
    lines.push(
      out(
        `${pkg.name}  ${places} places ${write ? "changed" : "would change"}${kind === "categories" ? `; ${removed} twin blocks removed; ${left} twin blocks left` : ""}`
      )
    )
  }
  for (const { path, source, next } of edits) {
    if ((yield* repo.text(path)) !== source)
      return yield* RepoError.make({
        path,
        root: repo.root,
        message: "Source changed since planning its documentation edits"
      })
    yield* repo.write(path, next)
  }
  return lines
})

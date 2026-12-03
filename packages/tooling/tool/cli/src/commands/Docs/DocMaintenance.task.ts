/**
 * Runs the category and lead checks and their source fixers on package models.
 * Counts for different rules live in separate ledgers so one kind of drift cannot pay for another.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { leadFindings } from "../Laws/DocAnnotationLeads.check.ts"
import { categoryFindings, categoryRules } from "../Laws/DocCategories.check.ts"
import { ledgerAgainst, ledgerOnMain, ledgerPartsIn, readLedger, writeLedger } from "../Laws/internal/ledger.ts"
import type { DocPackage } from "./DocExtract.service.ts"
import { DocExtractor } from "./DocExtract.service.ts"
import { fixSource } from "./DocFix.rules.ts"

/**
 * Selects packages by name or by folder relative to the calling process.
 *
 * @category programs
 */
export const packagesFor = Effect.fn("Docs.packagesFor")(function* (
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
 * Checks the records and their ledger, or writes the first ledger across the workspace.
 *
 * @category programs
 */
export const checkDocRecords = Effect.fn("Docs.checkRecords")(function* (input: {
  readonly kind: "categories" | "leads"
  readonly asked: O.Option<string>
  readonly ledgerOnly: boolean
  readonly initialize: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo | DocExtractor> {
  const { kind, asked, initialize, ledgerOnly } = input
  const extractor = yield* DocExtractor
  const { selected, all } = yield* packagesFor(asked)
  const rules = kind === "categories" ? categoryRules : ["lead"]
  const law = kind === "categories" ? "doc-categories" : "doc-annotation-leads"
  if (initialize && ledgerOnly) return [err("Choose either --ledger-only or --initial-ledger")]
  if (initialize && O.isSome(asked)) return [err("Write the first ledger over every package together")]
  const places: Record<string, Record<string, number>> = {}
  const messages: Record<string, Record<string, Array<string>>> = {}
  for (const rule of rules) {
    places[rule] = {}
    messages[rule] = {}
  }
  const twinCounts = places["twin-words"]
  const twinMessages = messages["twin-words"]
  if (!ledgerOnly) {
    const read = yield* extractor.packageReader
    for (const pkg of selected) {
      const model = yield* read(pkg)
      if (twinCounts && twinMessages) {
        const repo = yield* Repo
        const documentedTwins = A.filter(model.apis, (api) => A.some(api.twins, (twin) => twin.hasBlock))
        for (const [file, records] of R.toEntries(A.groupBy(documentedTwins, (api) => api.source.file))) {
          const source = yield* repo.text(repo.join(repo.root, file))
          const plan = fixSource({ kind, file, source, records })
          if (O.isSome(plan.problem)) return yield* RepoError.make({ path: file, message: plan.problem.value })
          if (A.isReadonlyArrayNonEmpty(plan.leftTwins)) {
            twinCounts[file] = plan.leftTwins.length
            twinMessages[file] = plan.leftTwins
          }
        }
      }
      for (const api of model.apis) {
        for (const hit of kind === "categories" ? categoryFindings(api) : leadFindings(api)) {
          const counts = places[hit.rule]
          const examples = messages[hit.rule]
          if (!counts || !examples) continue
          const file = api.source.file
          counts[file] = (counts[file] ?? 0) + 1
          const lines = examples[file] ?? []
          lines.push(`${api.apiFqn}: ${hit.message}`)
          examples[file] = lines
        }
      }
    }
  }
  const lines: Array<Line> = []
  const allFiles = A.flatMap(all, (pkg) => pkg.files)
  const files = A.flatMap(selected, (pkg) => pkg.files)
  for (const rule of rules) {
    const path = `ledgers/${law}${kind === "categories" ? `-${rule}` : ""}.json`
    const counts = places[rule] ?? {}
    if (initialize) {
      const repo = yield* Repo
      const parts = yield* ledgerPartsIn({ root: repo.root, shard: path })
      if (Result.isFailure(parts)) return [err(parts.failure)]
      if (A.isReadonlyArrayNonEmpty(parts.success.parts))
        return [err(`${path} was already written; lower its entries by hand`)]
      if (yield* ledgerOnMain(path)) return [err(`${path} already belongs to main and can only fall`)]
      yield* writeLedger({ shard: path, ledger: counts })
    } else {
      const result = yield* readLedger(path)
      if (Result.isFailure(result)) return [err(result.failure)]
      const held = result.success
      for (const problem of yield* ledgerAgainst({ path, now: held, files: allFiles })) lines.push(err(problem))
      if (ledgerOnly) {
        lines.push(out(`${path} compared with its Git base`))
        continue
      }
      for (const file of files) {
        if ((held[file] ?? 0) === (counts[file] ?? 0)) continue
        lines.push(err(`${file}: ${counts[file] ?? 0} ${rule} findings, ledger holds ${held[file] ?? 0}`))
        for (const message of messages[rule]?.[file] ?? []) lines.push(err(message))
      }
    }
    lines.push(out(`${law}  ${rule}: ${A.reduce(R.values(counts), 0, (n, m) => n + m)}`))
  }
  return lines
})

/**
 * Reports each package's source edits and writes them only when requested.
 *
 * @category programs
 */
export const fixDocRecords = Effect.fn("Docs.fixRecords")(function* (input: {
  readonly kind: "categories" | "leads"
  readonly asked: O.Option<string>
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo | DocExtractor> {
  const { kind, asked, write } = input
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const { selected } = yield* packagesFor(asked)
  const lines: Array<Line> = []
  const read = yield* extractor.packageReader
  for (const pkg of selected) {
    const model = yield* read(pkg)
    const byFile = A.groupBy(model.apis, (api) => api.source.file)
    let places = 0
    let removed = 0
    let left = 0
    for (const module of model.modules) {
      const records = byFile[module.file]
      if (!records) continue
      const path = repo.join(repo.root, module.file)
      const source = yield* repo.text(path)
      const hash = yield* repo.sha256(new TextEncoder().encode(source))
      if (hash !== module.hash) return yield* RepoError.make({ path, message: "Source changed since extraction" })
      const edit = fixSource({ kind, file: module.file, source, records })
      if (O.isSome(edit.problem)) return yield* RepoError.make({ path, message: edit.problem.value })
      if (write && source !== edit.text) yield* repo.write(path, edit.text)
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
  return lines
})

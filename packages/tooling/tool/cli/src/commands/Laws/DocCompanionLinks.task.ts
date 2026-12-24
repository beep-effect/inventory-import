/**
 * Resolve companion destinations against fresh owner programs. The focused check can
 * prove local directions but leaves dependencies outside its index to the workspace.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { DocApi, DocLink } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution } from "@beep/doc-model/DocModel.schema"

import type { CheckFailed } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import { emit, err } from "../../Report.schema.ts"
import { DocExtractorLive } from "../Docs/DocExtract.service.ts"
import { isInventoryFile } from "../Docs/DocInventory.rules.ts"
import { companionBatches } from "../Docs/DocInventory.task.ts"
import { linkResolver } from "../Docs/DocLinks.rules.ts"
import { companionLinks } from "./DocCompanionLinks.rules.ts"

type Scope = O.Option<ReadonlyArray<string>>
type Batches = Effect.Success<ReturnType<typeof companionBatches>>

const readTags = (apis: ReadonlyArray<DocApi.Encoded>) => {
  const resolve = linkResolver(apis)
  return A.map(apis, (api) => {
    const here = resolve(api)
    const read = (link: DocLink.Encoded) => ({ ...link, resolution: here(link) })
    return { ...api, see: A.map(api.see, (tag) => ({ ...tag, links: A.map(tag.links, read) })) }
  })
}

const incomplete =
  (files: HashSet.HashSet<string>) => (modules: HashMap.HashMap<string, string>) => (api: DocApi.Encoded) =>
    A.some(api.see, (tag) =>
      O.exists(A.head(tag.links), (link) =>
        link.symbol !== null
          ? !HashSet.has(files, link.symbol.file)
          : !DocLinkResolution.guards.Resolved(link.resolution) ||
            !modules.pipe(HashMap.get(link.resolution.apiId), O.contains(api.moduleName))
      )
    )

const affectedIds = (files: Batches[number]["files"]) => {
  const targets = HashSet.fromIterable(
    A.flatMap(files, (entry) =>
      A.flatMap(entry.forwards, (item) => A.map(item.declarations, (declaration) => declaration.file))
    )
  )
  return HashSet.fromIterable(
    A.flatMap(files, (entry) =>
      entry.affected || HashSet.has(targets, entry.file) ? A.map(entry.apis, (api) => api.id) : []
    )
  )
}

const compare = ({ batches, changed }: { readonly batches: Batches; readonly changed: Scope }) => {
  const files = A.flatMap(batches, (batch) => batch.files)
  const indexed = HashSet.fromIterable(A.map(files, (entry) => entry.file))
  const apis = readTags(A.flatMap(files, (entry) => entry.apis))
  const affected = affectedIds(files)
  const directions = A.filter(
    A.flatMap(batches, (batch) => batch.directions),
    ([from, to]) => O.isNone(changed) || HashSet.has(affected, from) || HashSet.has(affected, to)
  )
  const modules = HashMap.fromIterable(A.map(apis, (api) => [api.id, api.moduleName] as const))
  const partial = O.isSome(changed) ? A.filter(apis, incomplete(indexed)(modules)) : []
  const unknown = HashSet.fromIterable(A.map(partial, (api) => api.id))
  const result = companionLinks({
    apis,
    directions: A.filter(directions, ([from]) => !HashSet.has(unknown, from))
  })
  const absent = changed.pipe(
    O.getOrElse(A.empty<string>),
    A.filter((file) => !HashSet.has(indexed, file))
  )
  return {
    ...result,
    deferred: [
      ...result.deferred,
      ...A.flatMap(directions, ([from, to]) => (HashSet.has(unknown, from) ? [{ from, to }] : []))
    ],
    diagnostics: A.flatMap(batches, (batch) => batch.diagnostics),
    absent
  }
}

/**
 * Check both directions in every selected owner. A workspace run rebuilds the whole
 * target index, including modules with no outgoing links.
 *
 * @category programs
 */
export const checkCompanions = (changed: Scope) =>
  DocExtractorLive.pipe(
    Layer.build,
    Effect.flatMap((services) => changed.pipe(companionBatches, Effect.provideContext(services))),
    Effect.map((batches) => compare({ batches, changed })),
    Effect.scoped
  )

type Findings = ReturnType<typeof compare>

const details = ({ missing, duplicates, diagnostics, deferred, absent }: Findings) => [
  ...A.map(
    [...missing, ...duplicates],
    (item) => `${item.file}:${item.offset} ${item.code} ${item.direction} ${item.message}`
  ),
  ...A.map(diagnostics, (item) => `${item.file}:${item.range[0]} deferred ${item.code} ${item.message}`),
  ...A.map(deferred, (item) => `Deferred ${item.from} to ${item.to} until both records and targets are available.`),
  ...A.map(absent, (file) => `Deferred ${file} outside the current inventory.`)
]

/**
 * Print the selected directions and return the evidence for the workspace gate.
 *
 * @category programs
 */
export const reportCompanions = Effect.fn("DocLaw.companions")(function* (input: {
  readonly changed: Scope
  readonly list: boolean
}): Effect.fn.Return<Findings, RepoError, Repo> {
  const result = yield* checkCompanions(input.changed)
  const { missing, duplicates, deferred, diagnostics, absent } = result
  const pending = A.length(deferred) + A.length(diagnostics) + A.length(absent)
  const scope = O.isSome(input.changed) ? "changed owners, other owners deferred to CI" : "workspace"
  yield* Console.log(
    `doc-links companions (${scope}): ${A.length(missing)} missing, ${A.length(duplicates)} repeated, ${pending} deferred.`
  )
  if (input.list) {
    for (const line of details(result)) yield* Console.log(line)
  }
  return result
})

/**
 * Show changed-module advice and identify unavailable evidence for the full check.
 *
 * @category programs
 */
export const changedCompanions = (paths: ReadonlyArray<string>) => {
  const files = A.filter(paths, isInventoryFile)
  return A.isReadonlyArrayEmpty(files)
    ? Effect.void
    : reportCompanions({ changed: O.some(files), list: true }).pipe(
        Effect.asVoid,
        Effect.catchTag("RepoError", (error) =>
          Console.log(`doc-links companions deferred to CI at ${error.path}: ${error.message}`)
        )
      )
}

// Unresolved aliases and barrels are inventory leads. A proven candidate needs both endpoints.
const evidenceProblem = (scan: Findings) => {
  const problem = A.findFirst(scan.diagnostics, (item) =>
    A.contains(
      ["companion-type", "companion-record", "companion-owner", "companion-ambiguous", "companion-module"],
      item.code
    )
  )
  if (O.isSome(problem)) {
    const { file, range, code, message } = problem.value
    return O.some(`${file}:${range[0]} ${code} ${message}`)
  }
  return A.isReadonlyArrayNonEmpty(scan.deferred)
    ? O.some("Missing or ambiguous companion endpoints.")
    : O.none<string>()
}

/**
 * Require both directions of every schema and encoded pair in the current workspace.
 * An incomplete pair cannot establish a passing result.
 *
 * @category programs
 */
export const workspaceCompanions = Effect.fn("DocLaw.workspaceCompanions")(function* (
  list: boolean
): Effect.fn.Return<void, CheckFailed | RepoError, Repo> {
  const scan = yield* reportCompanions({ changed: O.none(), list })
  const problem = evidenceProblem(scan)
  if (O.isSome(problem)) return yield* RepoError.make({ path: "doc-links", message: problem.value })
  yield* emit((gap: Findings["missing"][number]) =>
    err(`${gap.file}:${gap.offset} ${gap.code} ${gap.direction} ${gap.message}`)
  )(scan.missing)
})

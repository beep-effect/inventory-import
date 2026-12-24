/**
 * Named schemas own the operations derived from them and the canonical values they expose.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"

import type { RepoError } from "../../Cli.errors.ts"
import { ContextLayer, UiSystemLayer } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { filesOf as packageFilesOf } from "../CreatePackage/CreatePackage.data.ts"
import { FoundationKind, PackageTarget } from "../CreatePackage/CreatePackage.schema.ts"
import { Template, filesOf } from "../Scratch/ScratchTemplates.data.ts"
import { hashedKitFiles } from "./internal/kit.ts"
import { codeFiles } from "./internal/listed.ts"
import type { SchemaOperationIssue } from "./internal/schemaOperationsCode.ts"
import {
  prepareSchemaOperations,
  readsSchemaOperations,
  scanSchemaOperations,
  schemaAdviceSite
} from "./internal/schemaOperationsCode.ts"
import { isVendoredUi } from "./internal/uiPackages.ts"

const sources = (file: string): boolean => readsSchemaOperations(file) && !isVendoredUi(file)

const words = ({ file, line, message }: SchemaOperationIssue): string => `${file}:${line}  ${message}`

const scratchSources = () =>
  A.flatMap(Template.literals, (template) =>
    A.filterMap(filesOf(template)("schema-operations-sample"), ({ name, text }) => {
      const file = `packages/tooling/tool/cli/template-check/${template}/${name}`
      return sources(file) ? Result.succeed({ file, source: text }) : Result.fail(undefined)
    })
  )

const packageSources = () => {
  const targets: ReadonlyArray<PackageTarget> = [
    ...A.map(ContextLayer.literals, (layer) =>
      PackageTarget.cases.context.make({ context: "example", layer, module: O.some("Example") })
    ),
    ...A.map(UiSystemLayer.literals, (layer) => PackageTarget.cases["ui-system"].make({ name: "example", layer })),
    ...A.map(FoundationKind.literals, (kind) => PackageTarget.cases.foundation.make({ name: "example", kind })),
    PackageTarget.cases.drivers.make({ name: "example" }),
    PackageTarget.cases.tooling.make({ name: "example" })
  ]
  return A.flatMap(targets, (target, index) =>
    A.filterMap(packageFilesOf({ target, description: "Exercise the template." }), ({ path, text }) => {
      const file = `packages/tooling/tool/cli/template-check/create-package/${index}/${path}`
      return sources(file) ? Result.succeed({ file, source: text }) : Result.fail(undefined)
    })
  )
}

/**
 * Read the final text of a patch's candidates with one TypeScript program for this checkout.
 * Keep each hint with the file that owns its line number.
 *
 * @category programs
 */
export const ownershipByFile = Effect.fn("SchemaOperations.byFile")(function* (input: {
  readonly root: string
  readonly files: ReadonlyArray<string>
}): Effect.fn.Return<
  ReadonlyArray<{ readonly file: string; readonly read: () => ReadonlyArray<string> }>,
  RepoError,
  Repo
> {
  const vendored = yield* hashedKitFiles()
  const candidates = prepareSchemaOperations({ ...input, excluded: HashSet.fromIterable(vendored) })
  return A.map(candidates, ({ file, read }) => ({ file, read: () => A.map(read(), words) }))
})

/**
 * An edited file whose schema advice needs a type checker.
 *
 * @category models
 */
export interface AdviceCandidate {
  /** The checkout that holds the file. */
  readonly root: string
  /** The file, from that root. */
  readonly file: string
  /** The file changes the globals of any program it joins, so it needs one of its own. */
  readonly separate: boolean
}

/**
 * Discover the proven ownership problems in an edited file in its own checkout. With `collect`, only hand over the
 * file that needs a type checker: the caller builds one program for a patch, after everything that can refuse.
 *
 * @category programs
 */
export const schemaOperationHints = Effect.fn("SchemaOperations.hints")(function* (input: {
  readonly root: string
  readonly file: string
  readonly source: string
  readonly collect?: (candidate: AdviceCandidate) => void
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  if (!sources(input.file)) return []
  const site = schemaAdviceSite(input)
  if (!site.needed) return []
  if (P.isNotUndefined(input.collect)) {
    input.collect({ root: input.root, file: input.file, separate: site.separate })
    return []
  }
  const hints = yield* ownershipByFile({ root: input.root, files: [input.file] })
  return A.flatMap(hints, (candidate) => candidate.read())
})

/**
 * Check maintained code, tests and the owned rendered experiment templates.
 *
 * @category programs
 */
export const schemaOperations = Effect.fn("SchemaOperations.check")(function* (
  only: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* codeFiles(sources)
  if (Result.isFailure(listed)) {
    return [err(`schema-operations:check FAIL  Git could not list the files: ${listed.failure}`)]
  }
  const vendored = yield* hashedKitFiles()
  const excluded = HashSet.fromIterable(vendored)
  const asked = HashSet.fromIterable(A.map(only, (file) => repo.relative(repo.resolve(repo.cwd, file), repo.root)))
  const selected = A.filter(
    listed.success,
    (file) => !HashSet.has(excluded, file) && (HashSet.size(asked) === 0 || HashSet.has(asked, file))
  )
  const issues = scanSchemaOperations({
    root: repo.root,
    files: selected,
    excluded,
    templates: HashSet.size(asked) === 0 ? [...scratchSources(), ...packageSources()] : []
  })
  return A.match(issues, {
    onEmpty: () => [out("schema-operations:check OK  schema operations and presets use their owners")],
    onNonEmpty: (found) => [
      err("schema-operations:check FAIL  use the schema's own operations and presets"),
      ...A.map(found, (issue) => err(words(issue)))
    ]
  })
})

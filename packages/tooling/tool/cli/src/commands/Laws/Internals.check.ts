/**
 * `laws internals`: the reader of the public surface. It reads every workspace's `exports`, every file under its
 * `src/` and `test/` (and an app's `cli/src/` and `cli/test/`) and what each imports, and reports each place that
 * breaks a rule of docs/standards/internals.md (PS-1 to PS-14) by rule, package, file and line, vendored files
 * included: their breaks go into the upstream note. It refuses nothing, so every line goes to standard output and the
 * command ends well whatever it finds.
 *
 * The judging is `internal/internalsCode.ts`; this file reads the folders and counts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import type { Break } from "./Internals.schema.ts"
import { FileClass, InternalsFinding, InternalsRule } from "./Internals.schema.ts"
import { isVendored, layerOf } from "./Kinds.schema.ts"
import type { FileRead, PackageRead } from "./internal/internalsCode.ts"
import { isInternalPath, judgePackage, readLinks, readSignatures, targetsOf } from "./internal/internalsCode.ts"
import { isVendoredUi, uiPackageOf } from "./internal/uiPackages.ts"

/**
 * The manifest fields that declare imports and runnable entry points.
 *
 * @category schemas
 */
export class ExportsField extends S.Opaque<ExportsField, { readonly brand: unique symbol }>()(
  S.Struct({
    bin: S.Union([S.String, S.Record(S.String, S.String)]).pipe(
      S.annotateKey({ description: "The executable entry point or names and paths of executable entry points" }),
      S.OptionFromOptionalKey
    ),
    exports: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "The export map, entry to target; absent when the package closes nothing" }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("ExportsField", { description: "The manifest fields that declare imports and executable entries" })
  )
) {}

/** The encoded value of `ExportsField`, written out. */
export declare namespace ExportsField {
  export interface Encoded {
    readonly bin?: string | { readonly [x: string]: string }
    readonly exports?: { readonly [x: string]: unknown }
  }
}

/** What the command is asked to print beside the breaks. */
export interface InternalsOptions {
  /** One rule's breaks only; every rule's when none. */
  readonly rule: O.Option<InternalsRule>
  /** A line for each workspace. */
  readonly workspaces: boolean
  /** A line for each file. */
  readonly files: boolean
}

const isCode = (file: string): boolean => /\.[cm]?[jt]sx?$/.test(file)

const isTest = (within: string): boolean =>
  A.contains(Str.split("/")(within), "test") || /\.test\.[cm]?tsx?$/.test(within)

/** The folders of a workspace that hold its code: its own, and those of the CLI an app keeps beside them. */
const codeFolders = ["src", "test", "cli/src", "cli/test"]

/** What a file is to its package: the first of test, generated, vendored, internal, public that fits. */
const classOf = (input: { readonly within: string; readonly vendored: boolean }): FileClass =>
  isTest(input.within)
    ? FileClass.Enum.Test
    : A.contains(Str.split("/")(input.within), "generated")
      ? FileClass.Enum.Generated
      : input.vendored
        ? FileClass.Enum.Vendored
        : isInternalPath(input.within)
          ? FileClass.Enum.Internal
          : FileClass.Enum.Public

const readPackage = Effect.fn("Internals.readPackage")(function* (
  workspace: Workspace
): Effect.fn.Return<PackageRead, RepoError, Repo> {
  const repo = yield* Repo
  const dir = repo.relative(workspace.dir, repo.root)
  const manifestFile = repo.join(workspace.dir, "package.json")
  const manifest = yield* repo.text(manifestFile)
  const field = yield* repo.json(ExportsField)(manifestFile)
  const family = O.flatMap(workspace.manifest.beep, (block) => block.family)
  const declared = O.flatMap(workspace.manifest.beep, (block) => block.layer)
  const layer = layerOf({ dir, family, layer: declared })
  const listed = yield* Effect.forEach(codeFolders, (folder) => repo.files(repo.join(workspace.dir, folder)), {
    concurrency: 1
  })
  const files = yield* Effect.forEach(
    A.flatten(listed),
    Effect.fnUntraced(function* (file): Effect.fn.Return<FileRead, RepoError> {
      const path = repo.relative(file, repo.root)
      const within = repo.relative(file, workspace.dir)
      const code = isCode(file)
      const source = code ? yield* repo.text(file) : ""
      const vendored = isVendored(source) || isVendoredUi(path)
      return {
        path,
        within,
        is: classOf({ within, vendored }),
        code,
        vendored,
        links: code ? readLinks({ file, source }) : [],
        signatures: code ? readSignatures({ file, source }) : []
      }
    }),
    { concurrency: 1 }
  )
  const exact = A.flatMap(
    R.toEntries(O.getOrElse(field.exports, (): Readonly<Record<string, unknown>> => ({}))),
    ([key, value]) =>
      Str.includes("*")(key) ? [] : A.map(A.filter(targetsOf(value), P.isString), (target) => ({ key, target }))
  )
  const missing = yield* Effect.filter(
    exact,
    ({ target }) => Effect.map(repo.exists(repo.join(workspace.dir, target)), (there) => !there),
    { concurrency: 1 }
  )
  const hostEntry = "src/bin.main.ts"
  const hostProgram =
    O.contains(layer, "host") &&
    A.some(files, (file) => file.code && file.within === hostEntry) &&
    O.exists(field.bin, (bin) => {
      const entries = P.isString(bin) ? [bin] : R.values(bin)
      return (
        A.isReadonlyArrayNonEmpty(entries) &&
        A.every(entries, (target) => target === hostEntry || target === `./${hostEntry}`)
      )
    }) &&
    O.exists(field.exports, (exports) =>
      A.every(
        R.toEntries(exports),
        ([key, target]) =>
          (key === "./package.json" && target === "./package.json") || A.isReadonlyArrayEmpty(targetsOf(target))
      )
    )
  return {
    dir,
    name: workspace.manifest.name,
    exports: field.exports,
    manifest,
    layer,
    hostProgram,
    ui: !O.contains(layer, "app") && O.isSome(uiPackageOf({ dir, family, layer: declared })),
    vendored: yield* repo.exists(repo.join(workspace.dir, "vendor.json")),
    missing: A.dedupe(A.map(missing, ({ key }) => key)),
    files
  }
})

const countOf = (input: { readonly files: ReadonlyArray<FileRead>; readonly is: FileClass }): number =>
  A.length(A.filter(input.files, (file) => file.is === input.is))

const classCounts = (files: ReadonlyArray<FileRead>) => ({
  files: A.length(files),
  open: countOf({ files, is: FileClass.Enum.Public }),
  internal: countOf({ files, is: FileClass.Enum.Internal }),
  test: countOf({ files, is: FileClass.Enum.Test }),
  vendored: countOf({ files, is: FileClass.Enum.Vendored }),
  generated: countOf({ files, is: FileClass.Enum.Generated })
})

const ruleAt = (rule: InternalsRule): number =>
  O.getOrElse(
    A.findFirstIndex(InternalsRule.literals, (one) => one === rule),
    () => 0
  )

const byPlace: Order.Order<Break> = Order.combineAll([
  Order.mapInput(Order.Number, (found: Break) => ruleAt(found.rule)),
  Order.mapInput(Order.String, (found: Break) => found.file),
  Order.mapInput(Order.Number, (found: Break) => found.line),
  Order.mapInput(Order.String, (found: Break) => found.detail)
])

const byDir: Order.Order<PackageRead> = Order.mapInput(Order.String, (pkg: PackageRead) => pkg.dir)

const workspaceLine = (pkg: PackageRead): InternalsFinding => {
  const entries = O.map(pkg.exports, R.toEntries)
  const wild = O.map(entries, (all) =>
    A.length(A.filter(all, ([key, value]) => Str.includes("*")(key) && A.isReadonlyArrayNonEmpty(targetsOf(value))))
  )
  const denied = O.map(entries, (all) => A.length(A.filter(all, ([, value]) => P.isNull(value))))
  return InternalsFinding.cases.Workspace.make({
    dir: pkg.dir,
    keys: O.getOrElse(O.map(entries, A.length), () => -1),
    wild: O.getOrElse(wild, () => 0),
    denied: O.getOrElse(denied, () => 0),
    ...classCounts(pkg.files)
  })
}

/**
 * Reads every workspace and reports each place that breaks a rule, after what was read and a count for each rule
 * broken.
 *
 * @category rules
 */
export const internals = Effect.fn("Internals.internals")(function* (
  options: InternalsOptions
): Effect.fn.Return<ReadonlyArray<InternalsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const read = yield* Effect.forEach(workspaces, readPackage, { concurrency: 1 })
  const packages = A.sort(read, byDir)
  const offered = A.flatMap(packages, (pkg) => A.map(O.toArray(pkg.name), (name) => ({ name, exports: pkg.exports })))
  const every = A.flatMap(packages, (pkg) => judgePackage({ pkg, offered }))
  const breaks = A.sort(
    A.filter(every, (found) => O.isNone(options.rule) || O.contains(options.rule, found.rule)),
    byPlace
  )
  const files = A.flatMap(packages, (pkg) => pkg.files)
  const tallies = A.flatMap(InternalsRule.literals, (rule) => {
    const of = A.filter(breaks, (found) => found.rule === rule)
    return A.isReadonlyArrayEmpty(of)
      ? A.empty<InternalsFinding>()
      : A.of<InternalsFinding>(
          InternalsFinding.cases.Tally.make({
            rule,
            count: A.length(of),
            vendored: A.length(A.filter(of, (found) => found.vendored))
          })
        )
  })
  return A.flatten<ReadonlyArray<ReadonlyArray<InternalsFinding>>>([
    [InternalsFinding.cases.Read.make({ workspaces: A.length(packages), ...classCounts(files) })],
    tallies,
    A.map(breaks, (at) => InternalsFinding.cases.Broken.make({ at })),
    options.workspaces ? A.map(packages, workspaceLine) : [],
    options.files ? A.map(files, (file) => InternalsFinding.cases.File.make({ file: file.path, is: file.is })) : []
  ])
})

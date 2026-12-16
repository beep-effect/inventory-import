/**
 * Find concrete package imports using current exports, compiler documentation and workspace policy.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { DocModel } from "@beep/doc-model/DocModel.schema"
import { UnknownValue } from "@beep/schema/Wire"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { relativePath } from "../CreatePackage/PublicModule.rules.ts"
import { consumerResolver } from "../CreatePackage/PublicModuleVerification.task.ts"
import { isInternalPath, matchingExport, waysInto } from "../Laws/internal/internalsCode.ts"
import { DocExtractor } from "./DocExtract.service.ts"
import { lookupModel } from "./DocModel.task.ts"
import type { LookupAccess, LookupWorkspace } from "./LookupPolicy.rules.ts"
import { accessFor } from "./LookupPolicy.rules.ts"

/**
 * Arguments shared by text and JSON lookup.
 *
 * @category models
 */
export interface LookupOptions {
  readonly query: string
  readonly package: string
  readonly caller: O.Option<string>
  readonly from: O.Option<string>
  readonly limit: number
  readonly all: boolean
}

interface PublicPath {
  readonly specifier: string
  readonly source: string
}

interface LookupSymbol {
  readonly name: string
  readonly kind: "value" | "type"
  readonly alsoType: boolean
}

interface LookupMatch {
  readonly specifier: string | null
  readonly source: string
  readonly purpose: string | null
  readonly matchedBy: "path" | "symbol" | "member" | "prose"
  readonly symbols: ReadonlyArray<LookupSymbol>
  readonly matchingMembers: ReadonlyArray<string>
  readonly caller: LookupAccess
}

/**
 * The same ordered matches and count in either output format.
 *
 * @category models
 */
export interface LookupResult {
  readonly version: 1
  readonly query: string
  readonly package: string
  readonly caller: string | null
  readonly from: string | null
  readonly total: number
  readonly ambiguous: boolean
  readonly results: ReadonlyArray<LookupMatch>
}

const safePath = (path: string): boolean => relativePath(path) && !isInternalPath(path)

// Read the active ESM branch. Require a single source path for both runtime and the compiler's types.
const runtimeTarget = (value: unknown): O.Option<string> => {
  if (P.isString(value)) return O.some(value)
  if (!P.isObject(value) || A.isArray(value)) return O.none()
  return O.flatMap(
    A.findFirst(R.toEntries(value), ([condition]) =>
      A.contains(["default", "import", "node", "node-addons"], condition)
    ),
    ([, target]) => runtimeTarget(target)
  )
}

const publicPaths = (input: {
  readonly repo: Repo["Service"]
  readonly target: LookupWorkspace
  readonly files: ReadonlyArray<string>
}): ReadonlyArray<PublicPath> => {
  const { files, repo, target } = input
  const exports = target.workspace.manifest.exports
  const resolves = consumerResolver({
    root: repo.root,
    packageDir: target.workspace.dir,
    packageName: target.name
  })
  return A.flatMap(files, (source) => {
    const within = Str.slice(target.directory.length + 1)(source)
    if (!safePath(within)) return []
    const paths = A.dedupe(A.map(waysInto({ exports, within }), (way) => way.subpath))
    return A.filterMap(
      paths,
      Filter.fromPredicateOption((subpath) => {
        const root = subpath === "."
        const key = Str.slice(2)(subpath)
        if (!root && (!Str.startsWith("./")(subpath) || !safePath(key))) return O.none()
        const specifier = root ? target.name : `${target.name}/${key}`
        const selected = O.flatMap(matchingExport({ exports, subpath }), ({ value, taken }) =>
          O.map(runtimeTarget(value), Str.replaceAll("*", taken))
        )
        return O.contains(selected, `./${within}`) && resolves(specifier) === repo.join(repo.root, source)
          ? O.some({ specifier, source })
          : O.none()
      })
    )
  })
}

const terms = (text: string): ReadonlyArray<string> =>
  A.map(
    A.fromIterable(Str.matchAll(/[\p{L}\p{N}_$]+/gu)(Str.toLowerCase(Str.replace(/([a-z])([A-Z])/g, "$1 $2")(text)))),
    (match) => match[0]
  )

const namedPath = (input: PublicPath & { readonly query: string; readonly package: string }): boolean => {
  const { query, source, specifier } = input
  const path = Str.slice(input.package.length + 1)(specifier)
  const filename = O.getOrElse(A.last(Str.split("/")(source)), () => source)
  const stem = Str.replace(/\.tsx?$/, "")(filename)
  return A.contains([specifier, path, source, filename, stem], Str.replace(/^\.\//, "")(query))
}

const rank = (match: LookupMatch["matchedBy"]): number =>
  A.findFirstIndex(["path", "symbol", "member", "prose"], (kind) => kind === match).pipe(O.getOrElse(() => 4))

const proseScore = ({
  path,
  purpose,
  apis,
  query,
  target
}: {
  readonly path: PublicPath
  readonly purpose: string | null
  readonly apis: DocModel.Encoded["apis"]
  readonly query: string
  readonly target: LookupWorkspace
}): number => {
  const searchable = A.dedupe(
    terms(
      A.join(
        [
          path.specifier,
          path.source,
          purpose ?? "",
          ...A.map(
            apis,
            ({ apiName, description }) => `${apiName} ${description.whenToUse ?? ""} ${description.lead ?? ""}`
          )
        ],
        " "
      )
    )
  )
  const words = A.filter(
    A.dedupe(terms(query)),
    (word) => !A.contains(["a", "an", "for", "the", "to", "in", "with", "and"], word)
  )
  const focused = A.dedupe(terms(`${Str.slice(target.name.length)(path.specifier)} ${purpose ?? ""}`))
  return A.reduce(
    words,
    0,
    (score, word) => score + (A.contains(focused, word) ? 3 : A.contains(searchable, word) ? 1 : 0)
  )
}

const matchKind = (input: {
  readonly path: boolean
  readonly symbol: boolean
  readonly member: boolean
}): LookupMatch["matchedBy"] => {
  if (input.path) return "path"
  if (input.symbol) return "symbol"
  return input.member ? "member" : "prose"
}

const matches = (input: {
  readonly path: PublicPath
  readonly model: DocModel.Encoded
  readonly query: string
  readonly target: LookupWorkspace
  readonly caller: O.Option<LookupWorkspace>
  readonly asked: O.Option<string>
  readonly from: O.Option<string>
}): O.Option<{ readonly match: LookupMatch; readonly relevance: number; readonly path: string }> => {
  const { path, model, query, target } = input
  const module = A.findFirst(
    model.modules,
    (module) => module.file === path.source && module.packageName === target.name
  )
  const apis = A.filter(
    model.apis,
    (api) => api.source.file === path.source && O.exists(module, ({ moduleName }) => moduleName === api.moduleName)
  )
  // The extractor marks roots against its preferred module name. The resolver above also verifies other export aliases.
  const roots = A.filter(apis, (api) => api.scope === "RootDeclaration" && api.bucket !== null)
  const exact = A.filter(roots, (api) => api.apiName === query || api.apiFqn === query)
  const members = A.filter(
    apis,
    (api) =>
      api.scope !== "RootDeclaration" && (api.apiName === query || api.apiFqn === query || api.localName === query)
  )
  const sections = O.map(module, (module) => module.description)
  const use = O.flatMap(sections, ({ whenToUse, lead }) => O.fromNullishOr(whenToUse ?? lead))
  const exactPurpose = A.findFirst(exact, (api) => api.description.whenToUse !== null || api.description.lead !== null)
  const purpose = use.pipe(
    O.orElse(() =>
      O.flatMap(exactPurpose, ({ description }) => O.fromNullishOr(description.whenToUse ?? description.lead))
    ),
    O.getOrNull
  )
  const relevance = proseScore({ path, purpose, apis, query, target })
  const matchedBy = matchKind({
    path: namedPath({ ...path, query, package: target.name }),
    symbol: A.isReadonlyArrayNonEmpty(exact),
    member: A.isReadonlyArrayNonEmpty(members)
  })
  if (matchedBy === "prose" && (relevance === 0 || Str.includes("/")(query))) return O.none()
  const caller = accessFor({ caller: input.caller, asked: input.asked, file: input.from, target, ...path })
  const visible = A.contains(["allowed", "caller-unspecified", "missing-dependency"], caller.status)
  const symbols = A.dedupeWith<LookupSymbol>(
    A.map(roots, (api): LookupSymbol => ({
      name: api.apiName,
      kind: api.bucket === "Type" ? "type" : "value",
      alsoType: api.form === "Class" || A.some(api.twins, (twin) => twin.form === "Type" || twin.form === "Interface")
    })),
    (a, b) => a.name === b.name && a.kind === b.kind
  )
  return O.some({
    match: {
      specifier: visible ? path.specifier : null,
      source: path.source,
      purpose,
      matchedBy,
      symbols,
      matchingMembers: A.dedupe(A.map(members, (api) => api.apiName)),
      caller
    },
    relevance,
    path: path.specifier
  })
}

const callerFile = ({
  options,
  repo,
  caller,
  workspaces
}: {
  readonly options: LookupOptions
  readonly repo: Repo["Service"]
  readonly caller: O.Option<LookupWorkspace>
  readonly workspaces: ReadonlyArray<LookupWorkspace>
}): Effect.Effect<O.Option<string>, RepoError> => {
  if (O.isSome(options.from) && O.isNone(options.caller))
    return RepoError.make({ path: options.from.value, message: "--from requires --caller." })
  const from = O.map(options.from, (file) => repo.relative(repo.resolve(repo.root, file), repo.root))
  if (
    O.isSome(from) &&
    O.isSome(caller) &&
    (!Str.startsWith(`${caller.value.directory}/`)(from.value) ||
      A.some(
        workspaces,
        (other) =>
          other.directory !== caller.value.directory &&
          Str.startsWith(`${caller.value.directory}/`)(other.directory) &&
          Str.startsWith(`${other.directory}/`)(from.value)
      ))
  )
    return RepoError.make({ path: from.value, message: "--from must name a file in the caller workspace." })
  return Effect.succeed(from)
}

/**
 * Read the current repository, verify concrete paths, and return the best matches.
 *
 * @category programs
 */
export const packageLookup = Effect.fn("Docs.packageLookup")(function* (
  options: LookupOptions
): Effect.fn.Return<LookupResult, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const current = yield* repo.workspaces
  const workspaces = A.map(current, (workspace): LookupWorkspace => {
    const directory = repo.relative(workspace.dir, repo.root)
    return { workspace, directory, name: O.getOrElse(workspace.manifest.name, () => directory) }
  })
  const workspaceNamed = (name: string) =>
    A.findFirst(
      workspaces,
      (workspace) =>
        workspace.name === name || workspace.directory === repo.relative(repo.resolve(repo.root, name), repo.root)
    )
  const target = workspaceNamed(options.package)
  if (O.isNone(target))
    return yield* RepoError.make({
      path: options.package,
      message: "Give a workspace package name or its repository-relative directory."
    })
  const all = yield* extractor.packages
  const chosen = A.findFirst(all, (pkg) => pkg.dir === target.value.directory)
  if (O.isNone(chosen))
    return yield* RepoError.make({
      path: target.value.directory,
      message: "Lookup needs a package with a TypeScript documentation model."
    })
  const caller = O.flatMap(options.caller, workspaceNamed)
  const from = yield* callerFile({ options, repo, caller, workspaces })
  const paths = yield* Effect.try({
    try: () => publicPaths({ repo, target: target.value, files: chosen.value.files }),
    catch: () =>
      RepoError.make({ path: target.value.directory, message: "Could not resolve this workspace's current exports." })
  })
  const query = Str.trim(options.query)
  const model = A.isReadonlyArrayEmpty(paths)
    ? O.none()
    : yield* lookupModel({ all, target: chosen.value }).pipe(
        Effect.flatMap(DocModel.encodeEffect),
        Effect.mapError((error) => RepoError.make({ path: target.value.directory, message: error.message })),
        Effect.asSome
      )
  const found = O.match(model, {
    onNone: () => [],
    onSome: (model) =>
      A.filterMap(
        paths,
        Filter.fromPredicateOption((path) =>
          matches({ model, path, query, target: target.value, caller, asked: options.caller, from })
        )
      )
  })
  type RankedMatch = (typeof found)[number]
  const sorted = A.sort(
    found,
    Order.combineAll([
      Order.mapInput(Order.Number, (found: RankedMatch) => rank(found.match.matchedBy)),
      Order.mapInput(Order.flip(Order.Number), (found: RankedMatch) => found.relevance),
      Order.mapInput(Order.String, (found: RankedMatch) => found.path)
    ])
  )
  const first = A.head(sorted)
  const ambiguous = O.exists(
    first,
    ({ match }) =>
      match.matchedBy !== "prose" &&
      A.some(
        A.drop(sorted, 1),
        (other) => other.match.matchedBy === match.matchedBy && other.match.source !== match.source
      )
  )
  return {
    version: 1,
    query,
    package: target.value.name,
    caller: caller.pipe(
      O.map(({ name }) => name),
      O.orElse(() => options.caller),
      O.getOrNull
    ),
    from: O.getOrNull(from),
    total: A.length(sorted),
    ambiguous,
    results: A.map(options.all ? sorted : A.take(sorted, options.limit), ({ match }) => match)
  }
})

/**
 * Render the lookup result in concise text, with the same data and order as JSON.
 *
 * @category converting
 */
export const lookupText = (result: LookupResult): ReadonlyArray<Line> => {
  const header = `${A.length(result.results)} of ${result.total} matches in ${result.package}${result.ambiguous ? " (ambiguous)" : ""}`
  return [
    out(header),
    ...A.flatMap(result.results, (match) => [
      out(`${match.specifier ?? "Import unavailable"}  ${match.source}  (${match.matchedBy})`),
      out(`  ${match.caller.status} — ${match.caller.reason}`),
      ...(match.purpose === null ? [] : [out(`  ${match.purpose}`)]),
      ...(A.isReadonlyArrayEmpty(match.symbols)
        ? []
        : [
            out(
              `  Exports: ${A.join(
                A.map(match.symbols, ({ name, kind, alsoType }) =>
                  kind === "type" ? `type ${name}` : alsoType ? `${name} (value and type)` : name
                ),
                ", "
              )}`
            )
          ]),
      ...(A.isReadonlyArrayEmpty(match.matchingMembers)
        ? []
        : [out(`  Matching members: ${A.join(match.matchingMembers, ", ")}`)])
    ])
  ]
}

/**
 * Encode the versioned output for JSON consumers.
 *
 * @category converting
 */
export const lookupJson = (result: LookupResult): Effect.Effect<ReadonlyArray<Line>, RepoError> =>
  UnknownValue.FromJson.encodeUnknownEffect(result).pipe(
    Effect.mapBoth({
      onSuccess: (json) => [out(json)],
      onFailure: (error) => RepoError.make({ path: "docs lookup", message: error.message })
    })
  )

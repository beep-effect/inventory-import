/**
 * Repository sources used to generate documentation examples and encoded-type comparisons, and the one walk over the
 * packages both writers make.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../../../Cli.errors.ts"
import { Repo } from "../../../Repo.service.ts"
import { readEntries, readLine } from "../../../Text.schema.ts"
import { shapesLeftOut } from "../Shapes.check.ts"
import { hashedKitFiles } from "./kit.ts"

/**
 * The sources git sees, by package.
 *
 * @category models
 */
export interface PackageSources {
  readonly tracked: ReadonlyArray<string>
  readonly everyPackage: ReadonlyArray<string>
  readonly sourcesFor: (folder: string) => ReadonlyArray<string>
}

const isSource = (file: string): boolean => O.isSome(Str.match(/\.tsx?$/)(file)) && !Str.endsWith(".d.ts")(file)

/**
 * Lists the package folders git sees and their TypeScript sources. A file under a nested
 * package belongs to that package even when an outer package contains it in its src folder.
 *
 * @category programs
 */
export const generatedTestSources = Effect.fn("GeneratedTests.sources")(function* (): Effect.fn.Return<
  Result.Result<PackageSources, string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const git = yield* repo.run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate"])
  if (git.code !== 0) {
    const why = yield* readLine(git.stderr)
    return Result.fail(why)
  }
  const hashed = yield* hashedKitFiles()
  const entries = yield* readEntries(git.stdout)
  const tracked = A.filter(
    entries,
    (file) => !A.some(shapesLeftOut, (path) => Str.startsWith(path)(file)) && !A.contains(hashed, file)
  )
  const everyPackage = A.sort(
    A.flatMap(tracked, (file) =>
      Str.endsWith("/package.json")(file) ? [Str.slice(0, file.length - "/package.json".length)(file)] : []
    ),
    Order.String
  )
  const ownerOf = (file: string) => A.findLast(everyPackage, (folder) => Str.startsWith(`${folder}/`)(file))
  // Every source under its owner's src folder, asked once a file: a run over all packages lists them once.
  const byOwner = A.groupBy(
    A.filterMap(
      A.filter(tracked, isSource),
      Filter.fromPredicateOption((file) =>
        ownerOf(file).pipe(
          O.filter((folder) => Str.startsWith(`${folder}/src/`)(file)),
          O.map((folder) => ({ file, folder }))
        )
      )
    ),
    (source) => source.folder
  )
  const sourcesFor = (folder: string): ReadonlyArray<string> =>
    O.match(R.get(byOwner, folder), { onNone: A.empty<string>, onSome: A.map((source) => source.file) })
  return Result.succeed({ tracked, everyPackage, sourcesFor })
})

/**
 * The package sources and the packages a run asked for: every package, or the one `only` names, as a folder from the
 * root. A listing git refuses is `unlisted` with git's words, and a folder that is no package is `noPackage`.
 *
 * @category programs
 */
export const askedSources = Effect.fnUntraced(function* <Refused>(asked: {
  readonly only: O.Option<string>
  readonly unlisted: (why: string) => Refused
  readonly noPackage: (folder: string) => Refused
}): Effect.fn.Return<
  Result.Result<{ readonly sources: PackageSources; readonly packages: ReadonlyArray<string> }, Refused>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const only = O.map(asked.only, (folder) => repo.relative(repo.resolve(folder), repo.root))
  const inventory = yield* generatedTestSources()
  if (Result.isFailure(inventory)) return Result.fail(asked.unlisted(inventory.failure))
  const sources = inventory.success
  if (O.isSome(only) && !A.contains(sources.everyPackage, only.value)) return Result.fail(asked.noPackage(only.value))
  return Result.succeed({ sources, packages: O.match(only, { onNone: () => sources.everyPackage, onSome: A.of }) })
})

/** How many packages are read side by side. */
const packagesAtOnce = 4

/**
 * Each package's findings, in the packages' order. A package that cannot be read gives the finding `unread` makes of
 * the file that stopped it, so it hides no other package's findings and stops no other package's files.
 *
 * @category programs
 */
export const eachPackage = Effect.fnUntraced(function* <Finding>(input: {
  readonly packages: ReadonlyArray<string>
  readonly findingsOf: (folder: string) => Effect.Effect<ReadonlyArray<Finding>, RepoError, Repo>
  readonly unread: (stopped: { readonly path: string; readonly why: string }) => Finding
}): Effect.fn.Return<ReadonlyArray<Finding>, never, Repo> {
  const repo = yield* Repo
  const found = yield* Effect.forEach(
    input.packages,
    (folder) =>
      input.findingsOf(folder).pipe(
        Effect.catchTag("RepoError", (failure) =>
          Effect.succeed<ReadonlyArray<Finding>>([
            input.unread({
              path: repo.relative(repo.resolve(repo.root, failure.path), repo.root),
              why: failure.message
            })
          ])
        )
      ),
    { concurrency: packagesAtOnce }
  )
  return A.flatten(found)
})

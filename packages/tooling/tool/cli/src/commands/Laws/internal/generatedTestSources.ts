/**
 * Repository sources used to generate documentation examples and encoded-type comparisons.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../../../Cli.errors.ts"
import { Repo } from "../../../Repo.service.ts"
import { readEntries, readLine } from "../../../Text.schema.ts"
import { shapesLeftOut } from "../Shapes.check.ts"
import { hashedKitFiles } from "./kit.ts"

interface PackageSources {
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
  const sourcesFor = (folder: string) =>
    A.filter(
      tracked,
      (file) => Str.startsWith(`${folder}/src/`)(file) && isSource(file) && O.contains(ownerOf(file), folder)
    )
  return Result.succeed({ tracked, everyPackage, sourcesFor })
})

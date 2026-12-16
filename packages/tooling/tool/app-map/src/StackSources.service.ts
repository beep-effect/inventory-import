/**
 * The two rule sets `map stack` reads, fetched once from pinned commits into a cache outside every repository: the
 * fingerprint rules (GPL-3.0, never committed or vendored) and the library signatures. These are the only HTTP
 * requests the command makes, and none goes to a target.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Combiner from "effect/Combiner"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Iterable from "effect/Iterable"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"

import * as Retire from "retire"

import type { TechnologyRule } from "./Stack.schema.ts"
import { CategoryFile, SignatureSet, StackError, TechnologyFile, TechnologyRules } from "./Stack.schema.ts"
import { $I } from "./internal/identity.ts"

/** The commit of the fingerprint rules project the rules are read from. */
const rulesCommit = "7dba7bf3e8b4f25c6a5b4b2c9f5e7a0e73e6a1bf"
/** The commit of the library signatures project the signatures are read from. */
const signaturesCommit = "6f15a3fc3c2ef225555e5d8feed6a6d846e0369e"
const rulesAddress = `https://raw.githubusercontent.com/enthec/webappanalyzer/${rulesCommit}/src/`
const signaturesAddress = `https://raw.githubusercontent.com/RetireJS/retire.js/${signaturesCommit}/repository/jsrepository-v5.json`
const technologyFiles = A.map(
  A.prepend(Str.split("abcdefghijklmnopqrstuvwxyz", ""), "_"),
  (letter) => `technologies/${letter}.json`
)

/**
 * The fingerprint rules and the library signatures, read from their pinned commits.
 *
 * @category services
 */
export interface StackSourcesShape {
  /** The fingerprint rules: every technologies file and the category names. */
  readonly technologies: Effect.Effect<TechnologyRules, StackError>
  /** The library signatures, with their version placeholder made a pattern. */
  readonly signatures: Effect.Effect<SignatureSet, StackError>
}

const failure = (message: string) => StackError.make({ message })

/**
 * The pinned rule sets of `map stack`
 *
 * **Details**
 *
 * The live layer reads each file from the cache folder and fetches it from its pinned commit only when the cache
 * does not hold it, writing it beside under a temporary name and renaming it in place. A second run makes no
 * request at all.
 *
 * @category services
 */
export class StackSources extends Context.Service<StackSources, StackSourcesShape>()($I.id("StackSources")) {
  /** The address every fingerprint rules file is fetched under. */
  static readonly rulesAddress = rulesAddress
  /** The address the library signatures are fetched from. */
  static readonly signaturesAddress = signaturesAddress
  /** The files fetched under the rules address. */
  static readonly ruleFiles: ReadonlyArray<string> = ["categories.json", ...technologyFiles]

  /** Read the rule sets through the cache folder, fetching a missing file once from its pinned commit. */
  static readonly layer = (
    cache: string
  ): Layer.Layer<StackSources, never, HttpClient.HttpClient | FileSystem.FileSystem | Path.Path> =>
    Layer.effect(
      StackSources,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const paths = yield* Path.Path
        const http = yield* HttpClient.HttpClient
        const client = HttpClient.filterStatusOk(http)
        const cached = Effect.fn("StackSources.cached")(
          function* (file: {
            readonly path: string
            readonly url: string
          }): Effect.fn.Return<string, PlatformError.PlatformError | HttpClientError.HttpClientError> {
            const path = paths.join(cache, file.path)
            if (yield* fs.exists(path)) return yield* fs.readFileString(path)
            const text = yield* client.get(file.url).pipe(Effect.flatMap((response) => response.text))
            yield* fs.makeDirectory(paths.dirname(path), { recursive: true })
            const temporary = `${path}.incomplete`
            yield* fs.writeFileString(temporary, text, { mode: 0o600 })
            yield* fs.rename(temporary, path)
            return text
          },
          (effect, file) => Effect.mapError(effect, () => failure(`Could not read the pinned rules file ${file.path}`))
        )
        const rule = (name: string) =>
          cached({ path: paths.join("webappanalyzer", rulesCommit, name), url: `${rulesAddress}${name}` })
        const loadTechnologies = Effect.gen(function* () {
          const categories = yield* rule("categories.json").pipe(
            Effect.flatMap(CategoryFile.FromJson.decodeEffect),
            Effect.mapError(() => failure("Could not decode the pinned category list"))
          )
          const files = yield* Effect.forEach(
            technologyFiles,
            (name) =>
              rule(name).pipe(
                Effect.flatMap(TechnologyFile.FromJson.decodeEffect),
                Effect.mapBoth({
                  onSuccess: (technologies) => ({ name, technologies }),
                  onFailure: () => failure(`Could not decode the pinned rules file ${name}`)
                })
              ),
            { concurrency: 4 }
          )
          return TechnologyRules.make({
            technologies: R.makeReducerUnion<string, TechnologyRule>(Combiner.last<TechnologyRule>()).combineAll(
              Iterable.map(files, (file) => file.technologies)
            ),
            files: R.makeReducerUnion<string, string>(Combiner.last<string>()).combineAll(
              Iterable.map(files, (file) => R.map(file.technologies, () => file.name))
            ),
            categories: R.map(categories, (category) => category.name)
          })
        })
        const loadSignatures = cached({
          path: paths.join("retire", signaturesCommit, "jsrepository-v5.json"),
          url: signaturesAddress
        }).pipe(
          Effect.flatMap((text) => SignatureSet.FromJson.decodeEffect(Retire.replaceVersion(text))),
          Effect.mapError(() => failure("Could not decode the pinned library signatures"))
        )
        const technologies: StackSourcesShape["technologies"] = yield* Effect.cached(loadTechnologies)
        const signatures: StackSourcesShape["signatures"] = yield* Effect.cached(loadSignatures)
        return StackSources.of({ technologies, signatures })
      })
    )
}

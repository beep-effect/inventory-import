/**
 * The corpus: every document of `docs/`, `goals/`, `explorations/` and the root `decisions/`, read once into one graph
 * (goals/documents-graph, step 1). A command or a check of the documents asks this service for the graph and runs a
 * function over it; the reading is `Corpus.rules.ts`'s and the shapes are `Corpus.schema.ts`'s.
 *
 * **Details**
 *
 * The one thing not to break: the files are those git would commit (tracked, or new and not ignored, less those
 * deleted from the working tree), so the corpus is the same on a branch, on `main` and on CI, and a link resolves
 * against what a pull request would hold; a document written and not yet added is read too, so its author sees it
 * before committing it. A document that cannot be read is named in the graph, never a failure of the whole. A layer
 * reads the tree once, however many checks ask.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries, readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { corpusFolderOf, documentOf, graphOf, knownOf } from "./Corpus.rules.ts"
import type { DocumentGraph } from "./Corpus.schema.ts"
import { UnreadDocument } from "./Corpus.schema.ts"

/**
 * The corpus of documents, read once.
 *
 * @category services
 */
export interface CorpusShape {
  /** Paths in the same Git inventory used to resolve links. */
  readonly files: Effect.Effect<ReadonlyArray<string>, RepoError>
  /** Every document of the four folders as one graph: its nodes the documents, its edges the links between them. */
  readonly graph: Effect.Effect<DocumentGraph, RepoError>
}

/**
 * The corpus of documents, read once.
 *
 * @category services
 */
export class Corpus extends Context.Service<Corpus, CorpusShape>()($I.id("Corpus")) {}

/**
 * Git-visible files still present in the working tree.
 *
 * @category programs
 */
export const corpusFiles = Effect.fn("Corpus.files")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  // The files a `git ls-files` call lists, or the reason git gave for listing none.
  const listed = Effect.fnUntraced(function* (
    args: ReadonlyArray<string>
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
    const answer = yield* repo.run("git", A.prepend(args, "ls-files"))
    if (answer.code !== 0) {
      const said = yield* readLine(answer.stderr)
      return yield* RepoError.make({ path: "git ls-files", message: `git could not list the files: ${said}` })
    }
    return yield* readEntries(answer.stdout)
  })
  const committed = yield* listed(["-z", "--cached", "--others", "--exclude-standard", "--deduplicate"])
  const gone = yield* listed(["-z", "--deleted"])
  const deleted = HashSet.fromIterable(gone)
  return A.filter(committed, (file) => !HashSet.has(deleted, file))
})

/**
 * The corpus read from the repository: the files git would commit, each document among them read and resolved
 * against them, and the graph of the whole.
 *
 * @category layers
 */
export const CorpusLive: Layer.Layer<Corpus, never, Repo> = Layer.effect(
  Corpus,
  Effect.gen(function* () {
    const repo = yield* Repo
    const files: CorpusShape["files"] = yield* Effect.cached(corpusFiles().pipe(Effect.provideService(Repo, repo)))
    const read = Effect.fn("Corpus.read")(function* (): Effect.fn.Return<DocumentGraph, RepoError> {
      const members = yield* files
      const known = knownOf(members)
      const paths = A.sort(
        A.filter(members, (file) => O.isSome(corpusFolderOf(file))),
        Order.String
      )
      // A document that cannot be read (a link to nothing, or to a folder) is named, and the others are read on.
      const results = yield* Effect.forEach(
        paths,
        (path) =>
          repo.text(repo.join(repo.root, path)).pipe(
            Effect.result,
            Effect.map(
              Result.match({
                onFailure: (error) => Result.fail(UnreadDocument.make({ path, reason: error.message })),
                onSuccess: (text) => Result.succeed(documentOf({ path, text, known }))
              })
            )
          ),
        { concurrency: 16 }
      )
      return graphOf({
        documents: A.getSomes(A.getSuccesses(results)),
        unread: A.getFailures(results)
      })
    })
    const graph: CorpusShape["graph"] = yield* Effect.cached(read())
    return Corpus.of({ graph, files })
  })
)

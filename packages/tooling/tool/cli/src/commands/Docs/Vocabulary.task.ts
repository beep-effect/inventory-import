/**
 * Resolve glossary definitions through the ontology's CLI, which owns access to the kernel vocabulary.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { forwardTargets } from "../Forward/Forward.data.ts"

const definitions = Effect.fn("Vocabulary.definitions")(function* (): Effect.fn.Return<
  Readonly<Record<string, string>>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const { folder, entry } = forwardTargets.ontology
  const path = repo.join(folder, entry)
  const answer = yield* repo.run("bun", [entry, "definitions"], { cwd: repo.join(repo.root, folder) })
  if (answer.code !== 0)
    return yield* RepoError.make({ path, message: `${path} definitions ended with ${answer.code}: ${answer.stderr}` })
  return yield* S.decodeEffect(S.fromJsonString(S.Record(S.NonEmptyString, S.String.check(S.isPattern(/\S/)))))(
    answer.stdout
  ).pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path, message: `${path} definitions returned an invalid dictionary: ${cause.message}` })
    )
  )
})

/**
 * Supply one definition per term. Loading the vocabulary costs one process for any number of references.
 *
 * @category programs
 */
export const resolveDefinitions = Effect.fn("Vocabulary.resolveDefinitions")(function* <
  Entry extends {
    readonly slug: string
    readonly term: { readonly description?: string; readonly vocabulary?: string }
  }
>(
  entries: ReadonlyArray<Entry>
): Effect.fn.Return<ReadonlyArray<Entry & { readonly description: string }>, RepoError, Repo> {
  const dictionary = A.some(entries, ({ term }) => term.vocabulary !== undefined)
    ? yield* definitions()
    : R.empty<string, string>()
  return yield* Effect.forEach(
    entries,
    (entry) => {
      const { vocabulary, description } = entry.term
      const path = `docs/terms/${entry.slug}.md`
      if (vocabulary === undefined) {
        return description === undefined
          ? Effect.fail(RepoError.make({ path, message: `${path} needs a description or a vocabulary entry name` }))
          : Effect.succeed({ ...entry, description })
      }
      return O.match(R.get(dictionary, vocabulary), {
        onNone: () =>
          Effect.fail(RepoError.make({ path, message: `${path} names unknown vocabulary entry ${vocabulary}` })),
        onSome: (definition) => Effect.succeed({ ...entry, description: definition })
      })
    },
    { concurrency: 1 }
  )
})

/**
 * The two `turbo.json` files the laws are listed in, the root's and the law package's, read through a schema.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import type { RepoError } from "./Cli.errors.ts"
import { Repo } from "./Repo.service.ts"
import { decodeJsonc } from "./Text.schema.ts"
import { lawPackageDir } from "./Turbo.schema.ts"

/**
 * The root's `turbo.json` and the law package's own, each decoded through `schema`.
 *
 * **Details**
 *
 * The law package's file is none when it is not there: a repository built by a test may have no such file, and then
 * has the root's laws alone. A file that does not decode is a `RepoError` naming it.
 *
 * @category programs
 */
export const turboFiles = Effect.fn("Turbo.turboFiles")(function* <Sch extends S.Constraint>(
  schema: Sch
): Effect.fn.Return<
  { readonly root: Sch["Type"]; readonly own: O.Option<Sch["Type"]> },
  RepoError,
  Repo | Sch["DecodingServices"]
> {
  const repo = yield* Repo
  const read = (file: string) =>
    repo.text(repo.join(repo.root, file)).pipe(Effect.flatMap((text) => decodeJsonc(schema)(file, text)))
  const ownFile = `${lawPackageDir}/turbo.json`
  const root = yield* read("turbo.json")
  const ownThere = yield* repo.exists(repo.join(repo.root, ownFile))
  const own = yield* ownThere ? Effect.asSome(read(ownFile)) : Effect.succeed(O.none<Sch["Type"]>())
  return { root, own }
})

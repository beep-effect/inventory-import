/**
 * What the push guard asks git of a folder: the branch checked out there, when a push names no destination of its own
 * (`git push`, `git push origin HEAD`), and which bare names of a push are tags there (`git push origin v-next`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The bare names of a push the guard asks about, and the folder the push runs in.
 *
 * @category models
 */
export interface TagQuery {
  readonly directory: string
  readonly names: ReadonlyArray<string>
}

/**
 * The branch checked out in a folder, and which of the asked names are tags there.
 *
 * @category services
 */
export interface CheckedOutShape {
  /** The short name of the branch checked out in `directory`; none for a detached head, or a folder git cannot read. */
  readonly branchIn: (directory: string) => Effect.Effect<O.Option<string>>
  /** The names among `names` that are tags in `directory`; none for a folder git cannot read. */
  readonly tagsIn: (asked: TagQuery) => Effect.Effect<ReadonlyArray<string>>
}

/**
 * The branch checked out in a folder.
 *
 * @category services
 */
export class CheckedOut extends Context.Service<CheckedOut, CheckedOutShape>()($I.id("CheckedOut")) {}

/**
 * The real answer: `git -C <directory> symbolic-ref -q --short HEAD` for the branch, and `git for-each-ref` over
 * `refs/tags/<name>` for the tags. Any failure is no branch and no tag.
 *
 * @category layers
 */
export const CheckedOutLive: Layer.Layer<CheckedOut, never, Repo> = Layer.effect(
  CheckedOut,
  Effect.gen(function* () {
    const repo = yield* Repo
    const branchIn: CheckedOutShape["branchIn"] = (directory) =>
      repo.run("git", ["-C", directory, "symbolic-ref", "-q", "--short", "HEAD"]).pipe(
        Effect.flatMap((answer) =>
          answer.code === 0
            ? Effect.map(readLine(answer.stdout), O.liftPredicate(Str.isNonEmpty))
            : Effect.succeed(O.none<string>())
        ),
        Effect.orElseSucceed(() => O.none<string>())
      )
    const tagsIn: CheckedOutShape["tagsIn"] = ({ directory, names }) =>
      A.isReadonlyArrayNonEmpty(names)
        ? repo
            .run("git", [
              "-C",
              directory,
              "for-each-ref",
              "--format=%(refname:strip=2)",
              ...A.map(names, (name) => `refs/tags/${name}`)
            ])
            .pipe(
              Effect.map((answer) =>
                answer.code === 0
                  ? A.filter(Str.split("\n")(answer.stdout), (line) => A.contains(names, line))
                  : A.empty<string>()
              ),
              Effect.orElseSucceed(() => A.empty<string>())
            )
        : Effect.succeed(A.empty<string>())
    return CheckedOut.of({ branchIn, tagsIn })
  })
)

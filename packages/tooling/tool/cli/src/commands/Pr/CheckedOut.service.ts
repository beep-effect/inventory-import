/**
 * The branch checked out in a folder, which the push guard asks for when a push names no destination of its own
 * (`git push`, `git push origin HEAD`).
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"

const $I = $RepoCliId.create("commands/Pr/CheckedOut.service")

/**
 * The branch checked out in a folder.
 *
 * @category services
 */
export interface CheckedOutShape {
  /** The short name of the branch checked out in `directory`; none for a detached head, or a folder git cannot read. */
  readonly branchIn: (directory: string) => Effect.Effect<O.Option<string>>
}

/**
 * The branch checked out in a folder.
 *
 * @category services
 */
export class CheckedOut extends Context.Service<CheckedOut, CheckedOutShape>()($I`CheckedOut`) {}

/**
 * The real answer: `git -C <directory> symbolic-ref -q --short HEAD`. Any failure is no branch.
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
    return CheckedOut.of({ branchIn })
  })
)

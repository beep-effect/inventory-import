/**
 * Choose what to verify for a local test account. The repository's test password applies on a developer's local
 * machine. A deployed test or preview stage uses its own `TEST_ACCOUNT_PASSWORD` and refuses the repository password.
 *
 * **Details**
 *
 * The seeded rows still hold the repository password's hash. When the stage password matches, verify the value
 * corresponding to that existing hash without accepting the repository password from the caller.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

/** Whether two texts are the same, taking the same steps wherever they first differ. */
const codes = (text: string): Array<number> =>
  A.flatMap(Str.split("")(text), (char) => O.toArray(Str.charCodeAt(char, 0)))

const sameText: {
  (b: string): (a: string) => boolean
  (a: string, b: string): boolean
} = dual(
  2,
  (a: string, b: string): boolean =>
    A.reduce(
      A.zipWith(codes(a), A.pad(codes(b), a.length, 0), (x, y) => x ^ y),
      a.length ^ b.length,
      (sum, difference) => sum | difference
    ) === 0
)

/**
 * What to hold against an account's stored hash for the password a person typed, or none when it is refused
 * without looking.
 *
 * **Example** (Choosing the password to verify on a developer machine and a deployed stage)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { passwordToVerify } from "./StagePassword.rules.ts"
 *
 * passwordToVerify({ stage: O.none(), repository: "local-test-password", typed: "local-test-password" }) // => O.some("local-test-password")
 * passwordToVerify({ stage: O.some("4f1c"), repository: "local-test-password", typed: "4f1c" }) // => O.some("local-test-password")
 * passwordToVerify({ stage: O.some("4f1c"), repository: "local-test-password", typed: "local-test-password" }) // => O.none()
 * ```
 *
 * @category getters
 */
export const passwordToVerify = (input: {
  /** The stage's own password for its test accounts; none on a developer's machine and in production. */
  readonly stage: O.Option<string>
  /** The password written in the repository, whose hash the seeded test accounts hold. */
  readonly repository: string
  readonly typed: string
}): O.Option<string> =>
  O.match(input.stage, {
    onNone: () => O.some(input.typed),
    onSome: (stage) => {
      // Both are always compared, so the answer takes as long whichever one was typed.
      const isStage = sameText(input.typed, stage)
      const isRepository = sameText(input.typed, input.repository)
      if (isStage) return O.some(input.repository)
      return isRepository ? O.none() : O.some(input.typed)
    }
  })

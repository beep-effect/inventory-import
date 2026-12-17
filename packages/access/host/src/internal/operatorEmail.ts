/**
 * {@link namesOperator} normalizes both the account email and the stage's operator list with `EmailString`.
 * After trimming spaces and folding case, `Ops@Example.com` and `ops@example.com` name one operator.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { EmailString } from "@beep/schema/Email"

const emailOf = S.decodeOption(EmailString)

/**
 * Whether the named list holds this email after normalization by `EmailString`. A text on either side that is not
 * an email names no operator.
 *
 * @category predicates
 */
export const namesOperator: {
  /**
   * Data-last: the email first, to ask each list about one account.
   *
   * **Example** (Finding an operator whatever the case)
   *
   * ```ts
   * import { namesOperator } from "./operatorEmail.ts"
   *
   * namesOperator("Ops@Example.com")(["ops@example.com"])
   * // => true
   * ```
   */
  (email: string): (operators: ReadonlyArray<string>) => boolean
  /**
   * Data-first: the named list and the email.
   *
   * **Example** (A text that is not an email names no operator)
   *
   * ```ts
   * import { namesOperator } from "./operatorEmail.ts"
   *
   * namesOperator(["ops@example.com"], "ops")
   * // => false
   * ```
   */
  (operators: ReadonlyArray<string>, email: string): boolean
} = dual(2, (operators: ReadonlyArray<string>, email: string): boolean =>
  O.exists(emailOf(email), (address) =>
    A.contains(A.getSomes(A.map(operators, (operator) => emailOf(operator))), address)
  )
)

/**
 * {@link namesOperator} compares a signed-in account with the operator addresses configured for the stage.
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
 * Matches the account against the operator list after trimming and lowercasing each address.
 * For example, ` Ops@Example.com ` matches `ops@example.com`. Valid addresses must fit within
 * 254 characters after normalization and have a dotted domain ending in at least two letters.
 * Invalid list entries are ignored. An invalid account address such as `ops@localhost` returns
 * false even if the same text appears in the list.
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

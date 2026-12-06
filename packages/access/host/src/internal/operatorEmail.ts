/**
 * Whether an account's email is on the stage's named operator list, compared as emails: the email schema settles the
 * case and the spaces, so `Ops@Example.com` and `ops@example.com` name one operator.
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
 * Whether the named list holds this email. A text on either side that is not an email names no operator.
 *
 * @category predicates
 */
export const namesOperator: {
  (email: string): (operators: ReadonlyArray<string>) => boolean
  (operators: ReadonlyArray<string>, email: string): boolean
} = dual(2, (operators: ReadonlyArray<string>, email: string): boolean =>
  O.exists(emailOf(email), (address) =>
    A.contains(A.getSomes(A.map(operators, (operator) => emailOf(operator))), address)
  )
)

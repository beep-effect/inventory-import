/**
 * The sign-in page's sentences: the person's sentence for a Better Auth refusal, what to say under the page that
 * creates an organization, and where a test account belongs. The one thing a reader must not break: Better Auth's own
 * sentence is used where it has one, since it is already written for people, and ours only where it has none worth
 * reading.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import type { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"

import { roleWords } from "../Access.data.ts"
import { OrganizationNameRefused } from "./values/OrganizationNameRefused.value.ts"

/**
 * A sentence for the person from a Better Auth refusal: its own, which is already written for people ("Invalid email
 * or password"), with two of ours where it has none worth reading.
 */
export const authSentence = (refused: BetterAuthRefused): string =>
  O.contains(refused.status, 429)
    ? "Too many attempts. Wait a minute, then try again."
    : O.match(refused.sentence, { onNone: () => "Something went wrong. Try again.", onSome: (sentence) => sentence })

/**
 * What to say under the form after a refusal, while nothing is on its way: the name box's sentence for a name refused
 * before it was sent, Better Auth's own sentence, or a general one for a failure that is not a refusal.
 */
export const refusalOf = (
  result: AsyncResult.AsyncResult<void, BetterAuthRefused | OrganizationNameRefused>
): O.Option<string> =>
  !AsyncResult.isFailure(result) || result.waiting
    ? O.none()
    : result.pipe(
        AsyncResult.error,
        O.match({
          onNone: () => "Something went wrong. Try again.",
          onSome: (refused) => (S.is(OrganizationNameRefused)(refused) ? refused.message : authSentence(refused))
        }),
        O.some
      )

/** Where the account belongs, and as what: one line per organization ("Admin, Example Works (test)"). */
export const membershipsOf = (account: TestAccount) =>
  A.map(account.memberships, (membership) => `${roleWords[membership.role]}, ${membership.organizationName}`)

/**
 * The sign-in page's sentences: what to say under the page that creates an organization, and where a test
 * account belongs. The one thing a reader must not break: a failure is said in the app's words
 * ({@link sayCause}), an interrupt says nothing (the person let go of it), and a refusal of Better Auth's is the
 * app's sentence for its code (`authSentence`), never Better Auth's own text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import type { Said } from "@inventory/client/SayError.rules"
import { sayCause } from "@inventory/client/SayError.rules"

import { roleWords } from "../Access.data.ts"
import { OrganizationNameRefused } from "./values/OrganizationNameRefused.value.ts"

/** The failure an ended attempt holds, while nothing is on its way: none while it runs, worked or was let go. */
const failed = <A, E>(result: AsyncResult.AsyncResult<A, E>): O.Option<Cause.Cause<E>> =>
  AsyncResult.isFailure(result) && !result.waiting ? O.some(result.cause) : O.none()

/**
 * What to say under the form after an attempt failed, while nothing is on its way: the name box's sentence for a
 * name refused before it was sent, else the app's words for the failure (a refusal in its sentence, a defect as
 * one on our side with its reference, a client that did not load as a newer version), and nothing for an attempt
 * let go.
 *
 * **Details**
 *
 * {@link OrganizationNameRefused} carries the name box's sentence. {@link sayCause} supplies the wording for
 * other failures. For {@link ChunkNotLoaded}, the sentence includes the title because the line has no title of its own.
 *
 * @category converting
 */
export const refusalOf = <E>(result: AsyncResult.AsyncResult<void, E>): O.Option<Said> =>
  result.pipe(
    failed,
    O.flatMap((cause) =>
      cause.pipe(
        Cause.findErrorOption,
        O.filter(OrganizationNameRefused.is),
        O.match({
          // A client that did not load says why in the line itself ("A newer version is out. Reload to carry on."): the
          // line has no title of its own.
          onNone: () =>
            cause.pipe(
              sayCause({ fields: {} }),
              O.map((said) =>
                cause.pipe(Cause.findErrorOption, O.exists(ChunkNotLoaded.is))
                  ? { ...said, sentence: `${said.title}. ${said.sentence}` }
                  : said
              )
            ),
          onSome: (refused) => O.some({ title: "", sentence: refused.message, problems: [], reference: O.none() })
        })
      )
    )
  )

/** Whether the failure is a piece of the page's code that did not load ({@link ChunkNotLoaded}): Reload, not
 * trying again, is the way on.
 *
 * @category predicates
 */
export const reloadOffered = <A, E>(result: AsyncResult.AsyncResult<A, E>): boolean =>
  result.pipe(
    failed,
    O.exists((cause) => cause.pipe(Cause.findErrorOption, O.exists(ChunkNotLoaded.is)))
  )

/** Where the {@link TestAccount} belongs, with each role named by {@link roleWords}: one line per organization
 * ("Admin, Example Works (test)").
 *
 * @category formatting
 */
export const membershipsOf = (account: TestAccount) =>
  A.map(account.memberships, (membership) => `${roleWords[membership.role]}, ${membership.organizationName}`)

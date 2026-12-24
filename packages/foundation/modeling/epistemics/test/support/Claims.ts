/**
 * A synthetic owner's claim vocabulary, its checked arrows and explicit creation facts for law cases.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ValidTime } from "@beep/epistemics/Claim/ClaimModel"
import { makeClaimArrows } from "@beep/epistemics/ClaimCore"
import { ClaimId, makeClaimCore } from "@beep/epistemics/ClaimCoreSchema"
import type { ClaimLogViolation } from "@beep/epistemics/ClaimLogSchema"
import { AppendResult } from "@beep/epistemics/ClaimLogSchema"
import { ActivityId } from "@beep/schema/ContentHash"

import { $T } from "./identity.ts"

/**
 * The synthetic owner's complete claim vocabulary.
 *
 * @category constants
 */
export const Claims = makeClaimCore({
  identity: $T,
  proposition: S.Struct({ subject: S.Int, text: S.NonEmptyString }),
  ids: {
    logicalKey: (proposition) => `subject:${proposition.subject}`,
    scope: S.NonEmptyString,
    principal: S.NonEmptyString,
    action: S.NonEmptyString,
    revision: S.NonEmptyString
  }
})

type CoreEncoded = (typeof Claims.ClaimCore)["Encoded"]

/**
 * The synthetic owner's branded immutable core.
 *
 * @see {@link Core.Encoded} for the encoded form of this fixture record
 * @see {@link makeClaimCore} for how the factory defines the fields of a claim
 * @see {@link Claims} for the fixture schemas, including the wrapped `ClaimCore`
 * @category models
 */
export class Core extends S.Opaque<Core, { readonly brand: unique symbol }>()(Claims.ClaimCore) {}

export declare namespace Core {
  /**
   * Encoded representation of {@link Core}.
   *
   * @see {@link Core} for the schema that checks the fields of the underlying core record
   * @category models
   */
  export interface Encoded extends CoreEncoded {}
}

/**
 * Checked arrows bound to the synthetic owner.
 *
 * @category constants
 */
export const arrows = makeClaimArrows(Claims)

/**
 * The explicit synthetic claim generation activity.
 *
 * @category constants
 */
export const activity = ActivityId.make(`sha256:${Str.repeat(64)("a")}`)

/**
 * The creation facts a law case states, each but the knowledge start with a fixture default.
 *
 * @category models
 */
class CoreFacts extends S.Opaque<CoreFacts, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.Finite.pipe(S.annotateKey({ description: "The knowledge start in epoch milliseconds." })),
    subject: S.Int.pipe(
      S.annotateKey({ description: "The proposition's subject." }),
      S.withConstructorDefault(Effect.succeed(1))
    ),
    scope: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The claim's scope." }),
      S.withConstructorDefault(Effect.succeed("fixture"))
    ),
    parents: S.HashSet(ClaimId).pipe(
      S.annotateKey({ description: "The claims this one is derived from." }),
      S.withConstructorDefault(Effect.sync(() => HashSet.empty<ClaimId>()))
    ),
    supersedes: S.Option(ClaimId).pipe(
      S.annotateKey({ description: "The claim this one explicitly supersedes." }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($T.annotate("CoreFacts", { description: "The creation facts a law case states." }))
) {}

declare namespace CoreFacts {
  /**
   * Encoded representation of {@link CoreFacts}.
   *
   * @category models
   */
  export interface Encoded {
    readonly at: number
    readonly subject: number
    readonly scope: string
    readonly parents: HashSet.HashSet<`sha256:${string}`>
    readonly supersedes: O.Option<`sha256:${string}`>
  }
}

/**
 * Explicit creation facts for synthetic law cases.
 *
 * **Details**
 *
 * `at` is the knowledge start in epoch milliseconds. The subject defaults to 1, the scope to `fixture`, the parents
 * to none and the predecessor to none.
 *
 * @category constructors
 */
export const coreAt = (input: Parameters<typeof CoreFacts.make>[0]): Core => {
  const facts = CoreFacts.make(input)
  return Core.make({
    proposition: { subject: facts.subject, text: `subject ${facts.subject}` },
    logicalKey: `subject:${facts.subject}`,
    supportAtCreation: HashSet.empty(),
    derivedFrom: facts.parents,
    supersedes: facts.supersedes,
    generatedBy: activity,
    assertedBy: Claims.AgentRef.cases.Person.make({ principal: "fixture" }),
    valid: ValidTime.cases.Unknown.make({}),
    knowledgeStart: DateTime.makeUnsafe(facts.at),
    scope: facts.scope
  })
}

/**
 * The violations an append refused for, or none when it appended.
 *
 * @category getters
 */
export const violationsOf = (result: AppendResult): ReadonlyArray<ClaimLogViolation> =>
  AppendResult.match(result, {
    Appended: () => [],
    Refused: (refused) => refused.violations
  })

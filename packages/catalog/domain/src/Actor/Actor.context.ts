/**
 * Who is asking, as the catalog's model reads it: the organization, the member and the role, carried with every
 * command to wherever its aggregate runs. The model declares its own (the prover reads a request context only through
 * a relative path); the kernel's `CurrentActor` stays for `/api/v1`, and one session lookup will fill both. The
 * middleware that provides it is `Session` (`Session.middleware.ts`). The one thing not to break: a decide reads who
 * acts from here and never from a command, so no sender can say who they are.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Domain from "@alchemy.run/domain"

import { absentAsNone, emptyWhenLeftOut } from "@beep/schema/Wire"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

/** The text of a kernel id: at most 64 characters, as the kernel bounds it. */
const IdText = S.String.check(S.isMaxLength(64))

/** The value carried by `OperatorField` when no operator is acting as the member. */
const noOperator = ""

/**
 * The operator signed in as the person, left out on the wire when the person acts themselves
 *
 * **Details**
 *
 * Empty text in the model and omitted on the wire when the person acts themselves, so commands do not branch on
 * `Option` in symbolic proofs; projections decode it to `O.Option<DisplayName>` at the boundary.
 *
 * @see {@link OperatorField.Encoded} for the operator field supplied as a string
 * @category models
 */
export const OperatorField = S.String.check(S.isMaxLength(200)).pipe(
  S.annotateKey({
    description: "The operator signed in as the person, left out on the wire when the person acts themselves"
  }),
  emptyWhenLeftOut({ empty: noOperator, isEmpty: Str.isEmpty }),
  $I.annotate("OperatorField", {
    description: "The operator signed in as the person, left out on the wire when the person acts themselves"
  })
)
export type OperatorField = typeof OperatorField.Type
export declare namespace OperatorField {
  /**
   * The operator display name as text on the wire when an operator acted.
   *
   * @see {@link OperatorField} for the schema that checks the operator field supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The person a command of the catalog's model acts as
 *
 * **Details**
 *
 * The person a command acts as. The ids are the texts of the kernel's `OrganizationId` and `MemberId`: the model
 * compares them and never reads inside them. When an agent acts for the person, `agent` is its run, the kernel's
 * {@link AgentRun}: the agent does no more than the person's role and its own `maxRole` both allow, and an event names it.
 * A person's own press carries none: the key is left out on the wire and read as `O.none()`. It is a key of this one
 * context, not a second request context, because the prover reads it here and does not read `Effect.serviceOption`
 * of an optional context (research 10).
 *
 * @see {@link Actor.Encoded} for fields such as `organizationId` and `memberId`
 * @category models
 */
export class Actor extends S.Opaque<Actor, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: IdText.pipe(S.annotateKey({ description: "The organization the person acts in" })),
    memberId: IdText.pipe(S.annotateKey({ description: "Who this is: people are told apart by this id" })),
    // Required, so no command branches on a name or none.
    // decision: 2026-11-30-every-press-carries-the-pressers-name
    name: S.String.pipe(
      S.annotateKey({ description: "The display name at the press, or the name of the machinery acting" })
    ),
    role: Role.pipe(S.annotateKey({ description: "What they may do there: a viewer changes nothing" })),
    agent: AgentRun.pipe(
      absentAsNone({ description: "The agent acting for them, when one is, and the most it may do" })
    ),
    // Bounded plain text (empty when absent), so no command branches on an Option in symbolic proofs.
    // decision: 2026-12-12-operator-is-a-plain-string-on-the-actor
    operator: OperatorField
  }).pipe($I.annotate("Actor", { description: "The person a command of the catalog's model acts as" }))
) {
  static readonly is = S.is(this)
}
export declare namespace Actor {
  /**
   * The `Actor` shape as it is encoded.
   *
   * @see {@link Actor} for the schema that checks fields such as `organizationId` and `memberId`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly memberId: string
    readonly name: string
    readonly role: Role.Encoded
    readonly agent?: AgentRun.Encoded
    readonly operator?: string
  }
}

/**
 * The person asking, provided around every command by the session, and in a story by `Story.provide`.
 *
 * @category services
 */
export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  $I.requestContext("Actor", "CurrentActor"),
  Actor
) {}

/**
 * Runs a send, a start or a schedule as one member, where no session provides the person asking.
 *
 * **When to use**
 *
 * Use it in a policy's or a saga's handler, around what it sends: middleware runs for a served call only, so nothing
 * else gives a command sent from the model its actor.
 *
 * **Details**
 *
 * The actor is the member whose press started the work, with the role they had at that press as the event carries
 * it: there is no system role, and a command nobody pressed that names no member is given no actor at all.
 *
 * @category combinators
 */
export const actingAs: {
  /**
   * Data-last. Name the actor before supplying the effect.
   *
   * **Example** (Send a command as the member who pressed)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { Actor, actingAs, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   *
   * const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const asked = Effect.gen(function* () {
   *   const actor = yield* CurrentActor
   *   return actor.memberId
   * })
   * const who = asked.pipe(actingAs(ana), Effect.runSync)
   *
   * who // => "ana"
   * ```
   */
  (actor: Actor): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, Exclude<R, CurrentActor>>
  /**
   * Data-first. Pass the effect before the actor.
   *
   * **Example** (Send a command as the member who pressed)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { Actor, actingAs, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   *
   * const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const asked = Effect.gen(function* () {
   *   const actor = yield* CurrentActor
   *   return actor.memberId
   * })
   * const who = actingAs(asked, ana).pipe(Effect.runSync)
   *
   * who // => "ana"
   * ```
   */
  <A, E, R>(self: Effect.Effect<A, E, R>, actor: Actor): Effect.Effect<A, E, Exclude<R, CurrentActor>>
} = dual(2, <A, E, R>(self: Effect.Effect<A, E, R>, actor: Actor): Effect.Effect<A, E, Exclude<R, CurrentActor>> =>
  Effect.provideService(self, CurrentActor, actor)
)

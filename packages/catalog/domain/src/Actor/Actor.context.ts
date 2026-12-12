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
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { absentAsNone } from "@beep/schema/Wire"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"

/** The text of a kernel id: at most 64 characters, as the kernel bounds it. */
const IdText = S.String.check(S.isMaxLength(64))

/**
 * The person a command of the catalog's model acts as
 *
 * **Details**
 *
 * The person a command acts as. The ids are the texts of the kernel's `OrganizationId` and `MemberId`: the model
 * compares them and never reads inside them. When an agent acts for the person, `agent` is its run, the kernel's
 * `AgentRun`: the agent does no more than the person's role and its own `maxRole` both allow, and an event names it.
 * A person's own press carries none: the key is left out on the wire and read as `O.none()`. It is a key of this one
 * context, not a second request context, because the prover reads it here and does not read `Effect.serviceOption`
 * of an optional context (research 10).
 *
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
    operator: DisplayName.pipe(
      absentAsNone({
        description: "The operator signed in as the person, when one is; left out when the person acts themselves"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("Actor", { description: "The person a command of the catalog's model acts as" }))
) {
  static readonly is = S.is(this)
}
export declare namespace Actor {
  /**
   * The `Actor` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly memberId: string
    readonly name: string
    readonly role: Role.Encoded
    readonly agent?: AgentRun.Encoded
    readonly operator?: DisplayName.Encoded
  }
}

/**
 * The person asking, provided around every command by the session, and in a story by `Story.provide`.
 *
 * @category services
 */
export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  "@inventory/catalog-domain/Actor/CurrentActor",
  Actor
) {}

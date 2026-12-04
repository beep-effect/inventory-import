/**
 * Who is asking, as the usage model reads it: the organization, the member and the role, carried with every command
 * to wherever its aggregate runs. The model declares its own, as the catalog's does (the prover reads a request
 * context only through a relative path); the kernel's `CurrentActor` stays for `/api/v1`, and one session lookup will
 * fill both (decision of 2026-11-26, "A port in the kernel"). The middleware that provides it is `Session`
 * (`Session.middleware.ts`). The one thing not to break: a decide and a view's `validate` read who acts from here and
 * never from a command or a key, so no sender can say who they are.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

/**
 * The person a command or a read of the usage model acts as
 *
 * **Details**
 *
 * The person a command or a read acts as. The ids are the texts of the kernel's `OrganizationId` and `MemberId`: the
 * model compares them and never reads inside them.
 *
 * @category models
 */
export class Actor extends S.Opaque<Actor, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the person acts in" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "Who this is: people are told apart by this id" })),
    role: Role.pipe(S.annotateKey({ description: "What they may do there: a viewer takes only the assistant's call" }))
  }).pipe($I.annotate("Actor", { description: "The person a command or a read of the usage model acts as" }))
) {}
/** `Actor` on the wire. */
export declare namespace Actor {
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
    readonly role: Role.Encoded
  }
}

/**
 * The person asking, provided around every command and read by the session, and in a story by `Story.provide`.
 *
 * @category services
 */
export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  "@inventory/usage-domain/Actor/CurrentActor",
  Actor
) {}

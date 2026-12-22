/**
 * Public deployment inputs, operator credentials, and the wire receipts of the post-deploy seed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Email } from "@beep/schema/Email"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../../../src/internal/identity.ts"

/**
 * Staging or the preview of a numbered pull request
 *
 * @see {@link SeedStage.Encoded} for the stage name as typed or printed.
 *
 * @category models
 */
export const SeedStage = S.String.check(S.isPattern(/^(?:staging|pr-[1-9][0-9]{0,8})$/)).pipe(
  $I.annotate("SeedStage", { description: "Staging or the preview of a numbered pull request" })
)
export type SeedStage = typeof SeedStage.Type
export declare namespace SeedStage {
  /**
   * A stage name on the command line or in an Alchemy output.
   *
   * @see {@link SeedStage} for the checked stage name it decodes to.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * The deployed Better Auth storage phase
 *
 * @see {@link SeedAuthStore.Encoded} for the phase as Alchemy prints it.
 *
 * @category models
 */
export const SeedAuthStore = LiteralKit(["D1", "Standby", "Postgres"]).pipe(
  $I.annotate("SeedAuthStore", { description: "The deployed Better Auth storage phase" })
)
export type SeedAuthStore = typeof SeedAuthStore.Type
export declare namespace SeedAuthStore {
  /**
   * The phase in Alchemy's output.
   *
   * @see {@link SeedAuthStore} for the phase it decodes to.
   *
   * @category models
   */
  export type Encoded = "D1" | "Standby" | "Postgres"
}

/**
 * The public deployment output used to verify a seed target
 *
 * @see {@link SeedDeployment.Encoded} for the output fields the caller supplies.
 *
 * @category models
 */
export class SeedDeployment extends S.Opaque<SeedDeployment, { readonly brand: unique symbol }>()(
  S.Struct({
    stage: SeedStage.pipe(S.annotateKey({ description: "The deployed stage" })),
    url: S.URLFromString.pipe(S.annotateKey({ description: "The deployed website address" })),
    seedSiteWorker: S.String.check(S.isPattern(/^[a-z0-9-]{1,63}$/)).pipe(
      S.annotateKey({ description: "The public site Worker in the stage's Cloudflare account" })
    ),
    seedRosterId: S.String.check(S.isUUID()).pipe(S.annotateKey({ description: "The site's D1 roster id" })),
    seedAuthStore: SeedAuthStore.pipe(S.annotateKey({ description: "The store phase the deploy selected" }))
  }).pipe($I.annotate("SeedDeployment", { description: "The public deployment output used to verify a seed target" }))
) {
  static readonly fromJson = this.pipe(S.fromJsonString, S.decodeUnknownEffect)
}
export declare namespace SeedDeployment {
  /**
   * Public Alchemy deployment fields on the wire.
   *
   * @see {@link SeedDeployment} for the deployment it decodes to, with its address parsed.
   *
   * @category models
   */
  export interface Encoded {
    readonly stage: SeedStage.Encoded
    readonly url: string
    readonly seedSiteWorker: string
    readonly seedRosterId: string
    readonly seedAuthStore: SeedAuthStore.Encoded
  }
}

/**
 * The deployed site's private model service binding
 *
 * @see {@link SeedModelBinding.Encoded} for the binding as Cloudflare lists it.
 *
 * @category models
 */
export class SeedModelBinding extends S.Opaque<SeedModelBinding, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: binding kind in Cloudflare's Worker settings.
    type: S.Literal("service").pipe(S.annotateKey({ description: "A Cloudflare Worker service binding" })),
    service: S.String.check(S.isPattern(/^[a-z0-9-]{1,63}$/)).pipe(
      S.annotateKey({ description: "The Worker script named by the site's MODEL binding" })
    )
  }).pipe($I.annotate("SeedModelBinding", { description: "The deployed site's private model service binding" }))
) {
  static readonly decodeOption = S.decodeUnknownOption(this)
}
export declare namespace SeedModelBinding {
  /**
   * The Cloudflare service binding field the seed reads.
   *
   * @see {@link SeedModelBinding} for the binding it decodes to.
   *
   * @category models
   */
  export interface Encoded {
    readonly type: "service"
    readonly service: string
  }
}

/**
 * A non-empty secret passed by the calling environment
 *
 * @see {@link SeedSecret.Encoded} for the plain value the environment supplies.
 *
 * @category models
 */
export const SeedSecret = S.RedactedFromValue(S.NonEmptyString.check(S.isPattern(/^(?!op:\/\/)[\s\S]+$/))).pipe(
  $I.annotate("SeedSecret", { description: "A non-empty secret passed by the calling environment" })
)
export type SeedSecret = typeof SeedSecret.Type
export declare namespace SeedSecret {
  /**
   * The value read from the calling environment.
   *
   * @see {@link SeedSecret} for the redacted secret it decodes to.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Credentials of the stage's named operator
 *
 * @see {@link SeedOperator.Encoded} for the address and password the environment supplies.
 *
 * @category models
 */
export class SeedOperator extends S.Opaque<SeedOperator, { readonly brand: unique symbol }>()(
  S.Struct({
    email: Email.pipe(S.annotateKey({ description: "The stage's named operator address" })),
    password: SeedSecret.pipe(S.annotateKey({ description: "The stage's operator password" }))
  }).pipe($I.annotate("SeedOperator", { description: "Credentials of the stage's named operator" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace SeedOperator {
  /**
   * The configured address and password before decoding.
   *
   * @see {@link SeedOperator} for the credentials it decodes to, with the password redacted.
   *
   * @category models
   */
  export interface Encoded {
    readonly email: string
    readonly password: SeedSecret.Encoded
  }
}

/**
 * Ids confirmed by the stored-organization founding route
 *
 * @see {@link SeedFoundingReceipt.Encoded} for the JSON the founding route answers.
 *
 * @category models
 */
export class SeedFoundingReceipt extends S.Opaque<SeedFoundingReceipt, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The founded organization" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "The first admin's stored membership" }))
  }).pipe(
    $I.annotate("SeedFoundingReceipt", { description: "Ids confirmed by the stored-organization founding route" })
  )
) {}
export declare namespace SeedFoundingReceipt {
  /**
   * The ids in the founding route's JSON response.
   *
   * @see {@link SeedFoundingReceipt} for the receipt it decodes to, with branded ids.
   *
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
  }
}

/**
 * Collision and completion counts for the reserved operator
 *
 * @see {@link SeedOperatorStanding.Encoded} for the counts as D1 returns them.
 *
 * @category models
 */
export class SeedOperatorStanding extends S.Opaque<SeedOperatorStanding, { readonly brand: unique symbol }>()(
  S.Struct({
    users: S.Int.pipe(S.annotateKey({ description: "Users matching the reserved id or configured address" })),
    accounts: S.Int.pipe(S.annotateKey({ description: "Accounts matching the reserved credential or user id" })),
    ready: S.Int.pipe(
      S.annotateKey({ description: "Matching verified users with the expected credential and no memberships" })
    )
  }).pipe(
    $I.annotate("SeedOperatorStanding", { description: "Collision and completion counts for the reserved operator" })
  )
) {
  static readonly decode = this.pipe(S.NonEmptyArray, S.decodeUnknownEffect)
}
export declare namespace SeedOperatorStanding {
  /**
   * Counts as read from the D1 query.
   *
   * @see {@link SeedOperatorStanding} for the standing it decodes to.
   *
   * @category models
   */
  export interface Encoded {
    readonly users: number
    readonly accounts: number
    readonly ready: number
  }
}

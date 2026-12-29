/**
 * Why a change to an organization's people is refused.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Sentence } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"

const reason = Sentence.pipe(S.annotateKey({ description: "What happened and what to do, in words for the person." }))

/**
 * The member in the address is not in this organization
 *
 * **Details**
 *
 * The member in the address is not in this organization (removed meanwhile, or never there).
 *
 * @see {@link PersonNotFound.Encoded} for the response tag for an absent member
 * @category errors
 */
export class PersonNotFound extends S.TaggedError<PersonNotFound, { readonly brand: unique symbol }>(
  $I.id("PersonNotFound")
)(
  "PersonNotFound",
  { reason },
  {
    description: "The member in the address is not in this organization",
    httpApiStatus: 404
  }
) {
  /** A refusal: one Info line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }
}
export declare namespace PersonNotFound {
  /**
   * The refusal when the requested member is absent from the organization.
   *
   * @see {@link PersonNotFound} for the refusal for an unknown or removed member
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PersonNotFound"
    readonly reason: Sentence.Encoded
  }
}

/**
 * The change would leave the organization with no admin, so nobody could manage it afterwards
 *
 * @see {@link LastAdmin.Encoded} for the response tag for a change that would leave no admin
 * @category errors
 */
export class LastAdmin extends S.TaggedError<LastAdmin, { readonly brand: unique symbol }>($I.id("LastAdmin"))(
  "LastAdmin",
  { reason },
  {
    description: "The change would leave the organization with no admin, so nobody could manage it afterwards",
    httpApiStatus: 409
  }
) {
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly JsonValue = S.toCodecJson(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}
export declare namespace LastAdmin {
  /**
   * The refusal that explains why an organization must keep its final administrator.
   *
   * @see {@link LastAdmin} for the refusal that protects the last administrator
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LastAdmin"
    readonly reason: Sentence.Encoded
  }
}

/**
 * No operator has set up the organization, so nobody in it can be added, changed or removed yet
 *
 * @see {@link OrganizationNotSetUp.Encoded} for the response tag for an organization that is not set up
 * @category errors
 */
export class OrganizationNotSetUp extends S.TaggedError<OrganizationNotSetUp, { readonly brand: unique symbol }>(
  $I.id("OrganizationNotSetUp")
)(
  "OrganizationNotSetUp",
  { reason },
  {
    description: "No operator has set up the organization, so nobody in it can be added, changed or removed yet",
    httpApiStatus: 409
  }
) {
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }
}
export declare namespace OrganizationNotSetUp {
  /**
   * The refusal of a change to the people of an organization that no operator has set up.
   *
   * @see {@link OrganizationNotSetUp} for the refusal that asks for an operator first
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OrganizationNotSetUp"
    readonly reason: Sentence.Encoded
  }
}

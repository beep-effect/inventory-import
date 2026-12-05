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
 * The member in the address is not in this organization (removed meanwhile, or never there).
 *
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
  /** A refusal: one Info line naming who was refused what, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }
}
/** The encoded value of `PersonNotFound`, written out. */
export declare namespace PersonNotFound {
  export interface Encoded {
    readonly _tag: "PersonNotFound"
    readonly reason: Sentence.Encoded
  }
}

/**
 * The change would leave the organization with no admin, so nobody could manage it afterwards.
 *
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
  /** A refusal: one Warn line naming who was refused what, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly JsonValue = S.toCodecJson(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}
/** The encoded value of `LastAdmin`, written out. */
export declare namespace LastAdmin {
  export interface Encoded {
    readonly _tag: "LastAdmin"
    readonly reason: Sentence.Encoded
  }
}

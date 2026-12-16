/**
 * What a HubSpot form submission and a contact upsert ask and answer, as HubSpot's Forms and CRM APIs write them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { EmailString } from "@beep/schema/Email"

import { HubSpotUrl } from "./HubSpot.config.ts"
import { $I } from "./internal/identity.ts"

/** A form field or CRM property name: never empty. */
const FieldName = S.NonEmptyString

/**
 * One form field and the value submitted for it.
 *
 * **Example** (A submitted email field)
 *
 * ```ts
 * import { HubSpotFormField } from "@beep/hubspot/HubSpotModels"
 *
 * HubSpotFormField.make({ name: "email", value: "tom@example.com" }).name
 * // => "email"
 * ```
 *
 * @see {@link HubSpotFormField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class HubSpotFormField extends S.Opaque<HubSpotFormField, { readonly brand: unique symbol }>()(
  S.Struct({
    name: FieldName.pipe(S.annotateKey({ description: "The form field's name" })),
    value: S.String.pipe(S.annotateKey({ description: "The value submitted, sent unchanged" }))
  }).pipe($I.annotate("HubSpotFormField", { description: "One form field and the value submitted for it." }))
) {}

export declare namespace HubSpotFormField {
  /**
   * Encoded representation of {@link HubSpotFormField}.
   *
   * @see {@link HubSpotFormField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly value: string
  }
}

/**
 * The page a form was submitted from, as HubSpot records it beside the submission.
 *
 * @see {@link HubSpotFormContext.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class HubSpotFormContext extends S.Opaque<HubSpotFormContext, { readonly brand: unique symbol }>()(
  S.Struct({
    ipAddress: S.String.pipe(
      S.annotateKey({ description: "The visitor's IP address, when it is known" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    pageName: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The name of the page, when it is known" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    pageUri: HubSpotUrl.pipe(
      S.annotateKey({ description: "The address of the page, when it is known" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("HubSpotFormContext", {
      description: "The page a form was submitted from, as HubSpot records it beside the submission."
    })
  )
) {}

export declare namespace HubSpotFormContext {
  /**
   * Encoded representation of {@link HubSpotFormContext}.
   *
   * @see {@link HubSpotFormContext} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly ipAddress?: string
    readonly pageName?: string
    readonly pageUri?: string
  }
}

/**
 * One secure form submission: the form, its fields in order, and where and when it was sent.
 *
 * **Example** (A submission with one field)
 *
 * ```ts
 * import { HubSpotFormField, HubSpotSubmitFormRequest } from "@beep/hubspot/HubSpotModels"
 *
 * const request = HubSpotSubmitFormRequest.make({
 *   formGuid: "form-guid",
 *   fields: [HubSpotFormField.make({ name: "email", value: "tom@example.com" })]
 * })
 * request.fields.length
 * // => 1
 * ```
 *
 * @see {@link HubSpotSubmitFormRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class HubSpotSubmitFormRequest extends S.Opaque<HubSpotSubmitFormRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    formGuid: S.NonEmptyString.pipe(S.annotateKey({ description: "The form receiving the submission" })),
    fields: S.Array(HubSpotFormField).pipe(S.annotateKey({ description: "The fields, sent in this order" })),
    context: HubSpotFormContext.pipe(
      S.annotateKey({ description: "The page the form was submitted from, when it is known" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    submittedAt: S.DateTimeUtcFromMillis.pipe(
      S.annotateKey({ description: "When the form was submitted, when it is known" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("HubSpotSubmitFormRequest", {
      description: "One secure form submission: the form, its fields in order, and where and when it was sent."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace HubSpotSubmitFormRequest {
  /**
   * Encoded representation of {@link HubSpotSubmitFormRequest}.
   *
   * @see {@link HubSpotSubmitFormRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly formGuid: string
    readonly fields: ReadonlyArray<HubSpotFormField.Encoded>
    readonly context?: HubSpotFormContext.Encoded
    readonly submittedAt?: number
  }
}

/**
 * What HubSpot answers a form submission with: the message to show, or the page to send the visitor to.
 *
 * @see {@link HubSpotSubmitFormResponse.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class HubSpotSubmitFormResponse extends S.Opaque<HubSpotSubmitFormResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    inlineMessage: S.String.pipe(
      S.annotateKey({ description: "The message HubSpot asks to show, when it answers with one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    redirectUri: HubSpotUrl.pipe(
      S.annotateKey({ description: "The page HubSpot asks to send the visitor to, when it answers with one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("HubSpotSubmitFormResponse", {
      description:
        "What HubSpot answers a form submission with: the message to show, or the page to send the visitor to."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace HubSpotSubmitFormResponse {
  /**
   * Encoded representation of {@link HubSpotSubmitFormResponse}.
   *
   * @see {@link HubSpotSubmitFormResponse} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly inlineMessage?: string
    readonly redirectUri?: string
  }
}

/**
 * One contact to create or update, found by its email address.
 *
 * **Details**
 *
 * The email address is read as `EmailString` reads it: trimmed and lower-cased.
 *
 * **Example** (Decoding a contact upsert)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { HubSpotUpsertContactRequest } from "@beep/hubspot/HubSpotModels"
 *
 * const request = Effect.runSync(
 *   HubSpotUpsertContactRequest.decodeEffect({ email: "Tom@Example.com", properties: { firstname: "Tom" } })
 * )
 * request.email
 * // => "tom@example.com"
 * ```
 *
 * @see {@link HubSpotUpsertContactRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class HubSpotUpsertContactRequest extends S.Opaque<
  HubSpotUpsertContactRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    email: EmailString.pipe(S.annotateKey({ description: "The contact's email address, the key HubSpot finds it by" })),
    objectWriteTraceId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "A trace id HubSpot echoes back for this write, when one is given" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    properties: S.Record(FieldName, S.String).pipe(
      S.annotateKey({ description: "The contact properties to write, sent unchanged" })
    )
  }).pipe(
    $I.annotate("HubSpotUpsertContactRequest", {
      description: "One contact to create or update, found by its email address."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace HubSpotUpsertContactRequest {
  /**
   * Encoded representation of {@link HubSpotUpsertContactRequest}.
   *
   * @see {@link HubSpotUpsertContactRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly email: string
    readonly objectWriteTraceId?: string
    readonly properties: { readonly [key: string]: string }
  }
}

/**
 * One contact HubSpot created or updated.
 *
 * @see {@link HubSpotUpsertContactResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class HubSpotUpsertContactResult extends S.Opaque<
  HubSpotUpsertContactResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "HubSpot's id of the contact" }))
  }).pipe($I.annotate("HubSpotUpsertContactResult", { description: "One contact HubSpot created or updated." }))
) {}

export declare namespace HubSpotUpsertContactResult {
  /**
   * Encoded representation of {@link HubSpotUpsertContactResult}.
   *
   * @see {@link HubSpotUpsertContactResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
  }
}

/**
 * What HubSpot answers a contact upsert with: the contacts written, and the batch's status when it gives one.
 *
 * @see {@link HubSpotUpsertContactResponse.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class HubSpotUpsertContactResponse extends S.Opaque<
  HubSpotUpsertContactResponse,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    results: S.Array(HubSpotUpsertContactResult).pipe(S.annotateKey({ description: "The contacts written" })),
    status: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The batch's status, when HubSpot gives one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("HubSpotUpsertContactResponse", {
      description:
        "What HubSpot answers a contact upsert with: the contacts written, and the batch's status when it gives one."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace HubSpotUpsertContactResponse {
  /**
   * Encoded representation of {@link HubSpotUpsertContactResponse}.
   *
   * @see {@link HubSpotUpsertContactResponse} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly results: ReadonlyArray<HubSpotUpsertContactResult.Encoded>
    readonly status?: string
  }
}

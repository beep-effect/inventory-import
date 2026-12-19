/**
 * Describes a first-organization name that is empty or contains only spaces. Organization creation and sign-up
 * show the same message for that input.
 *
 * **Details**
 *
 * decision: 2026-11-29-a-name-of-spaces-only-at-sign-up
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The first organization's name was empty or spaces only.
 *
 * **Details**
 *
 * The first organization's name was refused before anything was sent; `message` is the box's sentence.
 *
 * @see {@link OrganizationNameRefused.Encoded} for the refusal tag and the message beside the name field
 * @category errors
 */
export class OrganizationNameRefused extends S.TaggedError<OrganizationNameRefused, { readonly brand: unique symbol }>(
  $I.id("OrganizationNameRefused")
)(
  "OrganizationNameRefused",
  { message: S.String.pipe(S.annotateKey({ description: "What the organization box says" })) },
  { description: "The first organization's name was empty or spaces only." }
) {
  static readonly is = S.is(this)
}

export declare namespace OrganizationNameRefused {
  /**
   * The refusal tag and the message shown beside the organization name.
   *
   * @see {@link OrganizationNameRefused} for the schema that decodes a refused organization name
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OrganizationNameRefused"
    readonly message: string
  }
}

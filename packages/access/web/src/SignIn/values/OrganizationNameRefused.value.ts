/**
 * The page that creates a first organization refused the name typed: empty, or spaces only. Sign-up refuses the same
 * name with the same sentence (Benjamin, 2026-11-29, "a name of spaces only at sign-up").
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
 * @category errors
 */
export class OrganizationNameRefused extends S.TaggedError<OrganizationNameRefused, { readonly brand: unique symbol }>(
  $I.id("OrganizationNameRefused")
)(
  "OrganizationNameRefused",
  { message: S.String.pipe(S.annotateKey({ description: "What the organization box says" })) },
  { description: "The first organization's name was empty or spaces only." }
) {}

export declare namespace OrganizationNameRefused {
  /**
   * The refusal tag and the message shown beside the organization name.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OrganizationNameRefused"
    readonly message: string
  }
}
